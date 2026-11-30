import { useState } from 'react';
import { History, Plus, Trash2, Calendar, Flame, Snowflake, Users } from 'lucide-react';
import { toLocalDateString } from '../services/historyService';

function getYesterdayStr() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toLocalDateString(d);
}

export default function HistoryView({ recipes, history, onLogRetroactiveMeal, onDeleteHistoryEntry }) {
  const [fecha, setFecha] = useState(getYesterdayStr);
  const [momento, setMomento] = useState('comida');
  const [recipeId, setRecipeId] = useState('');
  const [mode, setMode] = useState('cook');
  const [racionesCocinadas, setRacionesCocinadas] = useState(2);
  const [racionesComidas, setRacionesComidas] = useState(1);

  const handleSelectRecipe = (id) => {
    setRecipeId(id);
    const found = recipes.find((r) => r.id === id);
    if (!found) return;
    const stock = found.raciones_disponibles || 0;
    const base = found.raciones_base || 2;
    if (stock > 0) {
      setMode('tupper');
      setRacionesComidas(1);
    } else {
      setMode('cook');
      setRacionesCocinadas(base);
      setRacionesComidas(Math.min(2, base));
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!recipeId || !fecha) return;
    const recipe = recipes.find((r) => r.id === recipeId);
    if (!recipe) return;

    const cocinar = mode === 'cook' ? Math.max(1, Number(racionesCocinadas)) : 0;
    const comer =
      mode === 'cook'
        ? Math.min(cocinar, Math.max(1, Number(racionesComidas)))
        : Math.max(1, Number(racionesComidas));

    onLogRetroactiveMeal({
      fecha,
      momento,
      recipe,
      mode,
      racionesCocinadas: cocinar,
      racionesComidas: comer
    });

    setRecipeId('');
  };

  const groupedByDate = history.reduce((acc, item) => {
    if (!acc[item.fecha]) acc[item.fecha] = [];
    acc[item.fecha].push(item);
    return acc;
  }, {});

  const formatReadableDate = (dateStr) => {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString('es-ES', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  };

  return (
    <div className="space-y-6">
      {/* Formulario rápido para anotar comidas pasadas / olvidadas */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Calendar className="w-5 h-5 text-emerald-600" />
          <h2 className="font-bold text-lg text-stone-800">Registrar comida pasada o de hoy</h2>
        </div>

        <p className="text-xs text-stone-500">
          Si olvidaste marcar un plato hace unos días, regístralo aquí con su fecha real. Actualizará automáticamente tu historial de recomendaciones y los tuppers que te quedan en la nevera.
        </p>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-stone-500 mb-1">Fecha</label>
            <input
              type="date"
              required
              max={toLocalDateString()}
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-stone-500 mb-1">Momento</label>
            <select
              value={momento}
              onChange={(e) => setMomento(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="comida">Comida</option>
              <option value="cena">Cena</option>
            </select>
          </div>

          <div className="sm:col-span-7">
            <label className="block text-xs font-medium text-stone-500 mb-1">Receta</label>
            <select
              required
              value={recipeId}
              onChange={(e) => handleSelectRecipe(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="">-- Seleccionar plato --</option>
              {recipes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.titulo}
                  {(r.raciones_disponibles || 0) > 0
                    ? ` (${r.raciones_disponibles} en nevera)`
                    : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-stone-500 mb-1">¿Cómo lo tomaste?</label>
            <div className="flex rounded-lg border border-stone-200 overflow-hidden text-xs font-semibold">
              <button
                type="button"
                onClick={() => setMode('cook')}
                className={`flex-1 flex items-center justify-center gap-1 py-2 cursor-pointer ${
                  mode === 'cook' ? 'bg-amber-500 text-white' : 'bg-white text-stone-600'
                }`}
              >
                <Flame className="w-3.5 h-3.5" /> Lo cociné ese día
              </button>
              <button
                type="button"
                onClick={() => setMode('tupper')}
                className={`flex-1 flex items-center justify-center gap-1 py-2 cursor-pointer ${
                  mode === 'tupper' ? 'bg-sky-600 text-white' : 'bg-white text-stone-600'
                }`}
              >
                <Snowflake className="w-3.5 h-3.5" /> Era tupper
              </button>
            </div>
          </div>

          {mode === 'cook' && (
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-stone-500 mb-1">Raciones cocinadas</label>
              <input
                type="number"
                min="1"
                max="30"
                value={racionesCocinadas}
                onChange={(e) => {
                  const val = Math.max(1, Number(e.target.value));
                  setRacionesCocinadas(val);
                  if (racionesComidas > val) setRacionesComidas(val);
                }}
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
              />
            </div>
          )}

          <div className={mode === 'cook' ? 'sm:col-span-3' : 'sm:col-span-6'}>
            <label className="block text-xs font-medium text-stone-500 mb-1">Raciones comidas</label>
            <input
              type="number"
              min="1"
              max={mode === 'cook' ? racionesCocinadas : 20}
              value={racionesComidas}
              onChange={(e) => setRacionesComidas(Math.max(1, Number(e.target.value)))}
              className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              className="w-full flex items-center justify-center gap-1 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Guardar
            </button>
          </div>
        </form>
      </div>

      {/* Línea temporal de comidas registradas */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-emerald-600" />
            <h2 className="font-bold text-lg text-stone-800">Memoria de comidas ({history.length})</h2>
          </div>
        </div>

        {history.length === 0 ? (
          <p className="text-sm text-stone-400 py-8 text-center">
            Aún no hay registros. Cada plato que marques como <strong>Hecho</strong> en el planificador o anotes arriba quedará guardado aquí para siempre.
          </p>
        ) : (
          <div className="space-y-5">
            {Object.entries(groupedByDate).map(([dateStr, items]) => (
              <div key={dateStr} className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 capitalize">
                  {formatReadableDate(dateStr)}
                </h3>

                <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl overflow-hidden">
                  {items.map((item) => (
                    <div key={item.id} className="p-3.5 bg-stone-50/40 flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-stone-200 text-stone-700">
                            {item.momento}
                          </span>
                          <span className="font-semibold text-stone-900">{item.titulo}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-stone-500">
                          {item.mode === 'cook' ? (
                            <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                              <Flame className="w-3.5 h-3.5" /> Cocinado ({item.racionesCocinadas} rac.)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-sky-700 font-medium">
                              <Snowflake className="w-3.5 h-3.5" /> Tupper
                            </span>
                          )}

                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3.5 h-3.5" /> Comidas: {item.racionesComidas} rac.
                          </span>

                          {item.stockDelta > 0 && (
                            <span className="text-sky-700 font-medium">
                              (+{item.stockDelta} guardadas en nevera)
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm('¿Eliminar este registro y revertir el ajuste en tuppers?')) {
                            onDeleteHistoryEntry(item);
                          }
                        }}
                        className="p-1.5 text-stone-400 hover:text-red-600 cursor-pointer"
                        title="Eliminar registro y revertir tuppers"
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