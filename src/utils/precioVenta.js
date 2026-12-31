// Precio de venta unificado ERP <-> Web.
// En productos_externos: precio = precio regular, precio_adicional = precio oferta.
// En Supabase productos: precio/precio_local = regular, price_offer = oferta.

export const normalizarPrecio = (value) => {
  if (value === '' || value === null || value === undefined) return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

// Devuelve la oferta solo si es válida (mayor a 0 y menor al precio regular).
export const obtenerPrecioOferta = (producto) => {
  const regular = normalizarPrecio(producto?.precio);
  const oferta = normalizarPrecio(producto?.precio_adicional);
  if (oferta <= 0) return 0;
  if (regular > 0 && oferta >= regular) return 0;
  return oferta;
};

// Precio que se cobra/venta: la oferta activa si existe, si no el regular.
export const obtenerPrecioVenta = (producto) =>
  obtenerPrecioOferta(producto) || normalizarPrecio(producto?.precio);

// Valida y normaliza el campo de oferta para guardar en BD.
export const normalizarOfertaParaGuardar = (precioRegular, precioOferta) => {
  if (precioOferta === '' || precioOferta === null || precioOferta === undefined) {
    return null;
  }
  const regular = normalizarPrecio(precioRegular);
  const oferta = Number(precioOferta);
  if (!Number.isFinite(oferta) || oferta <= 0) {
    throw new Error('El precio de oferta debe ser mayor a 0.');
  }
  if (regular > 0 && oferta >= regular) {
    throw new Error('El precio de oferta debe ser menor al precio de venta regular.');
  }
  return oferta;
};
