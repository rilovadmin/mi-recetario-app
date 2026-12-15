// ARCHIVO: src/services/pantryService.js

import { storageService } from './storageService';

const PANTRY_KEY = 'recetario_pantry_v1';
const PANTRY_FILE = 'despensa.json';

export const PANTRY_STATES = {
  TENGO: 'tengo',
  POCO: 'poco',
  AGOTADO: 'agotado'
};

const UNCOUNTABLE_BASES = new Set([
  'aceite', 'sal', 'pimienta', 'azucar', 'harina', 'agua', 'leche', 'arroz',
  'pasta', 'vinagre', 'oregano', 'comino', 'pimenton', 'canela', 'curcuma',
  'curry', 'azafran', 'mantequilla', 'miel', 'soja', 'mostaza', 'mayonesa',
  'ketchup', 'caldo', 'vino', 'cerveza', 'nata', 'queso', 'pan', 'cafe', 'te',
  'perejil', 'cilantro', 'albahaca', 'romero', 'tomillo', 'laurel', 'jengibre',
  'ajo en polvo', 'cebolla en polvo', 'bicarbonato', 'levadura', 'maicena',
  'pan rallado', 'salsa de tomate', 'tomate frito', 'tomate triturado'
]);

const IRREGULAR_PLURALS = {
  nuez: 'nueces',
  maiz: 'maices',
  pez: 'peces',
  arroz: 'arroz',
  coliflor: 'coliflores',
  brocoli: 'brocolis',
  champinon: 'champinones',
  pimenton: 'pimentones',
  jamon: 'jamones',
  limon: 'limones',
  melon: 'melones',
  salmon: 'salmones',
  atun: 'atunes',
  calabacin: 'calabacines',
  berberecho: 'berberechos',
  mejillon: 'mejillones',
  langostino: 'langostinos',
  gamba: 'gambas'
};

export function normalizeIngredientName(str) {
  return (str || '')
    .toString()
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function singularizeToken(word) {
  if (word.length <= 3) return word;
  if (word.endsWith('ces') && word.length > 4) return word.slice(0, -3) + 'z';
  if (word.endsWith('es') && word.length > 4) return word.slice(0, -2);
  if (word.endsWith('s')) return word.slice(0, -1);
  return word;
}

export function getIngredientCanonicalKey(str) {
  const norm = normalizeIngredientName(str);
  if (!norm) return '';
  return norm.split(' ').map(singularizeToken).join(' ');
}

export function formatIngredientPlural(name) {
  const clean = (name || '').toString().trim();
  if (!clean) return '';

  const norm = normalizeIngredientName(clean);
  if (UNCOUNTABLE_BASES.has(norm)) return clean;

  const words = clean.split(/\s+/);
  const firstWord = words[0];
  const firstNorm = normalizeIngredientName(firstWord);

  if (UNCOUNTABLE_BASES.has(firstNorm)) return clean;
  if (firstNorm.endsWith('s') || firstNorm.endsWith('x')) return clean;

  let pluralFirst = firstWord;
  if (IRREGULAR_PLURALS[firstNorm]) {
    pluralFirst = IRREGULAR_PLURALS[firstNorm];
  } else if (firstNorm.endsWith('z')) {
    pluralFirst = firstWord.slice(0, -1) + 'ces';
  } else if (/[aeiouáéíóú]$/i.test(firstWord)) {
    pluralFirst = firstWord + 's';
  } else {
    const deaccented = firstWord.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    pluralFirst = deaccented + 'es';
  }

  words[0] = pluralFirst;
  return words.join(' ');
}

export const pantryService = {
  getAll() {
    try {
      const raw = localStorage.getItem(PANTRY_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  saveAll(items) {
    localStorage.setItem(PANTRY_KEY, JSON.stringify(items));
  },

  addItem({ nombre, categoria = 'despensa', estado = PANTRY_STATES.TENGO }) {
    const cleanName = nombre.trim();
    const canonicalTarget = getIngredientCanonicalKey(cleanName);
    if (!canonicalTarget) return this.getAll();

    const items = this.getAll();
    const existingIdx = items.findIndex(
      (i) => getIngredientCanonicalKey(i.nombre) === canonicalTarget
    );

    if (existingIdx >= 0) {
      items[existingIdx] = { ...items[existingIdx], categoria, estado };
    } else {
      items.push({
        id: crypto.randomUUID(),
        nombre: cleanName,
        categoria,
        estado
      });
    }

    this.saveAll(items);
    return items;
  },

  updateStatus(id, estado) {
    const items = this.getAll().map((item) =>
      item.id === id ? { ...item, estado } : item
    );
    this.saveAll(items);
    return items;
  },

  markAsReplenished(nombre) {
    const canonicalTarget = getIngredientCanonicalKey(nombre);
    const items = this.getAll().map((item) =>
      getIngredientCanonicalKey(item.nombre) === canonicalTarget
        ? { ...item, estado: PANTRY_STATES.TENGO }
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
    const canonicalTarget = getIngredientCanonicalKey(ingredientName);
    if (!canonicalTarget) return null;
    return list.find((item) => getIngredientCanonicalKey(item.nombre) === canonicalTarget) || null;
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