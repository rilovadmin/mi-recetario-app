import { normalizeIngredientName } from './pantryService';

export function getCurrentSeason(date = new Date()) {
  const month = date.getMonth(); // 0 = Enero ... 11 = Diciembre
  if (month === 11 || month <= 1) return 'invierno';
  if (month >= 2 && month <= 4) return 'primavera';
  if (month >= 5 && month <= 7) return 'verano';
  return 'otoño';
}

export function getDaysSinceLastCooked(recipe) {
  const history = recipe.historial_cocinado;
  if (!Array.isArray(history) || history.length === 0) return 999;

  const sorted = [...history].sort();
  const lastStr = sorted[sorted.length - 1];
  const [y, m, d] = lastStr.split('-').map(Number);
  if (!y || !m || !d) return 999;

  const lastDate = new Date(y, m - 1, d);
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = todayMidnight - lastDate;
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

export function getRecommendedRecipes(
  recipes = [],
  { pantryText = '', maxTime = 0, onlyCurrentSeason = false } = {}
) {
  const currentSeason = getCurrentSeason();
  const pantryTerms = pantryText
    .split(',')
    .map((item) => normalizeIngredientName(item))
    .filter(Boolean);

  return recipes
    .filter((recipe) => {
      if (maxTime > 0 && (recipe.tiempo_minutos || 0) > maxTime) return false;

      if (onlyCurrentSeason) {
        const temps = recipe.temporada || ['todas'];
        if (!temps.includes('todas') && !temps.includes(currentSeason)) return false;
      }

      return true;
    })
    .map((recipe) => {
      const daysAgo = getDaysSinceLastCooked(recipe);
      const ings = recipe.ingredientes || [];
      let matchPercent = null;
      let matchedCount = 0;

      if (pantryTerms.length > 0 && ings.length > 0) {
        matchedCount = ings.filter((ing) => {
          const ingName = normalizeIngredientName(ing.nombre);
          if (!ingName) return false;
          return pantryTerms.some((term) => ingName.includes(term) || term.includes(ingName));
        }).length;
        matchPercent = Math.round((matchedCount / ings.length) * 100);
      }

      return {
        ...recipe,
        _daysAgo: daysAgo,
        _matchPercent: matchPercent,
        _matchedCount: matchedCount
      };
    })
    .filter((recipe) => {
      if (pantryTerms.length > 0) return recipe._matchedCount > 0;
      return true;
    })
    .sort((a, b) => {
      if (pantryTerms.length > 0 && b._matchPercent !== a._matchPercent) {
        return b._matchPercent - a._matchPercent;
      }
      return b._daysAgo - a._daysAgo;
    });
}