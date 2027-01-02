// Estado de una pieza derivado de los datos que ya existen en el ERP y Supabase.
// No requiere columnas nuevas: se apoya en el vínculo web y en la fila web.

export const normalizarCodigo = (value) => String(value ?? '').trim().toUpperCase();

// Vínculo de una pieza de producción que aún no se publica en la web.
export const esLinkEnFlujo = (link) => Boolean(link)
    && link.origen === 'produccion'
    && link.estado_publicacion === 'borrador';

// Fila web (getWebProductos) creada desde producción y pendiente de publicar.
// El "borrador" es interno: en la interfaz se muestra como "Pendiente de publicar".
export const esPiezaEnFlujo = (producto) => Boolean(producto)
    && producto.origen === 'produccion'
    && producto.estado_publicacion === 'borrador';

// Pieza web a la que le falta algo para quedar completa (misma regla histórica).
export const esPendienteCompletar = (producto) => {
    if (!producto) return false;
    return producto.is_ready_to_ship === true
        ? (producto.activo === false || !producto.imagen_principal_url)
        : (producto.activo === false && !producto.imagen_principal_url);
};

// Etiqueta visual del estado web de una pieza de inventario.
export const getEstadoPiezaWeb = (producto, link) => {
    if (!link) {
        return {
            key: 'sin_web',
            label: 'Solo ERP',
            enWeb: false,
            pendiente: false,
            cls: 'bg-gray-100 text-gray-500 border-gray-200',
        };
    }
    if (link.estado_publicacion === 'publicado') {
        return {
            key: 'publicado',
            label: 'Publicado web',
            enWeb: true,
            pendiente: false,
            cls: 'bg-sky-50 text-sky-700 border-sky-100',
        };
    }
    if (link.estado_publicacion === 'agotado') {
        return {
            key: 'agotado',
            label: 'Agotado web',
            enWeb: true,
            pendiente: false,
            cls: 'bg-amber-50 text-amber-700 border-amber-100',
        };
    }
    return {
        key: 'pendiente',
        label: 'Pendiente de publicar',
        enWeb: true,
        pendiente: true,
        cls: 'bg-amber-50 text-amber-700 border-amber-200',
    };
};
