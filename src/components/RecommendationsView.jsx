import { useState } from 'react';
import { Sparkles, Clock, Users, Calendar, Snowflake } from 'lucide-react';
import { getRecommendedRecipes, getCurrentSeason } from '../services/recommendationService';

export default function RecommendationsView({ recipes = [], onSelectRecipe }) {
  const [pantryText, setPantryText] = useState('');
  const [maxTime, setMaxTime] = useState(0);
  const [onlyCurrentSeason, setOnlyCurrentSeason] = useState(false);

  const currentSeason = getCurrentSeason();
  const recommended = getRecommendedRecipes(recipes, {
    pantryText,
    maxTime,
    onlyCurrentSeason
  });

  const formatDaysAgo = (days) => {
    if (days >= 999) return 'Nunca cocinada aún';
    if (days === 0) return 'Cocinada hoy';
    if (days === 1) return 'Hace 1 día';
    return `Hace ${days} días`;
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-emerald-600" />
            <h2 className="font-bold text-lg text-stone-800">Sugerencias Inteligentes</h2>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-medium capitalize">
            Temporada actual: {currentSeason}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-stone-500 mb-1">
              ¿Qué ingredientes tienes a mano? (separados por comas)
            </label>
            <input
              type="text"
              placeholder="Ej: pollo, arroz, calabacín, tomate..."
              value={pantryText}
              onChange={(e) => setPantryText(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-500 mb-1">
              Tiempo máximo disponible
            </label>
            <select
              value={maxTime}
              onChange={(e) => setMaxTime(Number(e.target.value))}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value={0}>Cualquier duración</option>
              <option value={15}>Hasta 15 min</option>
              <option value={30}>Hasta 30 min</option>
              <option value={45}>Hasta 45 min</option>
              <option value={60}>Hasta 60 min</option>
            </select>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-sm text-stone-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={onlyCurrentSeason}
            onChange={(e) => setOnlyCurrentSeason(e.target.checked)}
            className="rounded border-stone-300 text-emerald-600 focus:ring-emerald-500"
          />
          Priorizar recetas de temporada ({currentSeason})
        </label>
      </div>

      {recommended.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-2xl border border-stone-200">
          <p className="text-stone-600 font-medium">No hay recetas que coincidan con estos filtros</p>
          <p className="text-stone-400 text-sm mt-1">
            Prueba a quitar algún ingrediente o ampliar el tiempo máximo.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {recommended.map((recipe) => (
            <div
              key={recipe.id}
              onClick={() => onSelectRecipe(recipe)}
              className="bg-white rounded-xl border border-stone-200 p-5 hover:shadow-md transition-shadow cursor-pointer flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-lg text-stone-900 line-clamp-2">{recipe.titulo}</h3>
                  {recipe._matchPercent !== null && (
                    <span className="flex-shrink-0 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                      {recipe._matchPercent}%
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-stone-500">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> {recipe.tiempo_minutos} min
                  </span>
                  <span className="flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" /> {recipe.raciones_base} rac.
                  </span>
                  {(recipe.raciones_disponibles || 0) > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 font-bold">
                      <Snowflake className="w-3 h-3" /> {recipe.raciones_disponibles} tuppers
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1 text-amber-700 font-medium">
                  <Calendar className="w-3.5 h-3.5" /> {formatDaysAgo(recipe._daysAgo)}
                </span>
                <span className="text-stone-400 capitalize">
                  {recipe.temporada?.join(', ')}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}