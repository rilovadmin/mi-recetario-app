import { storageService } from './storageService';

const PANTRY_KEY = 'recetario_pantry_v1';
const PANTRY_FILE = 'despensa.json';

export const PANTRY_STATES = {
  TENGO: 'tengo',
  POCO: 'poco',
  AGOTADO: 'agotado'
};

const STOP_WORDS = new Set(['de', 'del', 'al', 'con', 'sin', 'en', 'y', 'a', 'la', 'el', 'los', 'las']);

const UNCOUNTABLE_WORDS = new Set([
  'sal', 'aceite', 'vinagre', 'agua', 'leche', 'nata', 'vino', 'cerveza',
  'caldo', 'salsa', 'soja', 'miel', 'zumo', 'azucar', 'harina', 'pimienta',
  'oregano', 'comino', 'curcuma', 'pimenton', 'canela', 'azafran', 'romero',
  'tomillo', 'perejil', 'cilantro', 'albahaca', 'jengibre', 'curry', 'levadura',
  'bicarbonato', 'maicena', 'arroz', 'cuscus', 'quinoa', 'avena', 'pasta',
  'carne', 'pollo', 'ternera', 'cerdo', 'pavo', 'cordero', 'pescado', 'atun',
  'salmon', 'bacalao', 'merluza', 'jamon', 'bacon', 'chorizo', 'queso',
  'mantequilla', 'margarina', 'tofu', 'hummus', 'humus', 'pan', 'rallado'
]);

export function normalizeIngredientName(str) {
  return (str || '')
    .toString()
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function singularizeWord(word) {
  if (!word || word.length <= 3 || STOP_WORDS.has(word) || UNCOUNTABLE_WORDS.has(word)) {
    return word;
  }
  if (word.endsWith('ces') && word.length > 4) {
    return word.slice(0, -3) + 'z';
  }
  if (word.endsWith('ones') && word.length > 5) {
    return word.slice(0, -4) + 'on';
  }
  if (word.endsWith('es') && word.length > 4) {
    const stem = word.slice(0, -2);
    const lastChar = stem[stem.length - 1];
    if ('lrndj'.includes(lastChar)) {
      return stem;
    }
  }
  if (word.endsWith('s') && word.length > 3) {
    const prev = word[word.length - 2];
    if ('aeiou'.includes(prev)) {
      return word.slice(0, -1);
    }
  }
  return word;
}

export function normalizeIngredientKey(str) {
  const base = normalizeIngredientName(str);
  if (!base) return '';
  return base
    .split(' ')
    .map((w) => singularizeWord(w))
    .join(' ');
}

function pluralizeOriginalWord(word) {
  const norm = normalizeIngredientName(word);
  if (!norm || STOP_WORDS.has(norm) || UNCOUNTABLE_WORDS.has(norm)) return word;
  if (norm.endsWith('s')) return word;

  if (norm.endsWith('z')) {
    return word.slice(0, -1) + 'ces';
  }
  if (norm.endsWith('on') && word.length > 3) {
    return word
      .replace(/ón$/i, 'ones')
      .replace(/on$/i, 'ones');
  }
  if (norm.endsWith('in') && word.length > 3) {
    return word
      .replace(/ín$/i, 'ines')
      .replace(/in$/i, 'ines');
  }
  const lastNorm = norm[norm.length - 1];
  if ('aeiou'.includes(lastNorm)) {
    return word + 's';
  }
  if ('lrndj'.includes(lastNorm)) {
    return word + 'es';
  }
  return word;
}

export function formatPluralIngredientName(str) {
  const clean = (str || '').toString().trim().replace(/\s+/g, ' ');
  if (!clean) return '';

  const normFull = normalizeIngredientName(clean);
  const wordsNorm = normFull.split(' ');

  // Si todo el ingrediente es incontable (ej. "aceite de oliva", "pan rallado", "sal")
  const nonStopWords = wordsNorm.filter((w) => !STOP_WORDS.has(w));
  if (nonStopWords.length > 0 && nonStopWords.every((w) => UNCOUNTABLE_WORDS.has(w))) {
    return clean;
  }

  // Si tiene preposición (ej. "pechuga de pollo", "diente de ajo"), pluralizar solo el núcleo inicial
  const prepMatch = clean.match(/^(.+?)(\s+(?:de|del|al|con|sin|en)\s+.+)$/i);
  if (prepMatch) {
    const headPlural = prepMatch[1]
      .split(' ')
      .map((w) => pluralizeOriginalWord(w))
      .join(' ');
    return `${headPlural}${prepMatch[2]}`;
  }

  return clean
    .split(' ')
    .map((w) => pluralizeOriginalWord(w))
    .join(' ');
}

export const pantryService = {
  getAll() {
    const raw = localStorage.getItem(PANTRY_KEY);
    return raw ? JSON.parse(raw) : [];
  },

  saveAll(items) {
    localStorage.setItem(PANTRY_KEY, JSON.stringify(items));
  },

  addItem({ nombre, categoria = 'despensa', estado = PANTRY_STATES.TENGO }) {
    const cleanName = nombre.trim();
    const targetKey = normalizeIngredientKey(cleanName);
    if (!targetKey) return this.getAll();

    const items = this.getAll();
    const existingIdx = items.findIndex(
      (i) => normalizeIngredientKey(i.nombre) === targetKey
    );

    if (existingIdx >= 0) {
      items[existingIdx] = {
        ...items[existingIdx],
        categoria,
        estado,
        updated_at: new Date().toISOString()
      };
    } else {
      items.push({
        id: crypto.randomUUID(),
        nombre: cleanName,
        categoria,
        estado,
        updated_at: new Date().toISOString()
      });
    }

    this.saveAll(items);
    return items;
  },

  updateStatus(id, estado) {
    const items = this.getAll().map((item) =>
      item.id === id ? { ...item, estado, updated_at: new Date().toISOString() } : item
    );
    this.saveAll(items);
    return items;
  },

  markAsReplenished(nombre) {
    const targetKey = normalizeIngredientKey(nombre);
    const items = this.getAll().map((item) =>
      normalizeIngredientKey(item.nombre) === targetKey
        ? { ...item, estado: PANTRY_STATES.TENGO, updated_at: new Date().toISOString() }
        : item
    );
    this.saveAll(items);
    return items;
  },

  removeItem(id) {
    const items = this.getAll().filter((item) => item.id !== id);
    this.saveAll(items);
    return items;
  },

  findMatch(ingredientName, pantryItems = null) {
    const list = pantryItems || this.getAll();
    const targetKey = normalizeIngredientKey(ingredientName);
    if (!targetKey) return null;
    return list.find((item) => normalizeIngredientKey(item.nombre) === targetKey) || null;
  },

  async pushToGitHub(items) {
    await storageService.pushJsonToGitHub(
      PANTRY_FILE,
      items,
      `Actualizar despensa (${new Date().toLocaleString('es-ES')})`
    );
  },

  async syncFromGitHub() {
    if (!storageService.getGitHubConfig()) return this.getAll();
    const remote = await storageService.fetchJsonFromGitHub(PANTRY_FILE);
    if (!remote) {
      const local = this.getAll();
      if (local.length > 0) await this.pushToGitHub(local);
      return local;
    }
    if (Array.isArray(remote)) {
      this.saveAll(remote);
      return remote;
    }
    return this.getAll();
  }
};