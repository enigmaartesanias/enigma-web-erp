import { supabase } from '../supabaseClient';

export const BITACORA_BUCKET = 'bitacora-images';

export const BITACORA_CATEGORIAS = ['ANILLO', 'ARETE', 'COLLAR', 'PULSERA', 'OTRO'];

export const CATEGORIA_LABELS = {
    ANILLO: 'Anillos',
    ARETE: 'Aretes',
    COLLAR: 'Collares',
    PULSERA: 'Pulseras',
    OTRO: 'Otros',
};

const TABLE = 'bitacora_taller';

const normalizeCategoria = (categoria) =>
    BITACORA_CATEGORIAS.includes(categoria) ? categoria : 'OTRO';

export const bitacoraDB = {
    /**
     * Página del historial público (solo fotos activas).
     * Devuelve también el total para el contador "Mostrando X de Y".
     */
    async getPage({ categoria = null, offset = 0, limit = 20 } = {}) {
        let query = supabase
            .from(TABLE)
            .select('*', { count: 'exact' })
            .eq('activo', true)
            .order('created_at', { ascending: false })
            .range(offset, offset + limit - 1);

        if (categoria && categoria !== 'TODOS') {
            query = query.eq('categoria', normalizeCategoria(categoria));
        }

        const { data, error, count } = await query;
        if (error) throw error;
        return { data: data || [], count: count ?? 0 };
    },

    /** Categorías que realmente tienen fotos activas. */
    async getCategoriasDisponibles() {
        const { data, error } = await supabase
            .from(TABLE)
            .select('categoria')
            .eq('activo', true);

        if (error) throw error;

        return Array.from(
            new Set((data || []).map((row) => row.categoria).filter(Boolean))
        );
    },

    /** Todas las fotos (incluye ocultas) para el panel. */
    async getAll() {
        const { data, error } = await supabase
            .from(TABLE)
            .select('*')
            .order('created_at', { ascending: false });

        if (error) throw error;
        return data || [];
    },

    async create(item) {
        const { data, error } = await supabase
            .from(TABLE)
            .insert({
                imagen_url: item.imagen_url,
                detalle: item.detalle?.trim() || null,
                categoria: normalizeCategoria(item.categoria),
                activo: item.activo !== undefined ? item.activo : true,
            })
            .select()
            .single();

        if (error) throw error;
        return data;
    },

    async update(id, changes) {
        const payload = {};

        if (changes.detalle !== undefined) payload.detalle = changes.detalle?.trim() || null;
        if (changes.categoria !== undefined) payload.categoria = normalizeCategoria(changes.categoria);
        if (changes.activo !== undefined) payload.activo = changes.activo;

        const { data, error } = await supabase
            .from(TABLE)
            .update(payload)
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;
        return data;
    },

    async remove(id) {
        const { error } = await supabase.from(TABLE).delete().eq('id', id);
        if (error) throw error;
    },
};

/** Extrae la ruta interna del bucket a partir de la URL pública. */
export const storagePathFromBitacoraUrl = (url = '') => {
    const marker = `/object/public/${BITACORA_BUCKET}/`;
    const index = url.indexOf(marker);
    if (index === -1) return null;
    return decodeURIComponent(url.slice(index + marker.length).split('?')[0]);
};
