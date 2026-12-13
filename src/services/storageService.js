import { normalizeRecipe } from '../models/recipeModel';

const STORAGE_KEY = 'recetario_db_v1';
const DELETED_KEY = 'recetario_deleted_recipes_v1';
const GITHUB_CONFIG_KEY = 'recetario_github_config_v1';
const RECIPES_FILE = 'recetas.json';

let githubQueue = Promise.resolve();

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUtf8(base64) {
  const binary = atob(base64.replace(/\s/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function getDeletedMap() {
  try {
    const raw = localStorage.getItem(DELETED_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const cleaned = {};
    for (const [id, ts] of Object.entries(parsed)) {
      if (Number(ts) > cutoff) cleaned[id] = Number(ts);
    }
    return cleaned;
  } catch {
    return {};
  }
}

function saveDeletedMap(map) {
  try {
    localStorage.setItem(DELETED_KEY, JSON.stringify(map));
  } catch {
    // Ignorar si almacenamiento lleno
  }
}

function parseTimestamp(isoOrDate) {
  const t = Date.parse(isoOrDate || '');
  return Number.isFinite(t) ? t : 0;
}

export const storageService = {
  getAll() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw).map(normalizeRecipe);
  },

  saveAll(recipes) {
    const normalized = recipes.map(normalizeRecipe);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  },

  saveRecipe(recipe) {
    const recipes = this.getAll();
    const cleanRecipe = normalizeRecipe({
      ...recipe,
      updated_at: new Date().toISOString()
    });

    const deletedMap = getDeletedMap();
    if (deletedMap[cleanRecipe.id]) {
      delete deletedMap[cleanRecipe.id];
      saveDeletedMap(deletedMap);
    }

    const index = recipes.findIndex((r) => r.id === cleanRecipe.id);
    if (index >= 0) {
      recipes[index] = cleanRecipe;
    } else {
      recipes.unshift(cleanRecipe);
    }
    this.saveAll(recipes);
    return recipes;
  },

  deleteRecipe(id) {
    const recipes = this.getAll().filter((r) => r.id !== id);
    this.saveAll(recipes);

    const deletedMap = getDeletedMap();
    deletedMap[id] = Date.now();
    saveDeletedMap(deletedMap);

    return recipes;
  },

  updateRecipeStock(id, delta, cookedDate = null, removeCookedDate = null) {
    const recipes = this.getAll();
    const index = recipes.findIndex((r) => r.id === id);
    if (index < 0) return recipes;

    const current = recipes[index];
    const nextStock = Math.max(0, (current.raciones_disponibles || 0) + delta);
    let nextHistory = [...(current.historial_cocinado || [])];

    if (removeCookedDate) {
      const idxToRemove = nextHistory.lastIndexOf(removeCookedDate);
      if (idxToRemove >= 0) nextHistory.splice(idxToRemove, 1);
    }

    if (cookedDate) {
      nextHistory.push(cookedDate);
      nextHistory.sort();
    }

    recipes[index] = {
      ...current,
      updated_at: new Date().toISOString(),
      raciones_disponibles: nextStock,
      historial_cocinado: nextHistory
    };
    this.saveAll(recipes);
    return recipes;
  },

  exportJSON() {
    const data = JSON.stringify(this.getAll(), null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `recetario_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  },

  async importJSON(file) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed)) {
      throw new Error('El archivo no tiene el formato correcto.');
    }
    const now = new Date().toISOString();
    const normalized = parsed.map((r) => normalizeRecipe({ ...r, updated_at: now }));
    saveDeletedMap({});
    this.saveAll(normalized);
    return normalized;
  },

  // --- SINCRONIZACIÓN EN COLA Y FUSIÓN INTELIGENTE CON GITHUB ---

  getGitHubConfig() {
    const raw = localStorage.getItem(GITHUB_CONFIG_KEY);
    return raw ? JSON.parse(raw) : null;
  },

  saveGitHubConfig(config) {
    if (!config) {
      localStorage.removeItem(GITHUB_CONFIG_KEY);
      return;
    }
    localStorage.setItem(
      GITHUB_CONFIG_KEY,
      JSON.stringify({
        owner: config.owner.trim(),
        repo: config.repo.trim(),
        token: config.token.trim()
      })
    );
  },

  async _fetchGitHubRaw(filePath, config) {
    const url = `https://api.github.com/repos/${config.owner}/${config.repo}/contents/${filePath}`;
    const res = await fetch(url, {
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${config.token}`,
        Accept: 'application/vnd.github+json'
      }
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      throw new Error(`Error de GitHub (${res.status}). Revisa tu usuario, repositorio y token.`);
    }
    return res.json();
  },

  async fetchJsonFromGitHub(filePath, customConfig = null) {
    const config = customConfig || this.getGitHubConfig();
    if (!config) return null;
    const fileData = await this._fetchGitHubRaw(filePath, config);
    if (!fileData) return null;
    return JSON.parse(base64ToUtf8(fileData.content));
  },

  async pushJsonToGitHub(filePath, data, commitMessage, customConfig = null) {
    const config = customConfig || this.getGitHubConfig();
    if (!config) return;

    const executePush = async () => {
      const attempt = async () => {
        const existing = await this._fetchGitHubRaw(filePath, config);
        const url = `https://api.github.com/repos/${config.owner}/${config.repo}/contents/${filePath}`;
        const body = {
          message: commitMessage,
          content: utf8ToBase64(JSON.stringify(data, null, 2))
        };
        if (existing?.sha) {
          body.sha = existing.sha;
        }

        return fetch(url, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${config.token}`,
            Accept: 'application/vnd.github+json',
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(body)
        });
      };

      let res = await attempt();
      if (res.status === 409) {
        res = await attempt();
      }
      if (!res.ok) {
        throw new Error(`No se pudo guardar ${filePath} en GitHub (${res.status}).`);
      }
    };

    const nextTask = githubQueue.then(executePush, executePush);
    githubQueue = nextTask.catch(() => {});
    return nextTask;
  },

  async pushToGitHub(recipes, customConfig = null) {
    await this.pushJsonToGitHub(
      RECIPES_FILE,
      recipes.map(normalizeRecipe),
      `Actualizar recetas (${new Date().toLocaleString('es-ES')})`,
      customConfig
    );
  },

  async syncFromGitHub(customConfig = null) {
    const config = customConfig || this.getGitHubConfig();
    if (!config) return this.getAll();

    const remoteRaw = await this._fetchGitHubRaw(RECIPES_FILE, config);
    const localRecipes = this.getAll();

    if (!remoteRaw) {
      if (localRecipes.length > 0) {
        await this.pushToGitHub(localRecipes, config);
      }
      return localRecipes;
    }

    const remoteParsed = JSON.parse(base64ToUtf8(remoteRaw.content));
    if (!Array.isArray(remoteParsed)) return localRecipes;

    const remoteRecipes = remoteParsed.map(normalizeRecipe);
    const deletedMap = getDeletedMap();

    const mergedMap = new Map();
    let localHadNewerChanges = false;

    for (const remote of remoteRecipes) {
      const deletedTs = deletedMap[remote.id] || 0;
      if (deletedTs > parseTimestamp(remote.updated_at)) {
        localHadNewerChanges = true;
        continue;
      }
      mergedMap.set(remote.id, remote);
    }

    for (const local of localRecipes) {
      const existing = mergedMap.get(local.id);
      if (!existing) {
        mergedMap.set(local.id, local);
        localHadNewerChanges = true;
      } else {
        const localTs = parseTimestamp(local.updated_at);
        const remoteTs = parseTimestamp(existing.updated_at);
        if (localTs > remoteTs) {
          mergedMap.set(local.id, local);
          localHadNewerChanges = true;
        }
      }
    }

    const mergedList = Array.from(mergedMap.values());
    this.saveAll(mergedList);

    if (localHadNewerChanges) {
      await this.pushToGitHub(mergedList, config);
    }

    return mergedList;
  }
};