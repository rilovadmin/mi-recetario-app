// ARCHIVO: src/components/PantryView.jsx

import { useState } from 'react';
import { Package, Plus, Trash2, Search } from 'lucide-react';
import { pantryService, PANTRY_STATES } from '../services/pantryService';

const CATEGORIAS = [
  'despensa', 'verduras', 'frutas', 'carniceria', 'pescaderia',
  'lacteos', 'legumbres', 'congelados', 'otros'
];

const STATUS_CONFIG = [
  {
    id: PANTRY_STATES.TENGO,
    label: 'Tengo',
    activeClass: 'bg-emerald-600 text-white border-emerald-600'
  },
  {
    id: PANTRY_STATES.POCO,
    label: 'Queda poco',
    activeClass: 'bg-amber-500 text-white border-amber-500'
  },
  {
    id: PANTRY_STATES.AGOTADO,
    label: 'Agotado',
    activeClass: 'bg-red-600 text-white border-red-600'
  }
];

export default function PantryView({ items, onUpdatePantry }) {
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState('despensa');
  const [estadoInicial, setEstadoInicial] = useState(PANTRY_STATES.TENGO);
  const [filterStatus, setFilterStatus] = useState('all');
  const [search, setSearch] = useState('');

  const handleAdd = (e) => {
    e.preventDefault();
    if (!nombre.trim()) return;
    const updated = pantryService.addItem({
      nombre,
      categoria,
      estado: estadoInicial
    });
    onUpdatePantry(updated);
    setNombre('');
  };

  const handleStatusChange = (id, nextStatus) => {
    const updated = pantryService.updateStatus(id, nextStatus);
    onUpdatePantry(updated);
  };

  const handleRemove = (id) => {
    const updated = pantryService.removeItem(id);
    onUpdatePantry(updated);
  };

  const counts = {
    all: items.length,
    tengo: items.filter((i) => i.estado === PANTRY_STATES.TENGO).length,
    poco: items.filter((i) => i.estado === PANTRY_STATES.POCO).length,
    agotado: items.filter((i) => i.estado === PANTRY_STATES.AGOTADO).length
  };

  const filteredItems = items
    .filter((item) => {
      if (filterStatus !== 'all' && item.estado !== filterStatus) return false;
      if (search && !item.nombre.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    })
    .sort((a, b) => {
      const order = { agotado: 0, poco: 1, tengo: 2 };
      if (order[a.estado] !== order[b.estado]) return order[a.estado] - order[b.estado];
      return a.nombre.localeCompare(b.nombre);
    });

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Package className="w-5 h-5 text-emerald-600" />
          <h2 className="font-bold text-lg text-stone-800">Mi Despensa (Imprescindibles en casa)</h2>
        </div>

        <p className="text-xs text-stone-500 leading-relaxed">
          Añade aquí los ingredientes que sueles tener siempre (aceite, sal, ajo, arroz, huevos...). Si están en{' '}
          <strong className="text-emerald-700">Tengo</strong>, no aparecerán en la lista de la compra. Si los marcas como{' '}
          <strong className="text-amber-700">Queda poco</strong> o <strong className="text-red-700">Agotado</strong>, saltarán automáticamente a la compra.
        </p>

        {/* Formulario para añadir */}
        <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1">
          <input
            type="text"
            placeholder="Ej: Aceite de oliva, ajo, arroz..."
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            className="sm:col-span-5 rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />

          <select
            value={categoria}
            onChange={(e) => setCategoria(e.target.value)}
            className="sm:col-span-3 rounded-lg border border-stone-300 px-2.5 py-2 text-sm bg-white capitalize"
          >
            {CATEGORIAS.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>

          <select
            value={estadoInicial}
            onChange={(e) => setEstadoInicial(e.target.value)}
            className="sm:col-span-2 rounded-lg border border-stone-300 px-2.5 py-2 text-sm bg-white"
          >
            <option value={PANTRY_STATES.TENGO}>Tengo</option>
            <option value={PANTRY_STATES.POCO}>Queda poco</option>
            <option value={PANTRY_STATES.AGOTADO}>Agotado</option>
          </select>

          <button
            type="submit"
            className="sm:col-span-2 flex items-center justify-center gap-1 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Añadir
          </button>
        </form>
      </div>

      {/* Filtros y listado */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: `Todos (${counts.all})` },
              { id: PANTRY_STATES.AGOTADO, label: `Agotados (${counts.agotado})` },
              { id: PANTRY_STATES.POCO, label: `Queda poco (${counts.poco})` },
              { id: PANTRY_STATES.TENGO, label: `Tengo (${counts.tengo})` }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterStatus(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border ${
                  filterStatus === tab.id
                    ? 'bg-stone-800 text-white border-stone-800'
                    : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Filtrar despensa..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-stone-200 pl-9 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <p className="text-sm text-stone-400 text-center py-10">
            No hay ingredientes en esta vista de tu despensa.
          </p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {filteredItems.map((item) => (
              <li
                key={item.id}
                className="py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <span className="font-semibold text-sm text-stone-800 capitalize">
                    {item.nombre}
                  </span>
                  <span className="ml-2 text-xs px-2 py-0.5 rounded bg-stone-100 text-stone-500 capitalize">
                    {item.categoria}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex rounded-lg border border-stone-200 overflow-hidden">
                    {STATUS_CONFIG.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => handleStatusChange(item.id, st.id)}
                        className={`px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                          item.estado === st.id
                            ? st.activeClass
                            : 'bg-white text-stone-600 hover:bg-stone-50'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemove(item.id)}
                    className="p-1.5 text-stone-400 hover:text-red-500 cursor-pointer"
                    title="Eliminar de despensa"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}