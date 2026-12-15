// ARCHIVO: src/components/HistoryView.jsx

import { useState } from 'react';
import { History, Plus, Flame, Snowflake, Trash2, Calendar } from 'lucide-react';
import { toLocalDateString } from '../services/historyService';

const SHORT_MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function formatHumanDate(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const weekday = dt.toLocaleDateString('es-ES', { weekday: 'long' });
  return `${weekday.charAt(0).toUpperCase() + weekday.slice(1)}, ${d} ${SHORT_MONTHS[m - 1]} ${y}`;
}

export default function HistoryView({
  recipes,
  history,
  onLogRetroactiveMeal,
  onDeleteHistoryEntry
}) {
  const [fecha, setFecha] = useState(() => toLocalDateString());
  const [momento, setMomento] = useState('comida');
  const [recipeId, setRecipeId] = useState('');
  const [mode, setMode] = useState('cook');
  const [racionesCocinadas, setRacionesCocinadas] = useState(2);
  const [racionesComidas, setRacionesComidas] = useState(2);

  const selectedRecipe = recipes.find((r) => r.id === recipeId);

  const handleSelectRecipe = (id) => {
    setRecipeId(id);
    const found = recipes.find((r) => r.id === id);
    if (found) {
      const base = found.raciones_base || 2;
      setRacionesCocinadas(base);
      setRacionesComidas(Math.min(2, base));
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!selectedRecipe || !fecha) return;

    onLogRetroactiveMeal({
      fecha,
      momento,
      recipe: selectedRecipe,
      mode,
      racionesCocinadas: mode === 'cook' ? Number(racionesCocinadas) : 0,
      racionesComidas: Number(racionesComidas)
    });

    setRecipeId('');
  };

  const groupedByDate = history.reduce((acc, item) => {
    if (!acc[item.fecha]) acc[item.fecha] = [];
    acc[item.fecha].push(item);
    return acc;
  }, {});

  const sortedDates = Object.keys(groupedByDate).sort((a, b) => b.localeCompare(a));

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Formulario para anotar una comida pasada u olvidada */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <History className="w-5 h-5 text-emerald-600" />
          <h2 className="font-bold text-lg text-stone-800">Registrar comida o cocinado</h2>
        </div>

        <p className="text-xs text-stone-500">
          ¿Olvidaste marcar un plato o comiste algo fuera de planificación? Anótalo aquí con su fecha real para mantener el historial y los tuppers al día.
        </p>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-stone-600 mb-1">Fecha</label>
            <input
              type="date"
              required
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-stone-600 mb-1">Momento</label>
            <select
              value={momento}
              onChange={(e) => setMomento(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-2 text-sm bg-white"
            >
              <option value="comida">Comida</option>
              <option value="cena">Cena</option>
            </select>
          </div>

          <div className="sm:col-span-4">
            <label className="block text-xs font-semibold text-stone-600 mb-1">Receta</label>
            <select
              required
              value={recipeId}
              onChange={(e) => handleSelectRecipe(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-2 text-sm bg-white"
            >
              <option value="">-- Seleccionar plato --</option>
              {recipes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.titulo}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-stone-600 mb-1">Origen</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-2 text-sm bg-white"
            >
              <option value="cook">Cocinado ese día</option>
              <option value="tupper">Tupper de nevera</option>
            </select>
          </div>

          {mode === 'cook' && (
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Raciones cocinadas
              </label>
              <input
                type="number"
                min="1"
                value={racionesCocinadas}
                onChange={(e) => setRacionesCocinadas(Number(e.target.value))}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
          )}

          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              Raciones comidas
            </label>
            <input
              type="number"
              min="1"
              value={racionesComidas}
              onChange={(e) => setRacionesComidas(Number(e.target.value))}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div className={mode === 'cook' ? 'sm:col-span-6' : 'sm:col-span-9'}>
            <button
              type="submit"
              className="w-full flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Guardar en historial
            </button>
          </div>
        </form>
      </div>

      {/* Línea temporal permanente */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-5">
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <h3 className="font-bold text-base text-stone-800">
            Registro histórico ({history.length} platos)
          </h3>
          <span className="text-xs text-stone-400">
            Nunca se borra al reiniciar la semana
          </span>
        </div>

        {sortedDates.length === 0 ? (
          <p className="text-sm text-stone-400 text-center py-10">
            Aún no hay platos registrados en el historial.
          </p>
        ) : (
          <div className="space-y-5">
            {sortedDates.map((dateKey) => (
              <div key={dateKey} className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-stone-500">
                  <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{formatHumanDate(dateKey)}</span>
                </div>

                <div className="space-y-2 pl-5 border-l-2 border-stone-200">
                  {groupedByDate[dateKey].map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 bg-stone-50 rounded-xl border border-stone-200/80 px-4 py-2.5 text-sm"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold uppercase px-2 py-0.5 rounded bg-stone-200/70 text-stone-700">
                          {item.momento}
                        </span>
                        <span className="font-semibold text-stone-900">{item.titulo}</span>

                        {item.mode === 'cook' ? (
                          <span className="inline-flex items-center gap-1 text-xs text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded-full">
                            <Flame className="w-3 h-3" /> Cocinado ({item.racionesCocinadas} rac., comidas {item.racionesComidas})
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-sky-800 bg-sky-100/80 px-2 py-0.5 rounded-full">
                            <Snowflake className="w-3 h-3" /> Tupper ({item.racionesComidas} rac.)
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm('¿Eliminar este registro y revertir el cambio en nevera?')) {
                            onDeleteHistoryEntry(item);
                          }
                        }}
                        className="p-1.5 text-stone-400 hover:text-red-600 cursor-pointer"
                        title="Eliminar registro y revertir stock"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}