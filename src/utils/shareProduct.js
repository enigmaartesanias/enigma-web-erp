// Compartir una pieza desde el ERP: imagen de referencia + título + enlace.
// Todo se resuelve en el navegador (Web Share API + canvas). Sin servidor,
// sin Cloud Functions y sin generar archivos en el build.

import { getSupabaseResizedUrl } from './imageUrl';

export const SITE_URL = 'https://artesaniasenigma.com';

const MAX_SIZE = 1200;         // lado mayor al solicitar la imagen fuente
const CANVAS_SIZE = 1200;      // lienzo cuadrado fijo para todas las piezas
const JPEG_QUALITY = 0.85;     // calidad nítida para WhatsApp
const RETRY_QUALITY = 0.7;     // si el archivo supera el peso objetivo
const FALLBACK_QUALITY = 0.55; // último ajuste para no enviar archivos muy pesados
const MAX_BYTES = 300 * 1024;  // objetivo máximo del archivo

// Caché por URL: si cambias la foto, la URL cambia y no se reutiliza la anterior.
const fileCache = new Map();

const slugify = (value) =>
    String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60);

export const buildShareUrl = (id) => `${SITE_URL}/producto/${id}`;

const formatSoles = (value) => {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount <= 0) return '';
    return amount.toLocaleString('es-PE', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    });
};

// Solo se comparte el precio publicado en soles. La oferta y el precio
// internacional base no forman parte del mensaje.
const getPublishedPrice = (producto) => {
    const amount = [producto?.precio, producto?.precio_local]
        .map((value) => Number(value))
        .find((value) => Number.isFinite(value) && value > 0);

    return amount ? `S/ ${formatSoles(amount)}` : 'A consultar';
};

export const buildShareText = (producto) => {
    const title = String(producto?.titulo || '').trim();
    const price = getPublishedPrice(producto);
    const url = buildShareUrl(producto?.id);
    return [title, price, url].filter(Boolean).join('\n');
};

const loadImage = (src) =>
    new Promise((resolve, reject) => {
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.decoding = 'async';
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`No se pudo cargar la imagen: ${src}`));
        image.src = src;
    });

const canvasToBlob = (canvas, quality) =>
    new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality));

const renderShareFile = async (sourceUrl, producto) => {
    const image = await loadImage(sourceUrl);
    const naturalWidth = image.naturalWidth || image.width;
    const naturalHeight = image.naturalHeight || image.height;

    if (!naturalWidth || !naturalHeight) {
        throw new Error('La imagen no tiene dimensiones válidas');
    }

    const scale = Math.min(CANVAS_SIZE / naturalWidth, CANVAS_SIZE / naturalHeight);
    const drawW = Math.max(1, Math.round(naturalWidth * scale));
    const drawH = Math.max(1, Math.round(naturalHeight * scale));
    const offsetX = Math.round((CANVAS_SIZE - drawW) / 2);
    const offsetY = Math.round((CANVAS_SIZE - drawH) / 2);

    const canvas = document.createElement('canvas');
    canvas.width = CANVAS_SIZE;
    canvas.height = CANVAS_SIZE;

    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas no disponible');

    // Fondo blanco completo + imagen centrada sin recortar ni marco
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    context.drawImage(image, offsetX, offsetY, drawW, drawH);

    let blob = await canvasToBlob(canvas, JPEG_QUALITY);
    if (blob && blob.size > MAX_BYTES) {
        blob = await canvasToBlob(canvas, RETRY_QUALITY);
    }
    if (blob && blob.size > MAX_BYTES) {
        blob = await canvasToBlob(canvas, FALLBACK_QUALITY);
    }
    if (!blob) throw new Error('No se pudo generar la imagen');

    const fileName = `enigma-${slugify(producto?.titulo) || producto?.id || 'pieza'}.jpg`;
    return new File([blob], fileName, { type: 'image/jpeg', lastModified: Date.now() });
};

/**
 * Genera (y cachea) el archivo de imagen que se compartirá.
 * Devuelve null si la pieza no tiene imagen o si el navegador no puede procesarla.
 */
export const buildShareFile = (producto) => {
    const originalUrl = producto?.imagen_principal_url;
    if (!originalUrl) return Promise.resolve(null);

    const cacheKey = `${producto?.id || ''}|${originalUrl}`;
    if (fileCache.has(cacheKey)) return fileCache.get(cacheKey);

    const promise = (async () => {
        // Primero se intenta la versión ya reducida por Supabase (más rápida).
        try {
            return await renderShareFile(getSupabaseResizedUrl(originalUrl, MAX_SIZE), producto);
        } catch {
            // Respaldo: la imagen original, por si la transformación no está disponible.
            try {
                return await renderShareFile(originalUrl, producto);
            } catch {
                return null;
            }
        }
    })();

    fileCache.set(cacheKey, promise);
    promise.then((file) => {
        if (!file) fileCache.delete(cacheKey);
    });

    return promise;
};

/** Precarga la imagen para que el toque en "Enviar" sea inmediato. */
export const prefetchShareFile = (producto) => {
    buildShareFile(producto).catch(() => { });
};

const copyToClipboard = async (text) => {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        try {
            const area = document.createElement('textarea');
            area.value = text;
            area.style.position = 'fixed';
            area.style.opacity = '0';
            document.body.appendChild(area);
            area.select();
            document.execCommand('copy');
            document.body.removeChild(area);
            return true;
        } catch {
            return false;
        }
    }
};

/**
 * Comparte la pieza. Orden de intentos:
 *   1. Imagen + texto (móvil con soporte de archivos).
 *   2. Solo texto + enlace.
 *   3. Copiar al portapapeles (escritorio sin Web Share API).
 */
export const shareProduct = async (producto, { withImage = true } = {}) => {
    if (!producto) return { status: 'error' };

    const text = buildShareText(producto);
    const url = buildShareUrl(producto.id);

    if (withImage) {
        const file = await buildShareFile(producto);
        if (file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
            try {
                await navigator.share({ files: [file], text });
                return { status: 'shared', method: 'image' };
            } catch (error) {
                if (error?.name === 'AbortError') return { status: 'aborted' };
            }
        }
    }

    if (typeof navigator.share === 'function') {
        try {
            await navigator.share({ title: producto.titulo, text, url });
            return { status: 'shared', method: 'link' };
        } catch (error) {
            if (error?.name === 'AbortError') return { status: 'aborted' };
        }
    }

    const copied = await copyToClipboard(text);
    return { status: copied ? 'copied' : 'error' };
};
