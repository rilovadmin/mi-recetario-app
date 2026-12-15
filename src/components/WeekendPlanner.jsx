// ARCHIVO: src/components/WeekendPlanner.jsx

import { useState, useEffect } from 'react';
import {
  CalendarDays, ShoppingCart, Sparkles, RotateCcw, Check, Users,
  Flame, Snowflake, PackagePlus, PackageCheck, ChevronDown, ChevronUp, Undo2, Plus, X, History, Trash2
} from 'lucide-react';
import { getRecommendedRecipes } from '../services/recommendationService';
import {
  pantryService,
  PANTRY_STATES,
  getIngredientCanonicalKey,
  formatIngredientPlural
} from '../services/pantryService';
import { getCycleDays, getSaturdayCycleStart } from '../services/historyService';

const CHECKED_KEY = 'recetario_shopping_checked_v1';

const MEALS = [
  { id: 'comida', label: 'Comida' },
  { id: 'cena', label: 'Cena' }
];

const CATEGORY_ORDER = [
  'verduras', 'frutas', 'carniceria', 'pescaderia',
  'lacteos', 'legumbres', 'congelados', 'despensa', 'otros'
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
  checkedItems: externalCheckedItems,
  onUpdateSlots,
  onUpdatePantry,
  onUpdateCheckedItems,
  onCompletePlannerDish,
  onUndoPlannerDish,
  onSelectRecipe,
  onOpenHistory
}) {
  const [addingToSlot, setAddingToSlot] = useState(null);
  const [showCoveredPantry, setShowCoveredPantry] = useState(false);
  const [localCheckedItems, setLocalCheckedItems] = useState(loadCheckedItems);

  const safeRecipes = Array.isArray(recipes) ? recipes : [];
  const safePantry = Array.isArray(pantryItems) ? pantryItems : [];
  const safeSlots = toPlainObject(slots);
  const checkedItems = externalCheckedItems
    ? toPlainObject(externalCheckedItems)
    : localCheckedItems;

  const validWeekStart =
    typeof weekStart === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(weekStart)
      ? weekStart
      : getSaturdayCycleStart();

  useEffect(() => {
    if (externalCheckedItems) {
      try {
        localStorage.setItem(CHECKED_KEY, JSON.stringify(toPlainObject(externalCheckedItems)));
      } catch {
        // Ignorar si el almacenamiento está lleno
      }
    }
  }, [externalCheckedItems]);

  const updateChecked = (updater) => {
    const next = toPlainObject(typeof updater === 'function' ? updater(checkedItems) : updater);
    setLocalCheckedItems(next);
    try {
      localStorage.setItem(CHECKED_KEY, JSON.stringify(next));
    } catch {
      // Ignorar si el almacenamiento está lleno
    }
    onUpdateCheckedItems?.(next);
  };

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

  // Calcular tuppers ya comprometidos en platos pendientes de esta semana
  const reservedTuppersByRecipe = (() => {
    const map = {};
    for (const slot of allSlots) {
      for (const dish of getSlotDishes(safeSlots[slot.key])) {
        if (!dish.completed && dish.mode === 'tupper') {
          map[dish.recipeId] = (map[dish.recipeId] || 0) + (Number(dish.racionesComer) || 0);
        }
      }
    }
    return map;
  })();

  const getFreeTuppersForRecipe = (recipeId) => {
    const recipe = safeRecipes.find((r) => r.id === recipeId);
    const totalStock = recipe?.raciones_disponibles || 0;
    const reserved = reservedTuppersByRecipe[recipeId] || 0;
    return Math.max(0, totalStock - reserved);
  };

  const buildDefaultDish = (recipeId) => {
    const recipe = safeRecipes.find((r) => r.id === recipeId);
    const freeStock = getFreeTuppersForRecipe(recipeId);
    const base = recipe?.raciones_base || 2;
    const defaultMode = freeStock > 0 ? 'tupper' : 'cook';
    const defaultComer = defaultMode === 'tupper' ? Math.min(2, freeStock) : Math.min(2, base);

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
    updateChecked({});
  };

  // --- LISTA DE LA COMPRA INTELIGENTE ---
  const { shoppingByCategory, coveredByPantry } = (() => {
    const aggregated = {};

    // 1. Sumar solo platos pendientes (no hechos) en modo "Cocinar"
    for (const slot of allSlots) {
      const dishes = getSlotDishes(safeSlots[slot.key]);
      for (const entry of dishes) {
        if (entry.completed || entry.mode !== 'cook') continue;

        const recipe = safeRecipes.find((r) => r.id === entry.recipeId);
        if (!recipe) continue;

        const baseRaciones = Number(recipe.raciones_base) || 1;
        const factor = entry.racionesCocinar / baseRaciones;

        for (const ing of recipe.ingredientes || []) {
          if (!ing || typeof ing.nombre !== 'string') continue;
          const canonicalKey = getIngredientCanonicalKey(ing.nombre);
          if (!canonicalKey) continue;

          const unidad = ing.unidad || 'ud';
          const key = `${canonicalKey}__${unidad}`;
          if (!aggregated[key]) {
            aggregated[key] = {
              key,
              canonicalKey,
              nombre: formatIngredientPlural(ing.nombre.trim()),
              unidad,
              categoria: ing.categoria || 'otros',
              cantidad: 0,
              fromRecipe: true,
              pantryStatus: null
            };
          }
          aggregated[key].cantidad += (Number(ing.cantidad) || 0) * factor;
        }
      }
    }

    const toBuyList = [];
    const coveredList = [];
    const includedCanonicalNames = new Set();

    // 2. Cruzar con Despensa (ignora mayúsculas, tildes y plurales)
    for (const item of Object.values(aggregated)) {
      includedCanonicalNames.add(item.canonicalKey);
      const pantryMatch = pantryService.findMatch(item.nombre, safePantry);

      if (pantryMatch && pantryMatch.estado === PANTRY_STATES.TENGO) {
        coveredList.push(item);
      } else {
        toBuyList.push({
          ...item,
          inPantry: !!pantryMatch,
          pantryStatus: pantryMatch ? pantryMatch.estado : null
        });
      }
    }

    // 3. Añadir básicos de Despensa en "Queda poco" o "Agotado" aunque no estén en recetas
    for (const pItem of safePantry) {
      if (!pItem || typeof pItem.nombre !== 'string') continue;
      if (pItem.estado === PANTRY_STATES.POCO || pItem.estado === PANTRY_STATES.AGOTADO) {
        const canonicalKey = getIngredientCanonicalKey(pItem.nombre);
        if (canonicalKey && !includedCanonicalNames.has(canonicalKey)) {
          toBuyList.push({
            key: `pantry_${pItem.id || canonicalKey}`,
            canonicalKey,
            nombre: formatIngredientPlural(pItem.nombre.trim()),
            unidad: 'reponer',
            categoria: pItem.categoria || 'despensa',
            cantidad: 0,
            fromRecipe: false,
            inPantry: true,
            pantryStatus: pItem.estado
          });
        }
      }
    }

    // 4. Ordenar por pasillos del supermercado
    const grouped = {};
    for (const item of toBuyList) {
      const cat = item.categoria || 'otros';
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push(item);
    }

    const orderedGrouped = {};
    const sortedCategories = Object.keys(grouped).sort((a, b) => {
      const idxA = CATEGORY_ORDER.indexOf(a);
      const idxB = CATEGORY_ORDER.indexOf(b);
      return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
    });

    for (const cat of sortedCategories) {
      orderedGrouped[cat] = grouped[cat];
    }

    return { shoppingByCategory: orderedGrouped, coveredByPantry: coveredList };
  })();

  const handleToggleCheck = (item) => {
    const nextChecked = !checkedItems[item.key];
    updateChecked((prev) => ({ ...toPlainObject(prev), [item.key]: nextChecked }));

    if (
      nextChecked &&
      (item.pantryStatus === PANTRY_STATES.POCO || item.pantryStatus === PANTRY_STATES.AGOTADO)
    ) {
      const updatedPantry = pantryService.markAsReplenished(item.nombre);
      onUpdatePantry?.(updatedPantry);
    }
  };

  const handleClearChecked = () => {
    updateChecked({});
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

  const formatQty = (num) => (Number.isInteger(num) ? num : Number(num.toFixed(1)));
  const hasItemsToBuy = Object.keys(shoppingByCategory).length > 0;
  const hasAnyChecked = Object.values(checkedItems).some(Boolean);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Columna izquierda: Calendario Semanal (Sábado a Viernes) */}
      <div className="lg:col-span-7 space-y-4">
        <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-3">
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
                    {day.label}{' '}
                    <span className="font-normal text-stone-400">· {day.shortDate}</span>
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
                            {safeRecipes.map((r) => {
                              const free = getFreeTuppersForRecipe(r.id);
                              return (
                                <option key={r.id} value={r.id}>
                                  {r.titulo}
                                  {free > 0 ? ` (${free} en nevera)` : ''}
                                </option>
                              );
                            })}
                          </select>
                        )}

                        {dishes.map((entry, dishIdx) => {
                          const assignedRecipe = safeRecipes.find((r) => r.id === entry.recipeId);
                          if (!assignedRecipe) return null;

                          const totalStock = assignedRecipe.raciones_disponibles || 0;
                          const otherReserved =
                            (reservedTuppersByRecipe[entry.recipeId] || 0) -
                            (!entry.completed && entry.mode === 'tupper'
                              ? entry.racionesComer
                              : 0);
                          const maxTuppersAvailable = Math.max(0, totalStock - otherReserved);

                          const sobrasCalculadas =
                            entry.mode === 'cook'
                              ? Math.max(0, entry.racionesCocinar - entry.racionesComer)
                              : 0;

                          return (
                            <div
                              key={entry.uid}
                              className={`p-2.5 rounded-lg border space-y-2 ${
                                entry.completed
                                  ? 'bg-emerald-50/60 border-emerald-200'
                                  : 'bg-stone-50/60 border-stone-200/80'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                {dishes.length > 1 && (
                                  <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-stone-200 text-stone-700">
                                    {dishIdx + 1}º
                                  </span>
                                )}

                                <select
                                  disabled={entry.completed}
                                  value={entry.recipeId}
                                  onChange={(e) =>
                                    changeDishRecipe(slotKey, entry.uid, e.target.value)
                                  }
                                  className="flex-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                >
                                  {safeRecipes.map((r) => {
                                    const free = getFreeTuppersForRecipe(r.id);
                                    return (
                                      <option key={r.id} value={r.id}>
                                        {r.titulo}
                                        {free > 0 ? ` (${free} en nevera)` : ''}
                                      </option>
                                    );
                                  })}
                                </select>

                                <button
                                  type="button"
                                  onClick={() => onSelectRecipe?.(assignedRecipe)}
                                  className="px-2 py-1.5 rounded-lg border border-stone-200 bg-white text-xs font-medium text-stone-600 hover:bg-stone-50 cursor-pointer"
                                >
                                  Ver
                                </button>

                                <button
                                  type="button"
                                  onClick={() => removeDishFromSlot(slotKey, entry.uid)}
                                  className="p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                  title="Quitar plato"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>

                              <div className="pt-1.5 border-t border-stone-200/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                                {/* Selector Cocinar vs Tupper */}
                                <div className="flex rounded-md border border-stone-200 overflow-hidden font-medium">
                                  <button
                                    type="button"
                                    disabled={entry.completed}
                                    onClick={() =>
                                      updateDishField(slotKey, entry.uid, { mode: 'cook' })
                                    }
                                    className={`flex items-center gap-1 px-2 py-1 cursor-pointer ${
                                      entry.mode === 'cook'
                                        ? 'bg-amber-600 text-white'
                                        : 'bg-white text-stone-600 hover:bg-stone-50'
                                    } disabled:opacity-60`}
                                  >
                                    <Flame className="w-3 h-3" /> Cocinar
                                  </button>
                                  <button
                                    type="button"
                                    disabled={
                                      entry.completed ||
                                      (maxTuppersAvailable <= 0 && entry.mode !== 'tupper')
                                    }
                                    onClick={() =>
                                      updateDishField(slotKey, entry.uid, {
                                        mode: 'tupper',
                                        racionesComer: Math.min(
                                          entry.racionesComer || 1,
                                          Math.max(1, maxTuppersAvailable)
                                        )
                                      })
                                    }
                                    title={
                                      maxTuppersAvailable <= 0
                                        ? 'No hay tuppers libres en nevera'
                                        : `Usar tupper (${maxTuppersAvailable} disp.)`
                                    }
                                    className={`flex items-center gap-1 px-2 py-1 cursor-pointer ${
                                      entry.mode === 'tupper'
                                        ? 'bg-sky-600 text-white'
                                        : 'bg-white text-stone-600 hover:bg-stone-50'
                                    } disabled:opacity-40`}
                                  >
                                    <Snowflake className="w-3 h-3" /> Tupper ({maxTuppersAvailable})
                                  </button>
                                </div>

                                {/* Controles de raciones según modo */}
                                {entry.mode === 'cook' ? (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <div className="flex items-center gap-1 bg-stone-50 px-2 py-0.5 rounded border border-stone-200">
                                      <span className="text-stone-500">Hacer:</span>
                                      <button
                                        type="button"
                                        disabled={entry.completed}
                                        onClick={() =>
                                          updateDishField(slotKey, entry.uid, {
                                            racionesCocinar: Math.max(1, entry.racionesCocinar - 1)
                                          })
                                        }
                                        className="px-1 font-bold cursor-pointer"
                                      >
                                        -
                                      </button>
                                      <span className="font-bold">{entry.racionesCocinar}</span>
                                      <button
                                        type="button"
                                        disabled={entry.completed}
                                        onClick={() =>
                                          updateDishField(slotKey, entry.uid, {
                                            racionesCocinar: entry.racionesCocinar + 1
                                          })
                                        }
                                        className="px-1 font-bold cursor-pointer"
                                      >
                                        +
                                      </button>
                                    </div>

                                    <div className="flex items-center gap-1 bg-stone-50 px-2 py-0.5 rounded border border-stone-200">
                                      <Users className="w-3 h-3 text-emerald-600" />
                                      <span className="text-stone-500">Comer:</span>
                                      <button
                                        type="button"
                                        disabled={entry.completed}
                                        onClick={() =>
                                          updateDishField(slotKey, entry.uid, {
                                            racionesComer: Math.max(1, entry.racionesComer - 1)
                                          })
                                        }
                                        className="px-1 font-bold cursor-pointer"
                                      >
                                        -
                                      </button>
                                      <span className="font-bold">{entry.racionesComer}</span>
                                      <button
                                        type="button"
                                        disabled={entry.completed}
                                        onClick={() =>
                                          updateDishField(slotKey, entry.uid, {
                                            racionesComer: Math.min(
                                              entry.racionesCocinar,
                                              entry.racionesComer + 1
                                            )
                                          })
                                        }
                                        className="px-1 font-bold cursor-pointer"
                                      >
                                        +
                                      </button>
                                    </div>

                                    {sobrasCalculadas > 0 && !entry.completed && (
                                      <span className="text-[11px] font-medium text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded">
                                        +{sobrasCalculadas} nevera
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-1.5">
                                    <div className="flex items-center gap-1 bg-sky-50/70 px-2 py-0.5 rounded border border-sky-200">
                                      <Users className="w-3 h-3 text-sky-600" />
                                      <span>Comer:</span>
                                      <button
                                        type="button"
                                        disabled={entry.completed}
                                        onClick={() =>
                                          updateDishField(slotKey, entry.uid, {
                                            racionesComer: Math.max(1, entry.racionesComer - 1)
                                          })
                                        }
                                        className="px-1 font-bold cursor-pointer"
                                      >
                                        -
                                      </button>
                                      <span className="font-bold">{entry.racionesComer}</span>
                                      <button
                                        type="button"
                                        disabled={
                                          entry.completed ||
                                          entry.racionesComer >= Math.max(1, maxTuppersAvailable)
                                        }
                                        onClick={() =>
                                          updateDishField(slotKey, entry.uid, {
                                            racionesComer: Math.min(
                                              Math.max(1, maxTuppersAvailable),
                                              entry.racionesComer + 1
                                            )
                                          })
                                        }
                                        className="px-1 font-bold cursor-pointer disabled:opacity-40"
                                      >
                                        +
                                      </button>
                                    </div>
                                    <span className="text-[11px] text-sky-700 font-medium">
                                      Sin compra
                                    </span>
                                  </div>
                                )}

                                {/* Botón Hecho / Guardado */}
                                {!entry.completed ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleToggleCompleted(slotKey, entry.uid, day.dateStr, meal.id)
                                    }
                                    className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white font-semibold hover:bg-emerald-700 cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" /> Hecho
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleToggleCompleted(slotKey, entry.uid, day.dateStr, meal.id)
                                    }
                                    className="flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-100 text-emerald-800 font-semibold hover:bg-emerald-200 cursor-pointer"
                                  >
                                    <Undo2 className="w-3 h-3" /> Guardado
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}

                        {addingToSlot === slotKey && (
                          <div className="flex items-center gap-2 pt-1">
                            <select
                              autoFocus
                              value=""
                              onChange={(e) => addDishToSlot(slotKey, e.target.value)}
                              className="flex-1 rounded-lg border border-emerald-400 bg-emerald-50/30 px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            >
                              <option value="">-- Seleccionar plato adicional --</option>
                              {safeRecipes.map((r) => {
                                const free = getFreeTuppersForRecipe(r.id);
                                return (
                                  <option key={r.id} value={r.id}>
                                    {r.titulo}
                                    {free > 0 ? ` (${free} en nevera)` : ''}
                                  </option>
                                );
                              })}
                            </select>
                            <button
                              type="button"
                              onClick={() => setAddingToSlot(null)}
                              className="px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs text-stone-500 hover:text-stone-800 cursor-pointer"
                            >
                              Cancelar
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

      {/* Columna derecha: Lista de la compra automática */}
      <div className="lg:col-span-5">
        <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-4 sticky top-20">
          <div className="flex items-center justify-between border-b border-stone-100 pb-3">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-emerald-600" />
              <h2 className="font-bold text-lg text-stone-800">Lista de la compra</h2>
            </div>

            {hasAnyChecked && (
              <button
                type="button"
                onClick={handleClearChecked}
                className="flex items-center gap-1 px-2 py-1 rounded-lg border border-stone-200 text-xs text-stone-500 hover:text-stone-800 cursor-pointer"
                title="Desmarcar todos los tachados"
              >
                <Trash2 className="w-3.5 h-3.5" /> Limpiar tachados
              </button>
            )}
          </div>

          {!hasItemsToBuy && coveredByPantry.length === 0 ? (
            <p className="text-sm text-stone-400 py-8 text-center">
              Asigna recetas en modo <strong>Cocinar</strong> o marca básicos como agotados en{' '}
              <strong>Despensa</strong>.
            </p>
          ) : (
            <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
              {!hasItemsToBuy && (
                <p className="text-xs text-emerald-700 bg-emerald-50 rounded-lg p-3 text-center font-medium">
                  ¡Todo cubierto por tu despensa! No necesitas comprar nada.
                </p>
              )}

              {Object.entries(shoppingByCategory).map(([category, items]) => (
                <div key={category} className="space-y-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-400">
                    {category}
                  </h3>
                  <ul className="space-y-1">
                    {items.map((item) => {
                      const isChecked = !!checkedItems[item.key];
                      return (
                        <li
                          key={item.key}
                          onClick={() => handleToggleCheck(item)}
                          className={`flex items-center justify-between gap-2 p-2 rounded-lg border text-sm cursor-pointer transition-colors ${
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
                            <span className="capitalize truncate">{item.nombre}</span>
                            {item.pantryStatus === PANTRY_STATES.AGOTADO && (
                              <span className="flex-shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-700">
                                Agotado
                              </span>
                            )}
                            {item.pantryStatus === PANTRY_STATES.POCO && (
                              <span className="flex-shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                Queda poco
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <span className="font-semibold text-xs text-stone-500">
                              {item.unidad === 'reponer'
                                ? 'Reponer'
                                : item.unidad === 'al gusto'
                                ? 'al gusto'
                                : `${formatQty(item.cantidad)} ${item.unidad}`}
                            </span>

                            {item.fromRecipe && !item.inPantry && !isChecked && (
                              <button
                                type="button"
                                onClick={(e) => handleMoveToPantry(e, item)}
                                className="p-1 rounded text-stone-400 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                                title='Guardar como básico en Despensa ("Tengo")'
                              >
                                <PackagePlus className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}

              {coveredByPantry.length > 0 && (
                <div className="pt-3 border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => setShowCoveredPantry(!showCoveredPantry)}
                    className="w-full flex items-center justify-between text-xs font-semibold text-emerald-700 hover:text-emerald-800 py-1 cursor-pointer"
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
                    <ul className="mt-2 space-y-1 text-xs text-stone-500 bg-stone-50 rounded-lg p-2.5">
                      {coveredByPantry.map((item) => (
                        <li key={item.key} className="flex justify-between capitalize py-0.5">
                          <span>{item.nombre}</span>
                          <span>
                            {item.unidad === 'al gusto'
                              ? 'al gusto'
                              : `${formatQty(item.cantidad)} ${item.unidad}`}
                          </span>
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