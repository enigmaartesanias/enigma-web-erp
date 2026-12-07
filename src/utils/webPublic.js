// Visibilidad pública de productos en Supabase.
// No requiere columnas nuevas: el estado se deriva de las columnas
// existentes y, si el ERP ya enriqueció la fila, se usa estado_publicacion.
//
//   borrador  -> activo = false            (oculto)
//   publicado -> activo = true, qty > 0     (catálogo + Stock Actual)
//   agotado   -> activo = true, qty = 0     (solo catálogo/portafolio)

export const estadoPublicacion = (producto) => {
  if (producto?.estado_publicacion) return producto.estado_publicacion;
  if (producto?.activo === false) return 'borrador';
  if ((Number(producto?.stock_quantity) || 0) <= 0) return 'agotado';
  return 'publicado';
};

// Visible en catálogo / portafolio (incluye "agotado").
export const esVisibleEnWeb = (producto) =>
  producto?.activo !== false && estadoPublicacion(producto) !== 'borrador';

// Visible en "Stock Actual" / entrega inmediata.
export const esStockInmediato = (producto) =>
  esVisibleEnWeb(producto) &&
  estadoPublicacion(producto) === 'publicado' &&
  Number(producto?.stock_quantity) > 0;

export const filtrarVisibles = (productos = []) =>
  productos.filter(esVisibleEnWeb);

export const filtrarStockInmediato = (productos = []) =>
  productos.filter(esStockInmediato);
