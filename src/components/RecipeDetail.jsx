// ARCHIVO: src/components/RecipeDetail.jsx

import { useState, useEffect } from 'react';
import {
  ArrowLeft, Clock, Users, Edit2, Trash2,
  CheckCircle2, Calendar, Flame, Check, Sun, Snowflake, X
} from 'lucide-react';

export default function RecipeDetail({
  recipe,
  onBack,
  onEdit,
  onDelete,
  onMarkCooked,
  onUpdateStock,
  reservedTuppers = 0
}) {
  const [raciones, setRaciones] = useState(recipe.raciones_base || 2);
  const [cookingMode, setCookingMode] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [checkedIngs, setCheckedIngs] = useState({});
  const [checkedSteps, setCheckedSteps] = useState({});

  const [showCookDialog, setShowCookDialog] = useState(false);
  const [cookedPortions, setCookedPortions] = useState(recipe.raciones_base || 2);
  const [eatenPortions, setEatenPortions] = useState(Math.min(2, recipe.raciones_base || 2));

  useEffect(() => {
    setRaciones(recipe.raciones_base || 2);
    setCheckedIngs({});
    setCheckedSteps({});
    setShowCookDialog(false);
  }, [recipe.id]);

  const factor = raciones / (recipe.raciones_base || 1);
  const stockDisponible = recipe.raciones_disponibles || 0;

  useEffect(() => {
    let wakeLock = null;

    const requestWakeLock = async () => {
      if (!cookingMode || !('wakeLock' in navigator)) return;
      try {
        wakeLock = await navigator.wakeLock.request('screen');
        setWakeLockActive(true);
        wakeLock.addEventListener('release', () => setWakeLockActive(false));
      } catch {
        setWakeLockActive(false);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && cookingMode) {
        requestWakeLock();
      }
    };

    if (cookingMode) {
      requestWakeLock();
      document.addEventListener('visibilitychange', handleVisibility);
    } else {
      setWakeLockActive(false);
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (wakeLock) wakeLock.release().catch(() => {});
    };
  }, [cookingMode]);

  const formatCantidad = (cant) => {
    if (!cant) return '';
    const escalada = cant * factor;
    return Number.isInteger(escalada) ? escalada : escalada.toFixed(1).replace('.0', '');
  };

  const toggleIng = (idx) => {
    setCheckedIngs((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const toggleStep = (idx) => {
    setCheckedSteps((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const openCookDialog = () => {
    const base = Math.max(1, Number(raciones) || 2);
    setCookedPortions(base);
    setEatenPortions(Math.min(2, base));
    setShowCookDialog(true);
  };

  const handleConfirmCooked = (e) => {
    e.preventDefault();
    const cocinadas = Math.max(1, Number(cookedPortions) || 1);
    const comidas = Math.min(cocinadas, Math.max(0, Number(eatenPortions) || 0));
    onMarkCooked?.(recipe.id, {
      racionesCocinadas: cocinadas,
      racionesComidas: comidas
    });
    setShowCookDialog(false);
  };

  const ultimaVez = recipe.historial_cocinado?.length
    ? recipe.historial_cocinado[recipe.historial_cocinado.length - 1]
    : 'Nunca cocinada aún';

  const sobrasPreview = Math.max(0, cookedPortions - eatenPortions);

  return (
    <div
      className={`mx-auto rounded-2xl shadow-sm border transition-all space-y-6 ${
        cookingMode
          ? 'max-w-4xl bg-amber-50/40 border-amber-300 p-6 md:p-8'
          : 'max-w-3xl bg-white border-stone-200 p-6'
      }`}
    >
      {/* Cabecera */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200/70 pb-4">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-stone-600 hover:text-stone-900 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" /> Volver
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setCookingMode(!cookingMode)}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold border cursor-pointer transition-colors ${
              cookingMode
                ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
            }`}
          >
            <Flame className="w-4 h-4" />
            {cookingMode ? 'Salir Modo Cocina' : 'Modo Cocina'}
          </button>

          <button
            onClick={openCookDialog}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-sm font-medium cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" /> ¡Cocinada hoy!
          </button>

          {!cookingMode && (
            <>
              <button
                onClick={() => onEdit(recipe)}
                className="p-2 rounded-lg text-stone-600 hover:bg-stone-100 cursor-pointer"
                title="Editar"
              >
                <Edit2 className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  if (window.confirm('¿Seguro que quieres borrar esta receta?')) onDelete(recipe.id);
                }}
                className="p-2 rounded-lg text-red-500 hover:bg-red-50 cursor-pointer"
                title="Eliminar"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Panel rápido al pulsar ¡Cocinada hoy! */}
      {showCookDialog && (
        <form
          onSubmit={handleConfirmCooked}
          className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-emerald-950">
              Registrar cocinado de hoy y tuppers sobrantes
            </h3>
            <button
              type="button"
              onClick={() => setShowCookDialog(false)}
              className="p-1 text-emerald-700 hover:text-emerald-950 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-emerald-900 mb-1">
                Raciones cocinadas hoy
              </label>
              <input
                type="number"
                min="1"
                max="30"
                value={cookedPortions}
                onChange={(e) => {
                  const val = Math.max(1, Number(e.target.value));
                  setCookedPortions(val);
                  if (eatenPortions > val) setEatenPortions(val);
                }}
                className="w-full rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-sm font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-emerald-900 mb-1">
                Raciones comidas hoy
              </label>
              <input
                type="number"
                min="0"
                max={cookedPortions}
                value={eatenPortions}
                onChange={(e) => {
                  const val = Math.min(cookedPortions, Math.max(0, Number(e.target.value)));
                  setEatenPortions(val);
                }}
                className="w-full rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-sm font-semibold"
              />
            </div>

            <button
              type="submit"
              className="w-full px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
            >
              Guardar ({sobrasPreview > 0 ? `+${sobrasPreview} nevera` : 'sin sobras'})
            </button>
          </div>
        </form>
      )}

      {/* Aviso de pantalla activa en Modo Cocina */}
      {cookingMode && (
        <div className="flex items-center justify-between bg-amber-100/80 text-amber-900 px-4 py-2.5 rounded-xl text-xs font-medium">
          <span className="flex items-center gap-1.5">
            <Sun className="w-4 h-4 text-amber-600" />
            {wakeLockActive
              ? 'Pantalla bloqueada para que no se apague mientras cocinas.'
              : 'Modo lectura ampliada activo. Toca los ingredientes o pasos para marcarlos.'}
          </span>
        </div>
      )}

      {/* Título y metadatos */}
      <div>
        <h1 className={`${cookingMode ? 'text-3xl md:text-4xl' : 'text-2xl md:text-3xl'} font-bold text-stone-900`}>
          {recipe.titulo}
        </h1>
        <div className="flex flex-wrap items-center gap-4 mt-3 text-sm text-stone-600">
          <span className="flex items-center gap-1">
            <Clock className="w-4 h-4 text-emerald-600" /> {recipe.tiempo_minutos} min
          </span>
          <span className="flex items-center gap-1">
            <Calendar className="w-4 h-4 text-emerald-600" /> Última vez: {ultimaVez}
          </span>
          <span className="capitalize text-stone-500">Temporada: {recipe.temporada.join(', ')}</span>
        </div>
        {recipe.etiquetas?.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-3">
            {recipe.etiquetas.map((tag) => (
              <span key={tag} className="px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-600 text-xs">
                #{tag}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Control de tuppers disponibles en frigorífico / congelador */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-sky-50/70 border border-sky-200/80 rounded-xl px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Snowflake className="w-5 h-5 text-sky-600 flex-shrink-0" />
          <div>
            <p className="text-sm font-semibold text-sky-950">
              Tuppers en frigorífico / congelador
            </p>
            <p className="text-xs text-sky-700">
              {reservedTuppers > 0
                ? `${reservedTuppers} rac. ya reservadas en el planificador semanal.`
                : 'Ajusta manualmente si consumes o guardas raciones.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 bg-white px-3 py-1 rounded-lg border border-sky-200">
          <button
            type="button"
            onClick={() => onUpdateStock?.(recipe.id, -1)}
            disabled={stockDisponible <= 0}
            className="px-2 font-bold text-sky-700 hover:text-sky-950 disabled:opacity-30 cursor-pointer"
          >
            -
          </button>
          <span className="text-sm font-bold text-sky-950 w-16 text-center">
            {stockDisponible} rac.
          </span>
          <button
            type="button"
            onClick={() => onUpdateStock?.(recipe.id, 1)}
            className="px-2 font-bold text-sky-700 hover:text-sky-950 cursor-pointer"
          >
            +
          </button>
        </div>
      </div>

      {/* Escalador de raciones + Ingredientes */}
      <div className="bg-stone-50 rounded-xl border border-stone-200/80 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className={`font-bold text-stone-800 ${cookingMode ? 'text-xl' : 'text-base'}`}>
            Ingredientes
          </h2>
          <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-stone-200">
            <Users className="w-4 h-4 text-emerald-600" />
            <button
              onClick={() => setRaciones(Math.max(1, raciones - 1))}
              className="px-2 font-bold text-stone-600 hover:text-stone-900 cursor-pointer"
            >
              -
            </button>
            <span className="text-sm font-semibold w-16 text-center">{raciones} rac.</span>
            <button
              onClick={() => setRaciones(raciones + 1)}
              className="px-2 font-bold text-stone-600 hover:text-stone-900 cursor-pointer"
            >
              +
            </button>
          </div>
        </div>

        <ul className="divide-y divide-stone-200/70">
          {recipe.ingredientes.map((ing, idx) => {
            const done = !!checkedIngs[idx];
            return (
              <li
                key={idx}
                onClick={() => cookingMode && toggleIng(idx)}
                className={`py-2.5 flex items-center justify-between transition-opacity ${
                  cookingMode ? 'text-lg cursor-pointer select-none' : 'text-sm'
                } ${done ? 'opacity-40 line-through' : ''}`}
              >
                <div className="flex items-center gap-3">
                  {cookingMode && (
                    <span
                      className={`w-5 h-5 rounded flex items-center justify-center border ${
                        done ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-stone-300'
                      }`}
                    >
                      {done && <Check className="w-3.5 h-3.5" />}
                    </span>
                  )}
                  <span className="text-stone-800 font-medium capitalize">{ing.nombre}</span>
                </div>
                <span className="text-stone-700 font-bold">
                  {ing.unidad === 'al gusto' ? 'al gusto' : `${formatCantidad(ing.cantidad)} ${ing.unidad}`}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Pasos */}
      <div className="space-y-4">
        <h2 className={`font-bold text-stone-800 ${cookingMode ? 'text-xl' : 'text-lg'}`}>
          Preparación
        </h2>
        <ol className="space-y-4">
          {recipe.pasos.map((paso, idx) => {
            const done = !!checkedSteps[idx];
            return (
              <li
                key={idx}
                onClick={() => cookingMode && toggleStep(idx)}
                className={`flex gap-4 rounded-xl transition-all ${
                  cookingMode
                    ? 'p-4 bg-white border border-stone-200 cursor-pointer select-none shadow-xs'
                    : ''
                } ${done ? 'opacity-45' : ''}`}
              >
                <span
                  className={`flex-shrink-0 rounded-full font-bold flex items-center justify-center ${
                    cookingMode ? 'w-9 h-9 text-base' : 'w-7 h-7 text-sm'
                  } ${
                    done
                      ? 'bg-emerald-600 text-white'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {done ? <Check className="w-4 h-4" /> : idx + 1}
                </span>
                <p
                  className={`text-stone-800 leading-relaxed ${
                    cookingMode ? 'text-lg md:text-xl pt-0.5' : 'pt-0.5'
                  } ${done ? 'line-through' : ''}`}
                >
                  {paso}
                </p>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}