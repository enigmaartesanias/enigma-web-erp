// Publicación web por pieza (inventario ERP).
// solo_whatsapp = no se publica (queda solo en inventario/tienda)
// web / ambos   = se muestra en la web
// Los valores internos se mantienen para no migrar datos.
export const CANAL_DEFAULT = 'solo_whatsapp';

export const esCanalWeb = (canal) => canal === 'web' || canal === 'ambos';

// Una sola decisión en el ERP: ¿la pieza se muestra en la web?
export const canalDesdeWeb = (mostrar) => (mostrar ? 'web' : 'solo_whatsapp');

export const etiquetaCanal = (canal) =>
  esCanalWeb(canal) ? 'En web' : 'Solo tienda';
