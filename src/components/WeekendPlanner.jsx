import { useState, useEffect } from 'react';
import {
  CalendarDays, ShoppingCart, Sparkles, RotateCcw, Check, Users,
  Flame, Snowflake, PackagePlus, PackageCheck, ChevronDown, ChevronUp, Undo2, Plus, X, History
} from 'lucide-react';
import { getRecommendedRecipes } from '../services/recommendationService';
import { pantryService, PANTRY_STATES, normalizeIngredientName } from '../services/pantryService';
import { getCycleDays, getSaturdayCycleStart } from '../services/historyService';

const CHECKED_KEY = 'recetario_shopping_checked_v1';

const MEALS = [
  { id: 'comida', label: 'Comida' },
  { id: 'cena', label: 'Cena' }
];

function toPlainObject(val) {
  return val && typeof val === 'object' && !Array.isArray(val) ? val : {};
}

function loadCheckedItems() {
  try {
    const saved = localStorage.getItem(CHECKED_KEY);
    return toPlainObject(saved ? JSON.parse(saved) : {});
  } catch {
    return {};
  }
}

function normalizeDish(entry, fallbackIdx = 0) {
  return {
    uid: entry.uid || `${entry.recipeId}_${fallbackIdx}`,
    historyId: entry.historyId || null,
    recipeId: entry.recipeId,
    mode: entry.mode || 'cook',
    racionesCocinar: Number(entry.racionesCocinar ?? entry.raciones ?? 2),
    racionesComer: Number(entry.racionesComer ?? entry.raciones ?? 2),
    completed: !!entry.completed,
    appliedDelta: Number(entry.appliedDelta || 0),
    appliedDate: entry.appliedDate || null
  };
}

function getSlotDishes(rawSlot) {
  if (!rawSlot) return [];
  if (Array.isArray(rawSlot)) {
    return rawSlot
      .filter((d) => d && typeof d === 'object' && d.recipeId)
      .map((d, idx) => normalizeDish(d, idx));
  }
  if (typeof rawSlot === 'object' && rawSlot.recipeId) {
    return [normalizeDish(rawSlot, 0)];
  }
  return [];
}

export default function WeekendPlanner({
  recipes = [],
  pantryItems = [],
  weekStart,
  slots,
  onUpdateSlots,
  onUpdatePantry,
  onCompletePlannerDish,
  onUndoPlannerDish,
  onSelectRecipe,
  onOpenHistory
}) {
  const [addingToSlot, setAddingToSlot] = useState(null);
  const [showCoveredPantry, setShowCoveredPantry] = useState(false);
  const [checkedItems, setCheckedItems] = useState(loadCheckedItems);

  const safeRecipes = Array.isArray(recipes) ? recipes : [];
  const safePantry = Array.isArray(pantryItems) ? pantryItems : [];
  const safeSlots = toPlainObject(slots);
  const validWeekStart =
    typeof weekStart === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(weekStart)
      ? weekStart
      : getSaturdayCycleStart();

  useEffect(() => {
    try {
      localStorage.setItem(CHECKED_KEY, JSON.stringify(toPlainObject(checkedItems)));
    } catch {
      // Ignorar si el almacenamiento está lleno
    }
  }, [checkedItems]);

  const cycleDays = getCycleDays(validWeekStart);
  const allSlots = cycleDays.flatMap((day) =>
    MEALS.map((meal) => ({
      key: `${day.id}_${meal.id}`,
      dayLabel: day.label,
      dateStr: day.dateStr,
      mealId: meal.id,
      mealLabel: meal.label
    }))
  );

  const buildDefaultDish = (recipeId) => {
    const recipe = safeRecipes.find((r) => r.id === recipeId);
    const stock = recipe?.raciones_disponibles || 0;
    const base = recipe?.raciones_base || 2;
    const defaultMode = stock > 0 ? 'tupper' : 'cook';
    const defaultComer = defaultMode === 'tupper' ? Math.min(2, stock) : Math.min(2, base);

    return {
      uid: crypto.randomUUID(),
      historyId: null,
      recipeId,
      mode: defaultMode,
      racionesCocinar: base,
      racionesComer: defaultComer,
      completed: false,
      appliedDelta: 0,
      appliedDate: null
    };
  };

  const addDishToSlot = (slotKey, recipeId) => {
    if (!recipeId) return;
    const currentDishes = getSlotDishes(safeSlots[slotKey]);
    const newDish = buildDefaultDish(recipeId);
    onUpdateSlots?.({
      ...safeSlots,
      [slotKey]: [...currentDishes, newDish]
    });
    setAddingToSlot(null);
  };

  const removeDishFromSlot = (slotKey, dishUid) => {
    const currentDishes = getSlotDishes(safeSlots[slotKey]);
    const target = currentDishes.find((d) => d.uid === dishUid);
    if (target?.completed) {
      onUndoPlannerDish?.(target);
    }

    const remaining = currentDishes.filter((d) => d.uid !== dishUid);
    const updatedSlots = { ...safeSlots };
    if (remaining.length === 0) {
      delete updatedSlots[slotKey];
    } else {
      updatedSlots[slotKey] = remaining;
    }
    onUpdateSlots?.(updatedSlots);
  };

  const changeDishRecipe = (slotKey, dishUid, newRecipeId) => {
    if (!newRecipeId) {
      removeDishFromSlot(slotKey, dishUid);
      return;
    }
    const currentDishes = getSlotDishes(safeSlots[slotKey]);
    const nextDishes = currentDishes.map((d) =>
      d.uid === dishUid && !d.completed ? { ...buildDefaultDish(newRecipeId), uid: dishUid } : d
    );
    onUpdateSlots?.({
      ...safeSlots,
      [slotKey]: nextDishes
    });
  };

  const updateDishField = (slotKey, dishUid, changes) => {
    const currentDishes = getSlotDishes(safeSlots[slotKey]);
    const nextDishes = currentDishes.map((d) => {
      if (d.uid !== dishUid || d.completed) return d;
      const updated = { ...d, ...changes };
      if (updated.mode === 'cook' && updated.racionesComer > updated.racionesCocinar) {
        updated.racionesComer = updated.racionesCocinar;
      }
      return updated;
    });

    onUpdateSlots?.({
      ...safeSlots,
      [slotKey]: nextDishes
    });
  };

  const handleToggleCompleted = (slotKey, dishUid, dateStr, mealId) => {
    const currentDishes = getSlotDishes(safeSlots[slotKey]);
    const target = currentDishes.find((d) => d.uid === dishUid);
    if (!target) return;

    const recipe = safeRecipes.find((r) => r.id === target.recipeId);
    if (!recipe) return;

    let updatedDish = target;
    if (!target.completed) {
      const result = onCompletePlannerDish?.({
        entry: target,
        recipe,
        dateStr,
        momento: mealId
      }) || { historyId: null, stockDelta: 0 };

      updatedDish = {
        ...target,
        completed: true,
        historyId: result.historyId,
        appliedDelta: result.stockDelta,
        appliedDate: dateStr
      };
    } else {
      onUndoPlannerDish?.(target);
      updatedDish = {
        ...target,
        completed: false,
        historyId: null,
        appliedDelta: 0,
        appliedDate: null
      };
    }

    onUpdateSlots?.({
      ...safeSlots,
      [slotKey]: currentDishes.map((d) => (d.uid === dishUid ? updatedDish : d))
    });
  };

  const handleAutoSuggest = () => {
    const suggestions = getRecommendedRecipes(safeRecipes, { onlyCurrentSeason: false });
    if (suggestions.length === 0) return;

    const usedIds = new Set(
      Object.values(safeSlots).flatMap((slot) => getSlotDishes(slot).map((d) => d.recipeId))
    );
    const available = suggestions.filter((r) => !usedIds.has(r.id));
    const pool = available.length > 0 ? available : suggestions;

    const nextSlots = { ...safeSlots };
    let idx = 0;

    for (const slot of allSlots) {
      const existing = getSlotDishes(nextSlots[slot.key]);
      if (existing.length === 0 && pool[idx % pool.length]) {
        const chosen = pool[idx % pool.length];
        const base = chosen.raciones_base || 2;
        nextSlots[slot.key] = [
          {
            uid: crypto.randomUUID(),
            historyId: null,
            recipeId: chosen.id,
            mode: 'cook',
            racionesCocinar: base,
            racionesComer: Math.min(2, base),
            completed: false,
            appliedDelta: 0,
            appliedDate: null
          }
        ];
        idx++;
      }
    }
    onUpdateSlots?.(nextSlots);
  };

  const handleClearSlotsOnly = () => {
    if (
      !window.confirm(
        '¿Vaciar las selecciones de esta semana? (Tus tuppers en nevera y tu historial guardado no se borrarán)'
      )
    ) {
      return;
    }
    onUpdateSlots?.({});
    setCheckedItems({});
  };

  // Cálculo de la lista de la compra cruzada con Despensa
  const { shoppingByCategory, coveredByPantry } = (() => {
    const aggregated = {};
    const coveredMap = {};
    const seenNormalizedNames = new Set();

    for (const slot of allSlots) {
      const dishes = getSlotDishes(safeSlots[slot.key]);

      for (const dish of dishes) {
        if (dish.mode !== 'cook' || dish.completed) continue;

        const recipe = safeRecipes.find((r) => r.id === dish.recipeId);
        if (!recipe) continue;

        const factor = dish.racionesCocinar / (recipe.raciones_base || 1);

        for (const ing of recipe.ingredientes || []) {
          const cleanName = (ing.nombre || '').trim();
          const normName = normalizeIngredientName(cleanName);
          if (!normName) continue;

          const pantryMatch = pantryService.findMatch(cleanName, safePantry);

          if (pantryMatch && pantryMatch.estado === PANTRY_STATES.TENGO) {
            coveredMap[normName] = {
              nombre: pantryMatch.nombre,
              categoria: pantryMatch.categoria || ing.categoria || 'despensa'
            };
            continue;
          }

          seenNormalizedNames.add(normName);
          const key = `${normName}__${ing.unidad}`;

          if (!aggregated[key]) {
            aggregated[key] = {
              key,
              nombre: cleanName,
              unidad: ing.unidad,
              categoria: ing.categoria || pantryMatch?.categoria || 'otros',
              cantidad: 0,
              pantryStatus: pantryMatch ? pantryMatch.estado : null,
              inPantry: !!pantryMatch
            };
          }
          aggregated[key].cantidad += (Number(ing.cantidad) || 0) * factor;
        }
      }
    }

    // Añadir básicos de despensa marcados como "Queda poco" o "Agotado"
    for (const item of safePantry) {
      if (item.estado === PANTRY_STATES.POCO || item.estado === PANTRY_STATES.AGOTADO) {
        const normName = normalizeIngredientName(item.nombre);
        if (!seenNormalizedNames.has(normName)) {
          const key = `${normName}__reponer`;
          aggregated[key] = {
            key,
            nombre: item.nombre,
            unidad: 'reponer',
            categoria: item.categoria || 'despensa',
            cantidad: 0,
            pantryStatus: item.estado,
            inPantry: true
          };
        }
      }
    }

    const grouped = {};
    for (const item of Object.values(aggregated)) {
      if (!grouped[item.categoria]) grouped[item.categoria] = [];
      grouped[item.categoria].push(item);
    }

    return {
      shoppingByCategory: grouped,
      coveredByPantry: Object.values(coveredMap)
    };
  })();

  const formatQty = (num) => {
    if (!num) return '';
    return Number.isInteger(num) ? num : num.toFixed(1).replace('.0', '');
  };

  const handleToggleCheck = (item) => {
    const nextChecked = !checkedItems[item.key];
    setCheckedItems((prev) => ({ ...prev, [item.key]: nextChecked }));

    if (
      nextChecked &&
      (item.pantryStatus === PANTRY_STATES.POCO || item.pantryStatus === PANTRY_STATES.AGOTADO)
    ) {
      const updatedPantry = pantryService.markAsReplenished(item.nombre);
      onUpdatePantry?.(updatedPantry);
    }
  };

  const handleMoveToPantry = (e, item) => {
    e.stopPropagation();
    const updatedPantry = pantryService.addItem({
      nombre: item.nombre,
      categoria: item.categoria,
      estado: PANTRY_STATES.TENGO
    });
    onUpdatePantry?.(updatedPantry);
  };

  const hasShoppingItems = Object.keys(shoppingByCategory).length > 0;
  const totalAssignedDishes = Object.values(safeSlots).reduce(
    (sum, slot) => sum + getSlotDishes(slot).length,
    0
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Columna izquierda: Calendario semanal (Sábado a Viernes) */}
      <div className="lg:col-span-7 space-y-4">
        <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <CalendarDays className="w-5 h-5 text-emerald-600" />
                <h2 className="font-bold text-lg text-stone-800">Planificador semanal</h2>
              </div>
              <p className="text-xs text-stone-400 mt-0.5">
                Se reinicia cada sábado conservando tus tuppers e historial.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenHistory}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-50 text-xs font-medium cursor-pointer"
                title="Registrar una comida de días anteriores"
              >
                <History className="w-3.5 h-3.5 text-emerald-600" /> Anotar día pasado
              </button>
              <button
                type="button"
                onClick={handleAutoSuggest}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" /> Sugerir
              </button>
              <button
                type="button"
                onClick={handleClearSlotsOnly}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 text-stone-500 hover:text-stone-800 text-xs cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Vaciar
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {cycleDays.map((day) => (
              <div
                key={day.id}
                className="rounded-xl border border-stone-200/80 bg-stone-50/70 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm text-stone-800">
                    {day.label} <span className="font-normal text-stone-400">· {day.shortDate}</span>
                  </h3>
                </div>

                <div className="space-y-3">
                  {MEALS.map((meal) => {
                    const slotKey = `${day.id}_${meal.id}`;
                    const dishes = getSlotDishes(safeSlots[slotKey]);

                    return (
                      <div
                        key={slotKey}
                        className="rounded-lg border border-stone-200 bg-white p-3 space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                            {meal.label}
                          </span>

                          {dishes.length > 0 && addingToSlot !== slotKey && (
                            <button
                              type="button"
                              onClick={() => setAddingToSlot(slotKey)}
                              className="flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" /> Añadir otro plato
                            </button>
                          )}
                        </div>

                        {dishes.length === 0 && (
                          <select
                            value=""
                            onChange={(e) => addDishToSlot(slotKey, e.target.value)}
                            className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          >
                            <option value="">-- Libre (elegir plato) --</option>
                            {safeRecipes.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.titulo}
                                {(r.raciones_disponibles || 0) > 0
                                  ? ` (${r.raciones_disponibles} tuppers)`
                                  : ''}
                              </option>
                            ))}
                          </select>
                        )}

                        {dishes.map((dish, dishIdx) => {
                          const recipe = safeRecipes.find((r) => r.id === dish.recipeId);
                          const stock = recipe?.raciones_disponibles || 0;
                          const sobrantes =
                            dish.mode === 'cook'
                              ? Math.max(0, dish.racionesCocinar - dish.racionesComer)
                              : 0;

                          return (
                            <div
                              key={dish.uid}
                              className={`rounded-lg border p-2.5 space-y-2 ${
                                dish.completed
                                  ? 'bg-emerald-50/50 border-emerald-200'
                                  : 'bg-stone-50/70 border-stone-200/80'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  {dishes.length > 1 && (
                                    <span className="flex-shrink-0 text-[11px] font-bold px-1.5 py-0.5 rounded bg-stone-200 text-stone-700">
                                      {dishIdx + 1}º
                                    </span>
                                  )}

                                  {dish.completed ? (
                                    <button
                                      type="button"
                                      onClick={() => recipe && onSelectRecipe?.(recipe)}
                                      className="font-semibold text-sm text-stone-800 hover:text-emerald-700 truncate text-left cursor-pointer"
                                    >
                                      {recipe?.titulo || 'Receta eliminada'}
                                    </button>
                                  ) : (
                                    <select
                                      value={dish.recipeId}
                                      onChange={(e) =>
                                        changeDishRecipe(slotKey, dish.uid, e.target.value)
                                      }
                                      className="w-full rounded-md border border-stone-300 bg-white px-2 py-1 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                    >
                                      {safeRecipes.map((r) => (
                                        <option key={r.id} value={r.id}>
                                          {r.titulo}
                                          {(r.raciones_disponibles || 0) > 0
                                            ? ` (${r.raciones_disponibles} tuppers)`
                                            : ''}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </div>

                                <div className="flex items-center gap-1.5 flex-shrink-0">
                                  {recipe && !dish.completed && (
                                    <button
                                      type="button"
                                      onClick={() => onSelectRecipe?.(recipe)}
                                      className="text-xs text-emerald-700 hover:underline px-1 cursor-pointer"
                                    >
                                      Ver
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => removeDishFromSlot(slotKey, dish.uid)}
                                    className="p-1 text-stone-400 hover:text-red-500 cursor-pointer"
                                    title="Quitar plato"
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>

                              {recipe && (
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                                  {/* Selector Cocinar vs Tupper */}
                                  <div className="flex items-center gap-1.5">
                                    <div className="inline-flex rounded-md border border-stone-200 overflow-hidden bg-white">
                                      <button
                                        type="button"
                                        disabled={dish.completed}
                                        onClick={() =>
                                          updateDishField(slotKey, dish.uid, { mode: 'cook' })
                                        }
                                        className={`flex items-center gap-1 px-2 py-1 font-semibold cursor-pointer ${
                                          dish.mode === 'cook'
                                            ? 'bg-amber-500 text-white'
                                            : 'text-stone-600 hover:bg-stone-50'
                                        }`}
                                      >
                                        <Flame className="w-3 h-3" /> Cocinar
                                      </button>
                                      <button
                                        type="button"
                                        disabled={dish.completed}
                                        onClick={() =>
                                          updateDishField(slotKey, dish.uid, { mode: 'tupper' })
                                        }
                                        className={`flex items-center gap-1 px-2 py-1 font-semibold cursor-pointer ${
                                          dish.mode === 'tupper'
                                            ? 'bg-sky-600 text-white'
                                            : 'text-stone-600 hover:bg-stone-50'
                                        }`}
                                      >
                                        <Snowflake className="w-3 h-3" /> Tupper
                                      </button>
                                    </div>

                                    {stock > 0 && (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-bold">
                                        <Snowflake className="w-3 h-3" /> {stock}
                                      </span>
                                    )}
                                  </div>

                                  {/* Controles de raciones */}
                                  <div className="flex flex-wrap items-center gap-2">
                                    {dish.mode === 'cook' && (
                                      <label className="flex items-center gap-1 text-stone-600">
                                        <span>Cocinar:</span>
                                        <input
                                          type="number"
                                          min={1}
                                          max={30}
                                          disabled={dish.completed}
                                          value={dish.racionesCocinar}
                                          onChange={(e) =>
                                            updateDishField(slotKey, dish.uid, {
                                              racionesCocinar: Math.max(
                                                1,
                                                Number(e.target.value) || 1
                                              )
                                            })
                                          }
                                          className="w-11 rounded border border-stone-300 bg-white px-1.5 py-0.5 text-center font-bold"
                                        />
                                      </label>
                                    )}

                                    <label className="flex items-center gap-1 text-stone-600">
                                      <Users className="w-3.5 h-3.5 text-stone-400" />
                                      <span>Comer:</span>
                                      <input
                                        type="number"
                                        min={1}
                                        max={dish.mode === 'cook' ? dish.racionesCocinar : 30}
                                        disabled={dish.completed}
                                        value={dish.racionesComer}
                                        onChange={(e) =>
                                          updateDishField(slotKey, dish.uid, {
                                            racionesComer: Math.max(1, Number(e.target.value) || 1)
                                          })
                                        }
                                        className="w-11 rounded border border-stone-300 bg-white px-1.5 py-0.5 text-center font-bold"
                                      />
                                    </label>

                                    {dish.mode === 'cook' && sobrantes > 0 && !dish.completed && (
                                      <span className="text-sky-700 font-semibold">
                                        (+{sobrantes} a nevera)
                                      </span>
                                    )}
                                  </div>

                                  {/* Botón Hecho / Deshacer */}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleToggleCompleted(
                                        slotKey,
                                        dish.uid,
                                        day.dateStr,
                                        meal.id
                                      )
                                    }
                                    className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                                      dish.completed
                                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                        : 'bg-white border border-stone-300 text-stone-700 hover:border-emerald-500 hover:text-emerald-700'
                                    }`}
                                  >
                                    {dish.completed ? (
                                      <>
                                        <Undo2 className="w-3 h-3" /> Hecho
                                      </>
                                    ) : (
                                      <>
                                        <Check className="w-3 h-3" /> Marcar hecho
                                      </>
                                    )}
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {addingToSlot === slotKey && (
                          <div className="flex items-center gap-2 pt-1">
                            <select
                              autoFocus
                              value=""
                              onChange={(e) => addDishToSlot(slotKey, e.target.value)}
                              className="flex-1 rounded-lg border border-emerald-400 bg-white px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            >
                              <option value="">-- Elegir otro plato --</option>
                              {safeRecipes.map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.titulo}
                                  {(r.raciones_disponibles || 0) > 0
                                    ? ` (${r.raciones_disponibles} tuppers)`
                                    : ''}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => setAddingToSlot(null)}
                              className="p-1.5 text-stone-400 hover:text-stone-700 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Columna derecha: Lista de la compra inteligente */}
      <div className="lg:col-span-5 space-y-4">
        <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-4 sticky top-28">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-emerald-600" />
              <h2 className="font-bold text-lg text-stone-800">Lista de la compra</h2>
            </div>

            {Object.keys(checkedItems).length > 0 && (
              <button
                type="button"
                onClick={() => setCheckedItems({})}
                className="text-xs text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                Limpiar tachados
              </button>
            )}
          </div>

          {totalAssignedDishes === 0 && !hasShoppingItems ? (
            <p className="text-sm text-stone-400 py-8 text-center">
              Asigna recetas en el planificador semanal o marca algún básico como agotado en Despensa para generar tu lista.
            </p>
          ) : (
            <div className="space-y-4">
              {!hasShoppingItems && (
                <p className="text-xs text-emerald-700 bg-emerald-50 p-3 rounded-lg">
                  ¡Todo cubierto! Los ingredientes necesarios ya los tienes en tu despensa.
                </p>
              )}

              {Object.entries(shoppingByCategory).map(([category, items]) => (
                <div key={category} className="space-y-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-400">
                    {category}
                  </h3>
                  <ul className="space-y-1.5">
                    {items.map((item) => {
                      const isChecked = !!checkedItems[item.key];
                      return (
                        <li
                          key={item.key}
                          onClick={() => handleToggleCheck(item)}
                          className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border text-sm cursor-pointer transition-colors ${
                            isChecked
                              ? 'bg-stone-50 border-stone-100 text-stone-400 line-through'
                              : 'bg-white border-stone-200 text-stone-800 hover:bg-stone-50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`flex-shrink-0 w-4 h-4 rounded flex items-center justify-center border ${
                                isChecked
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'border-stone-300'
                              }`}
                            >
                              {isChecked && <Check className="w-3 h-3" />}
                            </span>
                            <div className="truncate">
                              <span className="capitalize font-medium">{item.nombre}</span>
                              {item.pantryStatus && (
                                <span
                                  className={`ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded uppercase ${
                                    item.pantryStatus === PANTRY_STATES.AGOTADO
                                      ? 'bg-red-100 text-red-700'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {item.pantryStatus === PANTRY_STATES.AGOTADO
                                    ? 'Agotado'
                                    : 'Queda poco'}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 flex-shrink-0">
                            <span className="font-semibold text-xs text-stone-500">
                              {item.unidad === 'reponer'
                                ? 'Reponer'
                                : item.unidad === 'al gusto'
                                ? 'al gusto'
                                : `${formatQty(item.cantidad)} ${item.unidad}`}
                            </span>

                            {!item.inPantry && !isChecked && (
                              <button
                                type="button"
                                onClick={(e) => handleMoveToPantry(e, item)}
                                className="p-1 rounded text-stone-400 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                                title="Tengo en casa (guardar en Despensa)"
                              >
                                <PackagePlus className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}

              {/* Desplegable de ingredientes ya cubiertos por Despensa */}
              {coveredByPantry.length > 0 && (
                <div className="pt-2 border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => setShowCoveredPantry(!showCoveredPantry)}
                    className="w-full flex items-center justify-between text-xs font-semibold text-emerald-700 hover:text-emerald-800 py-1.5 cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <PackageCheck className="w-4 h-4" />
                      Ya tienes en despensa ({coveredByPantry.length})
                    </span>
                    {showCoveredPantry ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>

                  {showCoveredPantry && (
                    <ul className="mt-2 space-y-1 pl-2">
                      {coveredByPantry.map((item) => (
                        <li
                          key={item.nombre}
                          className="text-xs text-stone-500 capitalize flex items-center justify-between py-0.5"
                        >
                          <span>{item.nombre}</span>
                          <span className="text-[11px] text-emerald-600 font-medium">En casa</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}