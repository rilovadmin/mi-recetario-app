import { storageService } from './storageService';

const HISTORY_KEY = 'recetario_history_v1';
const HISTORY_FILE = 'historial_comidas.json';

const CYCLE_DAY_DEFS = [
  { id: 'sabado', label: 'Sábado', offset: 0 },
  { id: 'domingo', label: 'Domingo', offset: 1 },
  { id: 'lunes', label: 'Lunes', offset: 2 },
  { id: 'martes', label: 'Martes', offset: 3 },
  { id: 'miercoles', label: 'Miércoles', offset: 4 },
  { id: 'jueves', label: 'Jueves', offset: 5 },
  { id: 'viernes', label: 'Viernes', offset: 6 }
];

const SHORT_MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function toLocalDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getSaturdayCycleStart(date = new Date()) {
  const localMidnight = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayOfWeek = localMidnight.getDay(); // 0=Dom ... 6=Sab
  const daysSinceSaturday = (dayOfWeek + 1) % 7;
  localMidnight.setDate(localMidnight.getDate() - daysSinceSaturday);
  return toLocalDateString(localMidnight);
}

export function getCycleDays(weekStartStr) {
  const baseStr = weekStartStr || getSaturdayCycleStart();
  const [y, m, d] = baseStr.split('-').map(Number);

  return CYCLE_DAY_DEFS.map((def) => {
    const dt = new Date(y, m - 1, d + def.offset);
    return {
      id: def.id,
      label: def.label,
      dateStr: toLocalDateString(dt),
      shortDate: `${dt.getDate()} ${SHORT_MONTHS[dt.getMonth()]}`
    };
  });
}

export const historyService = {
  getAll() {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  saveAll(entries) {
    const sorted = [...entries].sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
    localStorage.setItem(HISTORY_KEY, JSON.stringify(sorted));
    return sorted;
  },

  addEntry(entry) {
    const current = this.getAll();
    const record = {
      id: entry.id || crypto.randomUUID(),
      fecha: entry.fecha,
      momento: entry.momento || 'comida',
      recipeId: entry.recipeId,
      titulo: entry.titulo,
      mode: entry.mode || 'cook',
      racionesCocinadas: Number(entry.racionesCocinadas || 0),
      racionesComidas: Number(entry.racionesComidas || 1),
      stockDelta: Number(entry.stockDelta || 0)
    };
    return this.saveAll([record, ...current]);
  },

  removeEntry(id) {
    const current = this.getAll();
    const updated = current.filter((item) => item.id !== id);
    return this.saveAll(updated);
  },

  async pushToGitHub(entries) {
    await storageService.pushJsonToGitHub(
      HISTORY_FILE,
      entries,
      `Actualizar historial comidas (${new Date().toLocaleString('es-ES')})`
    );
  },

  async syncFromGitHub() {
    if (!storageService.getGitHubConfig()) return this.getAll();
    const remote = await storageService.fetchJsonFromGitHub(HISTORY_FILE);
    if (!remote) {
      const local = this.getAll();
      if (local.length > 0) await this.pushToGitHub(local);
      return local;
    }
    if (Array.isArray(remote)) {
      return this.saveAll(remote);
    }
    return this.getAll();
  }
};