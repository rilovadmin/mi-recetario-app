export const createEmptyRecipe = () => ({
  id: crypto.randomUUID(),
  schema_version: 2,
  titulo: '',
  fecha_creacion: new Date().toISOString().split('T')[0],
  updated_at: new Date().toISOString(),
  historial_cocinado: [],
  tiempo_minutos: 30,
  temporada: ['todas'],
  raciones_base: 2,
  raciones_disponibles: 0,
  ingredientes: [
    { nombre: '', cantidad: 1, unidad: 'ud', categoria: 'despensa' }
  ],
  pasos: [''],
  etiquetas: [],
  extras: {}
});

export const normalizeRecipe = (recipe) => ({
  ...recipe,
  updated_at: recipe.updated_at || recipe.fecha_creacion || '1970-01-01T00:00:00.000Z',
  raciones_base: Number(recipe.raciones_base) || 2,
  raciones_disponibles: Math.max(0, Number(recipe.raciones_disponibles) || 0),
  historial_cocinado: Array.isArray(recipe.historial_cocinado) ? recipe.historial_cocinado : []
});