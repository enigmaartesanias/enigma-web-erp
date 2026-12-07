// Canales de venta por pieza (inventario ERP).
// solo_whatsapp = no se publica en la web
// web           = solo web
// ambos         = web + WhatsApp
export const CANALES = [
  { value: 'solo_whatsapp', label: 'Solo WhatsApp' },
  { value: 'web', label: 'Solo Web' },
  { value: 'ambos', label: 'Web + WhatsApp' },
];

export const CANAL_DEFAULT = 'solo_whatsapp';

export const esCanalWeb = (canal) => canal === 'web' || canal === 'ambos';

export const etiquetaCanal = (canal) =>
  CANALES.find((c) => c.value === canal)?.label || 'Solo WhatsApp';
