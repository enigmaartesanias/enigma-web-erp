// Utilidades para servir imágenes optimizadas desde Supabase Storage.
// La transformación de imágenes de Supabase permite pedir una versión ya
// redimensionada, en lugar de descargar la foto original (que puede pesar ~2 MB).

const OBJECT_SEGMENT = '/storage/v1/object/public/';
const RENDER_SEGMENT = '/storage/v1/render/image/public/';

const buildRenderUrl = (url, params) => {
    if (typeof url !== 'string' || !url.includes(OBJECT_SEGMENT)) return url;

    const [base] = url.split('?');
    const query = new URLSearchParams(params).toString();
    return `${base.replace(OBJECT_SEGMENT, RENDER_SEGMENT)}?${query}`;
};

/**
 * Miniatura cuadrada para listados (grid de productos).
 * @param {string} url URL pública original de Supabase.
 * @param {number} size Lado en píxeles.
 */
export const getSupabaseThumbUrl = (url, size = 160) =>
    buildRenderUrl(url, {
        width: size,
        height: size,
        resize: 'cover',
        quality: 70,
    });

/**
 * Versión reducida conservando la proporción original.
 * Se usa como fuente para generar la imagen que se comparte.
 * @param {string} url URL pública original de Supabase.
 * @param {number} width Ancho máximo en píxeles.
 */
export const getSupabaseResizedUrl = (url, width = 600) =>
    buildRenderUrl(url, {
        width,
        resize: 'contain',
        quality: 70,
    });

/**
 * Recorte exacto a una proporción (por ejemplo 4:5 para la bitácora).
 * @param {string} url URL pública original de Supabase.
 * @param {number} width Ancho en píxeles.
 * @param {number} height Alto en píxeles.
 * @param {number} quality Calidad JPEG (20-100).
 */
export const getSupabaseCoverUrl = (url, width = 500, height = 625, quality = 70) =>
    buildRenderUrl(url, {
        width,
        height,
        resize: 'cover',
        quality,
    });
