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

// Visible en catálogo / portafolio:
// - piezas solo portafolio (is_ready_to_ship = false)
// - piezas de stock marcadas con "Mostrar en Portafolio" (en_portafolio = true)
export const esPortafolio = (producto) =>
  producto?.activo !== false &&
  (producto?.is_ready_to_ship !== true || producto?.en_portafolio === true);

// Pieza física disponible o agotada: pertenece a la sección de stock.
export const esStock = (producto) =>
  producto?.activo !== false && producto?.is_ready_to_ship === true;

// Visible en "Stock Actual" / entrega inmediata.
export const esStockInmediato = (producto) =>
  esStock(producto) &&
  estadoPublicacion(producto) === 'publicado' &&
  Number(producto?.stock_quantity) > 0;

// Texto de disponibilidad para la web pública:
// - stock (> 0)                    -> "1 unidad", "2 unidades", "3 unidades"...
// - sin stock y en portafolio      -> "A pedido"
// - pieza de portafolio (no stock) -> "A pedido"
// - sin stock y fuera de portafolio -> "Agotado"
export const disponibilidadProducto = (producto) => {
  const cantidad = Number(producto?.stock_quantity) || 0;
  const esPiezaStock = producto?.is_ready_to_ship === true;

  if (esPiezaStock && cantidad > 0) {
    return {
      tipo: 'stock',
      cantidad,
      label: `${cantidad} ${cantidad === 1 ? 'unidad' : 'unidades'}`,
    };
  }

  if (!esPiezaStock || producto?.en_portafolio === true) {
    return { tipo: 'pedido', cantidad: 0, label: 'A pedido' };
  }

  return { tipo: 'agotado', cantidad: 0, label: 'Agotado' };
};

export const filtrarVisibles = (productos = []) =>
  productos.filter(esVisibleEnWeb);

export const filtrarPortafolio = (productos = []) =>
  productos.filter(esPortafolio);

export const filtrarStockInmediato = (productos = []) =>
  productos.filter(esStockInmediato);
