// ARCHIVO: src/services/recommendationService.js

import { getIngredientCanonicalKey } from './pantryService';

export function getCurrentSeason(date = new Date()) {
  const month = date.getMonth() + 1;
  if (month >= 3 && month <= 5) return 'primavera';
  if (month >= 6 && month <= 8) return 'verano';
  if (month >= 9 && month <= 11) return 'otoño';
  return 'invierno';
}

export function getDaysSinceLastCooked(recipe) {
  const history = recipe.historial_cocinado || [];
  if (history.length === 0) return 999;

  const sorted = [...history].sort();
  const lastDateStr = sorted[sorted.length - 1];
  const [y, m, d] = lastDateStr.split('-').map(Number);
  const lastDate = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const diffMs = today - lastDate;
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

export function getRecommendedRecipes(
  recipes,
  { pantryText = '', maxTime = 0, onlyCurrentSeason = false } = {}
) {
  const currentSeason = getCurrentSeason();
  const pantryTokens = pantryText
    .split(',')
    .map((t) => getIngredientCanonicalKey(t))
    .filter(Boolean);

  return recipes
    .map((recipe) => {
      const daysAgo = getDaysSinceLastCooked(recipe);
      const stock = recipe.raciones_disponibles || 0;
      const inSeason =
        recipe.temporada.includes('todas') || recipe.temporada.includes(currentSeason);

      let matchPercent = null;
      if (pantryTokens.length > 0 && recipe.ingredientes?.length > 0) {
        const matchedCount = recipe.ingredientes.filter((ing) => {
          const ingKey = getIngredientCanonicalKey(ing.nombre);
          return pantryTokens.some((tok) => ingKey.includes(tok) || tok.includes(ingKey));
        }).length;
        matchPercent = Math.round((matchedCount / recipe.ingredientes.length) * 100);
      }

      return {
        ...recipe,
        _daysAgo: daysAgo,
        _inSeason: inSeason,
        _matchPercent: matchPercent,
        _hasStock: stock > 0
      };
    })
    .filter((r) => {
      if (maxTime > 0 && r.tiempo_minutos > maxTime) return false;
      if (onlyCurrentSeason && !r._inSeason) return false;
      if (pantryTokens.length > 0 && r._matchPercent === 0) return false;
      return true;
    })
    .sort((a, b) => {
      // 1. Priorizar platos SIN tuppers acumulados en nevera frente a los que ya tienen tuppers
      if (a._hasStock !== b._hasStock) return a._hasStock ? 1 : -1;

      // 2. Si ambos tienen tuppers, poner al final el que más tuppers acumula
      if (a._hasStock && b._hasStock) {
        const stockDiff = (a.raciones_disponibles || 0) - (b.raciones_disponibles || 0);
        if (stockDiff !== 0) return stockDiff;
      }

      // 3. Coincidencia con ingredientes buscados
      if (a._matchPercent !== null && b._matchPercent !== null && b._matchPercent !== a._matchPercent) {
        return b._matchPercent - a._matchPercent;
      }

      // 4. Rotación por días transcurridos desde la última vez cocinada
      if (b._daysAgo !== a._daysAgo) return b._daysAgo - a._daysAgo;

      // 5. Prioridad de temporada
      return (b._inSeason ? 1 : 0) - (a._inSeason ? 1 : 0);
    });
}