import { useState, useRef, useEffect, useCallback } from 'react';
import {
  Plus, Search, Download, Upload, Clock, Users, ChefHat,
  Cloud, CloudOff, RefreshCw, Sparkles, CalendarDays, BookOpen, Package, Snowflake, History, RotateCcw
} from 'lucide-react';
import { storageService } from './services/storageService';
import { pantryService, PANTRY_STATES } from './services/pantryService';
import { historyService, getSaturdayCycleStart, toLocalDateString } from './services/historyService';
import RecipeForm from './components/RecipeForm';
import RecipeDetail from './components/RecipeDetail';
import SyncModal from './components/SyncModal';
import RecommendationsView from './components/RecommendationsView';
import WeekendPlanner from './components/WeekendPlanner';
import PantryView from './components/PantryView';
import HistoryView from './components/HistoryView';

const PLAN_KEY = 'recetario_weekend_v1';
const PLAN_FILE = 'plan_semanal.json';

function toPlainObject(val) {
  return val && typeof val === 'object' && !Array.isArray(val) ? val : {};
}

function parsePlanState(raw) {
  const currentCycle = getSaturdayCycleStart();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { weekStart: currentCycle, slots: {} };
  }
  if ('weekStart' in raw && 'slots' in raw) {
    const validWeek =
      typeof raw.weekStart === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.weekStart)
        ? raw.weekStart
        : currentCycle;
    return { weekStart: validWeek, slots: toPlainObject(raw.slots) };
  }
  return { weekStart: currentCycle, slots: toPlainObject(raw) };
}

export default function App() {
  const [recipes, setRecipes] = useState(() => storageService.getAll());
  const [pantryItems, setPantryItems] = useState(() => pantryService.getAll());
  const [history, setHistory] = useState(() => historyService.getAll());
  const [planState, setPlanState] = useState(() => {
    try {
      const saved = localStorage.getItem(PLAN_KEY);
      const parsed = parsePlanState(saved ? JSON.parse(saved) : null);
      const currentCycle = getSaturdayCycleStart();
      if (parsed.weekStart !== currentCycle) {
        const reset = { weekStart: currentCycle, slots: {} };
        localStorage.setItem(PLAN_KEY, JSON.stringify(reset));
        return reset;
      }
      return parsed;
    } catch {
      return { weekStart: getSaturdayCycleStart(), slots: {} };
    }
  });

  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('recipes');
  const [view, setView] = useState('list');
  const [selectedRecipe, setSelectedRecipe] = useState(null);
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [syncStatus, setSyncStatus] = useState(() =>
    storageService.getGitHubConfig() ? 'syncing' : 'disconnected'
  );
  const fileInputRef = useRef(null);
  const lastSyncRef = useRef(0);

  const pullAllFromCloud = useCallback(async () => {
    if (!storageService.getGitHubConfig()) return;
    setSyncStatus('syncing');
    try {
      const [remoteRecipes, remotePantry, remotePlan, remoteHistory] = await Promise.all([
        storageService.syncFromGitHub(),
        pantryService.syncFromGitHub(),
        storageService.fetchJsonFromGitHub(PLAN_FILE),
        historyService.syncFromGitHub()
      ]);

      setRecipes(remoteRecipes);
      setPantryItems(remotePantry);
      setHistory(remoteHistory);

      const currentCycle = getSaturdayCycleStart();
      const parsedPlan = parsePlanState(remotePlan);

      if (parsedPlan.weekStart !== currentCycle) {
        const freshPlan = { weekStart: currentCycle, slots: {} };
        localStorage.setItem(PLAN_KEY, JSON.stringify(freshPlan));
        setPlanState(freshPlan);
        await storageService.pushJsonToGitHub(
          PLAN_FILE,
          freshPlan,
          `Reinicio semanal sábado (${currentCycle})`
        );
      } else {
        localStorage.setItem(PLAN_KEY, JSON.stringify(parsedPlan));
        setPlanState(parsedPlan);
      }

      lastSyncRef.current = Date.now();
      setSyncStatus('synced');
    } catch {
      setSyncStatus('error');
    }
  }, []);

  useEffect(() => {
    pullAllFromCloud();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastSyncRef.current > 8000) {
        pullAllFromCloud();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [pullAllFromCloud]);

  const syncToCloud = async (updatedList, options = {}) => {
    if (!storageService.getGitHubConfig()) return;
    setSyncStatus('syncing');
    try {
      await storageService.pushToGitHub(updatedList, null, options);
      lastSyncRef.current = Date.now();
      setSyncStatus('synced');
    } catch {
      setSyncStatus('error');
    }
  };

  const syncHistoryToCloud = async (updatedHistory) => {
    if (!storageService.getGitHubConfig()) return;
    setSyncStatus('syncing');
    try {
      await historyService.pushToGitHub(updatedHistory);
      lastSyncRef.current = Date.now();
      setSyncStatus('synced');
    } catch {
      setSyncStatus('error');
    }
  };

  const handleUpdatePantry = async (updatedPantry) => {
    setPantryItems(updatedPantry);
    if (!storageService.getGitHubConfig()) return;
    setSyncStatus('syncing');
    try {
      await pantryService.pushToGitHub(updatedPantry);
      lastSyncRef.current = Date.now();
      setSyncStatus('synced');
    } catch {
      setSyncStatus('error');
    }
  };

  const handleUpdateSlots = async (updatedSlots) => {
    const nextPlanState = {
      weekStart: getSaturdayCycleStart(),
      slots: toPlainObject(updatedSlots)
    };
    setPlanState(nextPlanState);
    localStorage.setItem(PLAN_KEY, JSON.stringify(nextPlanState));
    if (!storageService.getGitHubConfig()) return;
    setSyncStatus('syncing');
    try {
      await storageService.pushJsonToGitHub(
        PLAN_FILE,
        nextPlanState,
        `Actualizar plan semanal (${new Date().toLocaleString('es-ES')})`
      );
      lastSyncRef.current = Date.now();
      setSyncStatus('synced');
    } catch {
      setSyncStatus('error');
    }
  };

  const handleUpdateStock = async (id, delta, cookedDate = null, removeCookedDate = null) => {
    const updated = storageService.updateRecipeStock(id, delta, cookedDate, removeCookedDate);
    setRecipes(updated);
    if (selectedRecipe && selectedRecipe.id === id) {
      const refreshed = updated.find((r) => r.id === id);
      if (refreshed) setSelectedRecipe(refreshed);
    }
    await syncToCloud(updated);
  };

  const handleCompletePlannerDish = ({ entry, recipe, dateStr, momento }) => {
    const historyId = crypto.randomUUID();
    const isCook = entry.mode === 'cook';
    const stockDelta = isCook
      ? Math.max(0, entry.racionesCocinar - entry.racionesComer)
      : -Math.abs(entry.racionesComer);

    const updatedHistory = historyService.addEntry({
      id: historyId,
      fecha: dateStr,
      momento,
      recipeId: recipe.id,
      titulo: recipe.titulo,
      mode: entry.mode,
      racionesCocinadas: isCook ? entry.racionesCocinar : 0,
      racionesComidas: entry.racionesComer,
      stockDelta
    });
    setHistory(updatedHistory);
    syncHistoryToCloud(updatedHistory);

    handleUpdateStock(recipe.id, stockDelta, isCook ? dateStr : null);
    return { historyId, stockDelta };
  };

  const handleUndoPlannerDish = (entry) => {
    if (entry.historyId) {
      const updatedHistory = historyService.removeEntry(entry.historyId);
      setHistory(updatedHistory);
      syncHistoryToCloud(updatedHistory);
    }
    handleUpdateStock(
      entry.recipeId,
      -entry.appliedDelta,
      null,
      entry.mode === 'cook' ? entry.appliedDate : null
    );
  };

  const handleLogRetroactiveMeal = ({ fecha, momento, recipe, mode, racionesCocinadas, racionesComidas }) => {
    const isCook = mode === 'cook';
    const stockDelta = isCook
      ? Math.max(0, racionesCocinadas - racionesComidas)
      : -Math.abs(racionesComidas);

    const updatedHistory = historyService.addEntry({
      fecha,
      momento,
      recipeId: recipe.id,
      titulo: recipe.titulo,
      mode,
      racionesCocinadas,
      racionesComidas,
      stockDelta
    });
    setHistory(updatedHistory);
    syncHistoryToCloud(updatedHistory);

    handleUpdateStock(recipe.id, stockDelta, isCook ? fecha : null);
  };

  const handleDeleteHistoryEntry = (item) => {
    const updatedHistory = historyService.removeEntry(item.id);
    setHistory(updatedHistory);
    syncHistoryToCloud(updatedHistory);

    handleUpdateStock(
      item.recipeId,
      -item.stockDelta,
      null,
      item.mode === 'cook' ? item.fecha : null
    );
  };

  const handleSaveRecipe = async (recipe) => {
    const updated = storageService.saveRecipe(recipe);
    setRecipes(updated);
    setSelectedRecipe(recipe);
    setView('detail');
    await syncToCloud(updated);
  };

  const handleDeleteRecipe = async (id) => {
    const updated = storageService.deleteRecipe(id);
    setRecipes(updated);
    setSelectedRecipe(null);
    setView('list');
    await syncToCloud(updated, { allowEmpty: updated.length === 0 });
  };

  const handleMarkCooked = async (id) => {
    const hoy = toLocalDateString();
    const recipe = recipes.find((r) => r.id === id);
    if (recipe) {
      const updatedHistory = historyService.addEntry({
        fecha: hoy,
        momento: 'comida',
        recipeId: recipe.id,
        titulo: recipe.titulo,
        mode: 'cook',
        racionesCocinadas: recipe.raciones_base || 2,
        racionesComidas: recipe.raciones_base || 2,
        stockDelta: 0
      });
      setHistory(updatedHistory);
      syncHistoryToCloud(updatedHistory);
    }
    await handleUpdateStock(id, 0, hoy);
  };

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const imported = await storageService.importJSON(file);
      setRecipes(imported);
      await syncToCloud(imported);
      alert(`Se han importado ${imported.length} recetas correctamente.`);
    } catch (err) {
      alert('Error al importar el archivo: ' + err.message);
    }
    e.target.value = '';
  };

  const handleRestoreAutoBackup = async () => {
    const backup = storageService.getAutoBackup();
    if (!backup?.recipes?.length) return;
    storageService.saveAll(backup.recipes);
    setRecipes(backup.recipes);
    await syncToCloud(backup.recipes);
  };

  const openRecipeDetail = (recipe) => {
    setSelectedRecipe(recipe);
    setView('detail');
  };

  const switchTab = (tab) => {
    setActiveTab(tab);
    setView('list');
    setSelectedRecipe(null);
  };

  const lowPantryCount = pantryItems.filter(
    (i) => i.estado === PANTRY_STATES.POCO || i.estado === PANTRY_STATES.AGOTADO
  ).length;

  const autoBackup = recipes.length === 0 ? storageService.getAutoBackup() : null;

  const filteredRecipes = recipes.filter((r) => {
    const q = search.toLowerCase();
    const matchTitle = r.titulo.toLowerCase().includes(q);
    const matchTag = r.etiquetas?.some((t) => t.toLowerCase().includes(q));
    const matchIng = r.ingredientes?.some((i) => i.nombre?.toLowerCase().includes(q));
    return matchTitle || matchTag || matchIng;
  });

  return (
    <div className="min-h-screen bg-stone-100 text-stone-900 pb-12">
      <header className="bg-white border-b border-stone-200 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div
            onClick={() => switchTab('recipes')}
            className="flex items-center gap-2 cursor-pointer"
          >
            <ChefHat className="w-7 h-7 text-emerald-600" />
            <span className="font-bold text-xl tracking-tight">Mi Recetario</span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center">
              <button
                onClick={() => setShowSyncModal(true)}
                className={`flex items-center gap-1.5 px-3 py-2 border text-sm cursor-pointer ${
                  syncStatus !== 'disconnected' ? 'rounded-l-lg' : 'rounded-lg'
                } ${
                  syncStatus === 'synced'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : syncStatus === 'error'
                    ? 'border-red-200 bg-red-50 text-red-700'
                    : 'border-stone-200 text-stone-700 hover:bg-stone-50'
                }`}
                title="Configurar sincronización en la nube"
              >
                {syncStatus === 'syncing' && <RefreshCw className="w-4 h-4 animate-spin" />}
                {syncStatus === 'synced' && <Cloud className="w-4 h-4" />}
                {(syncStatus === 'disconnected' || syncStatus === 'error') && <CloudOff className="w-4 h-4" />}
                <span className="hidden sm:inline">
                  {syncStatus === 'syncing' && 'Sincronizando...'}
                  {syncStatus === 'synced' && 'Sincronizado'}
                  {syncStatus === 'error' && 'Reintentar'}
                  {syncStatus === 'disconnected' && 'Conectar nube'}
                </span>
              </button>

              {syncStatus !== 'disconnected' && (
                <button
                  onClick={pullAllFromCloud}
                  disabled={syncStatus === 'syncing'}
                  className="px-2.5 py-2 rounded-r-lg border border-l-0 border-stone-200 bg-white text-stone-600 hover:bg-stone-50 disabled:opacity-50 cursor-pointer"
                  title="Forzar sincronización ahora"
                >
                  <RefreshCw className={`w-4 h-4 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                </button>
              )}
            </div>

            <button
              onClick={() => storageService.exportJSON()}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-200 text-sm text-stone-700 hover:bg-stone-50 cursor-pointer"
              title="Descargar copia de seguridad JSON"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">Exportar</span>
            </button>

            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-200 text-sm text-stone-700 hover:bg-stone-50 cursor-pointer"
              title="Restaurar desde archivo JSON"
            >
              <Upload className="w-4 h-4" />
              <span className="hidden sm:inline">Importar</span>
            </button>
            <input ref={fileInputRef} type="file" accept=".json" onChange={handleImport} className="hidden" />

            <button
              onClick={() => { setSelectedRecipe(null); setView('form'); }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Nueva receta
            </button>
          </div>
        </div>

        <nav className="max-w-5xl mx-auto px-4 flex gap-1 border-t border-stone-100 overflow-x-auto">
          <button
            onClick={() => switchTab('recipes')}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'recipes' && view === 'list'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            <BookOpen className="w-4 h-4" /> Recetario ({recipes.length})
          </button>

          <button
            onClick={() => switchTab('recommendations')}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'recommendations' && view === 'list'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            <Sparkles className="w-4 h-4" /> Recomendaciones
          </button>

          <button
            onClick={() => switchTab('weekend')}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'weekend' && view === 'list'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            <CalendarDays className="w-4 h-4" /> Planificador
          </button>

          <button
            onClick={() => switchTab('pantry')}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'pantry' && view === 'list'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            <Package className="w-4 h-4" /> Despensa
            {lowPantryCount > 0 && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                {lowPantryCount}
              </span>
            )}
          </button>

          <button
            onClick={() => switchTab('history')}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'history' && view === 'list'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            <History className="w-4 h-4" /> Historial
          </button>
        </nav>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-6">
        {view === 'form' && (
          <RecipeForm
            initialRecipe={selectedRecipe}
            onSave={handleSaveRecipe}
            onCancel={() => setView(selectedRecipe ? 'detail' : 'list')}
          />
        )}

        {view === 'detail' && selectedRecipe && (
          <RecipeDetail
            recipe={selectedRecipe}
            onBack={() => { setView('list'); setSelectedRecipe(null); }}
            onEdit={(rec) => { setSelectedRecipe(rec); setView('form'); }}
            onDelete={handleDeleteRecipe}
            onMarkCooked={handleMarkCooked}
            onUpdateStock={handleUpdateStock}
          />
        )}

        {view === 'list' && activeTab === 'recommendations' && (
          <RecommendationsView recipes={recipes} onSelectRecipe={openRecipeDetail} />
        )}

        {view === 'list' && activeTab === 'weekend' && (
          <WeekendPlanner
            recipes={recipes}
            pantryItems={pantryItems}
            weekStart={planState.weekStart}
            slots={planState.slots}
            onUpdateSlots={handleUpdateSlots}
            onUpdatePantry={handleUpdatePantry}
            onCompletePlannerDish={handleCompletePlannerDish}
            onUndoPlannerDish={handleUndoPlannerDish}
            onSelectRecipe={openRecipeDetail}
            onOpenHistory={() => switchTab('history')}
          />
        )}

        {view === 'list' && activeTab === 'pantry' && (
          <PantryView items={pantryItems} onUpdatePantry={handleUpdatePantry} />
        )}

        {view === 'list' && activeTab === 'history' && (
          <HistoryView
            recipes={recipes}
            history={history}
            onLogRetroactiveMeal={handleLogRetroactiveMeal}
            onDeleteHistoryEntry={handleDeleteHistoryEntry}
          />
        )}

        {view === 'list' && activeTab === 'recipes' && (
          <div className="space-y-6">
            <div className="relative">
              <Search className="w-5 h-5 text-stone-400 absolute left-3.5 top-3" />
              <input
                type="text"
                placeholder="Buscar por plato, ingrediente o etiqueta..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-white rounded-xl border border-stone-200 pl-11 pr-4 py-2.5 shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {filteredRecipes.length === 0 ? (
              <div className="text-center py-16 bg-white rounded-2xl border border-stone-200 space-y-3">
                <ChefHat className="w-12 h-12 text-stone-300 mx-auto" />
                <p className="text-stone-600 font-medium">Aún no hay recetas que mostrar</p>
                <p className="text-stone-400 text-sm">
                  Pulsa "Nueva receta" para añadir la primera o importa una copia JSON.
                </p>
                {autoBackup?.recipes?.length > 0 && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={handleRestoreAutoBackup}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold hover:bg-amber-100 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restaurar copia local automática ({autoBackup.recipes.length} recetas)
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredRecipes.map((recipe) => (
                  <div
                    key={recipe.id}
                    onClick={() => openRecipeDetail(recipe)}
                    className="bg-white rounded-xl border border-stone-200 p-5 hover:shadow-md transition-shadow cursor-pointer flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold text-lg text-stone-900 line-clamp-2">{recipe.titulo}</h3>
                        {(recipe.raciones_disponibles || 0) > 0 && (
                          <span
                            className="flex-shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-xs font-bold"
                            title="Raciones disponibles en frigorífico o congelador"
                          >
                            <Snowflake className="w-3 h-3" /> {recipe.raciones_disponibles}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-4 mt-2 text-xs text-stone-500">
                        <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {recipe.tiempo_minutos} min</span>
                        <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5" /> {recipe.raciones_base} rac.</span>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-stone-100 flex items-center justify-between text-xs">
                      <div className="flex flex-wrap gap-1">
                        {recipe.etiquetas?.slice(0, 2).map((tag) => (
                          <span key={tag} className="px-2 py-0.5 rounded bg-stone-100 text-stone-600">#{tag}</span>
                        ))}
                      </div>
                      <span className="text-stone-400">
                        {recipe.historial_cocinado?.length
                          ? `Cocinada ${recipe.historial_cocinado.length}x`
                          : 'Sin cocinar'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {showSyncModal && (
        <SyncModal
          onClose={() => setShowSyncModal(false)}
          onSynced={() => {
            pullAllFromCloud();
          }}
        />
      )}
    </div>
  );
}