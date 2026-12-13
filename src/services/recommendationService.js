export function getCurrentSeason(date = new Date()) {
  const month = date.getMonth() + 1;
  if (month >= 3 && month <= 5) return 'primavera';
  if (month >= 6 && month <= 8) return 'verano';
  if (month >= 9 && month <= 11) return 'otoño';
  return 'invierno';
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
  const diffDays = Math.floor((todayMidnight - lastDate) / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
}

export function getRecommendedRecipes(
  recipes,
  { pantryText = '', maxTime = 0, onlyCurrentSeason = false } = {}
) {
  const currentSeason = getCurrentSeason();
  const pantryTerms = pantryText
    .split(',')
    .map((item) => item.trim().toLowerCase())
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
      const availableTuppers = Math.max(0, Number(recipe.raciones_disponibles) || 0);
      const ings = recipe.ingredientes || [];
      let matchPercent = null;
      let matchedCount = 0;

      if (pantryTerms.length > 0 && ings.length > 0) {
        matchedCount = ings.filter((ing) => {
          const ingName = (ing.nombre || '').toLowerCase();
          return pantryTerms.some((term) => ingName.includes(term) || term.includes(ingName));
        }).length;
        matchPercent = Math.round((matchedCount / ings.length) * 100);
      }

      return {
        ...recipe,
        _daysAgo: daysAgo,
        _availableTuppers: availableTuppers,
        _matchPercent: matchPercent,
        _matchedCount: matchedCount
      };
    })
    .filter((recipe) => {
      if (pantryTerms.length > 0) return recipe._matchedCount > 0;
      return true;
    })
    .sort((a, b) => {
      // 1. Mayor coincidencia de ingredientes si hay filtro de búsqueda
      if (pantryTerms.length > 0 && b._matchPercent !== a._matchPercent) {
        return b._matchPercent - a._matchPercent;
      }
      // 2. Priorizar siempre recetas SIN tuppers frente a las que ya tienen tuppers en nevera
      const aHasTuppers = a._availableTuppers > 0 ? 1 : 0;
      const bHasTuppers = b._availableTuppers > 0 ? 1 : 0;
      if (aHasTuppers !== bHasTuppers) {
        return aHasTuppers - bHasTuppers;
      }
      // 3. Si ambas tienen tuppers, priorizar la que tenga menos tuppers restantes
      if (a._availableTuppers !== b._availableTuppers) {
        return a._availableTuppers - b._availableTuppers;
      }
      // 4. Recetas que hace más días que no se cocinan
      return b._daysAgo - a._daysAgo;
    });
}