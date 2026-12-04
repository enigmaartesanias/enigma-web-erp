import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import ImageLightbox from '../components/ImageLightbox';
import { getSupabaseCoverUrl, getSupabaseResizedUrl } from '../utils/imageUrl';
import {
    BITACORA_CATEGORIAS,
    CATEGORIA_LABELS,
    bitacoraDB,
} from '../utils/bitacoraClient';

const PAGE_SIZE = 20;

const BitacoraTaller = () => {
    const [items, setItems] = useState([]);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState(null);
    const [categoria, setCategoria] = useState('TODOS');
    const [disponibles, setDisponibles] = useState([]);
    const [modalImageUrl, setModalImageUrl] = useState('');

    // Título y noindex (la bitácora es de referencia, no para buscadores)
    useEffect(() => {
        document.title = 'Bitácora de Taller - Enigma Artesanías';

        const meta = document.querySelector('meta[name="robots"]');
        const previousContent = meta ? meta.getAttribute('content') : null;

        if (meta) {
            meta.setAttribute('content', 'noindex, follow');
        } else {
            const created = document.createElement('meta');
            created.name = 'robots';
            created.content = 'noindex, follow';
            document.head.appendChild(created);
        }

        return () => {
            if (meta) {
                meta.setAttribute('content', previousContent || '');
            } else {
                const created = document.querySelector('meta[name="robots"][content="noindex, follow"]');
                if (created) created.remove();
            }
        };
    }, []);

    // Categorías que realmente tienen fotos
    useEffect(() => {
        let cancelled = false;

        bitacoraDB.getCategoriasDisponibles()
            .then((categorias) => {
                if (!cancelled) setDisponibles(categorias);
            })
            .catch((err) => console.error('Error al cargar categorías de bitácora:', err));

        return () => { cancelled = true; };
    }, []);

    // Primera página (y al cambiar de filtro)
    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            setLoading(true);
            setError(null);

            try {
                const { data, count } = await bitacoraDB.getPage({
                    categoria,
                    offset: 0,
                    limit: PAGE_SIZE,
                });

                if (cancelled) return;
                setItems(data);
                setTotal(count);
            } catch (err) {
                console.error('Error al cargar la bitácora:', err);
                if (!cancelled) {
                    setError('No se pudo cargar la bitácora.');
                    setItems([]);
                    setTotal(0);
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        load();
        return () => { cancelled = true; };
    }, [categoria]);

    const chips = useMemo(
        () => ['TODOS', ...BITACORA_CATEGORIAS.filter((key) => disponibles.includes(key))],
        [disponibles]
    );

    const hasMore = items.length < total;

    const handleLoadMore = async () => {
        if (loadingMore || !hasMore) return;

        setLoadingMore(true);
        try {
            const { data, count } = await bitacoraDB.getPage({
                categoria,
                offset: items.length,
                limit: PAGE_SIZE,
            });

            setItems((prev) => [...prev, ...data]);
            setTotal(count);
        } catch (err) {
            console.error('Error al cargar más fotos:', err);
            setError('No se pudieron cargar más fotos.');
        } finally {
            setLoadingMore(false);
        }
    };

    const openImage = (item) => {
        if (!item?.imagen_url) return;
        setModalImageUrl(getSupabaseResizedUrl(item.imagen_url, 1400));
    };

    if (loading) {
        return (
            <div
                className="container mx-auto px-4 py-24 text-center flex flex-col justify-center items-center"
                style={{ minHeight: '50vh' }}
            >
                <div className="w-10 h-10 border-2 border-stone-300 border-t-stone-800 rounded-full animate-spin mb-4" />
                <p className="text-sm tracking-widest text-stone-500 uppercase">Cargando bitácora...</p>
            </div>
        );
    }

    if (error && items.length === 0) {
        return (
            <div className="container mx-auto px-4 py-24 text-center">
                <h1 className="text-2xl font-light text-stone-900 mb-3">No se pudo abrir la bitácora</h1>
                <p className="text-sm text-stone-600 mb-6">{error}</p>
                <Link to="/" className="text-xs uppercase tracking-widest underline hover:text-stone-900">
                    Volver al inicio
                </Link>
            </div>
        );
    }

    return (
        <div className="container mx-auto px-4 py-8 pt-24 max-w-3xl">
            {/* ── Top Bar ── */}
            <div className="flex justify-between items-end mb-6 md:mb-8 border-b border-gray-100 pb-3">
                <div className="text-xs md:text-sm text-gray-500 font-sans tracking-wide">
                    <Link to="/" className="hover:text-black transition-colors uppercase">INICIO</Link>
                    <span className="mx-2">/</span>
                    <span className="uppercase text-gray-900 font-medium">BITÁCORA</span>
                </div>

                <span className="text-xs md:text-sm text-gray-500 font-sans uppercase tracking-wider">
                    {total} {total === 1 ? 'Pieza' : 'Piezas'}
                </span>
            </div>

            {/* ── Encabezado ── */}
            <div className="text-center mb-8">
                <h1 className="text-3xl sm:text-4xl md:text-5xl font-normal text-gray-900 tracking-tight font-sans mb-3">
                    Bitácora de Taller
                </h1>
                <p className="text-sm sm:text-base text-stone-600 font-light max-w-md mx-auto leading-relaxed">
                    Registro visual de encargos, pruebas y piezas en proceso. Toca una foto para ampliarla.
                </p>
            </div>

            {/* ── Filtros ── */}
            {chips.length > 2 && (
                <div className="w-full flex justify-center mb-10">
                    <div className="flex flex-wrap justify-center gap-x-6 gap-y-3 px-2 border-b border-gray-200 pb-3">
                        {chips.map((key) => {
                            const isActive = categoria === key;

                            return (
                                <button
                                    key={key}
                                    type="button"
                                    onClick={() => setCategoria(key)}
                                    className={`
                                        text-xs sm:text-sm font-bold transition-all duration-300 pb-1
                                        uppercase tracking-widest cursor-pointer
                                        ${isActive
                                            ? 'text-black border-b-2 border-black'
                                            : 'text-gray-400 hover:text-gray-800 border-b-2 border-transparent'}
                                    `}
                                >
                                    {key === 'TODOS' ? 'Todo' : CATEGORIA_LABELS[key]}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* ── Grid de 2 columnas ── */}
            {items.length > 0 ? (
                <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:gap-x-6 md:gap-y-10">
                    {items.map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            onClick={() => openImage(item)}
                            className="group block w-full text-left focus:outline-none"
                            aria-label={item.detalle || 'Ampliar imagen de la bitácora'}
                        >
                            <div
                                className="w-full overflow-hidden relative"
                                style={{ aspectRatio: '4 / 5', backgroundColor: '#f7f6f4' }}
                            >
                                <img
                                    src={getSupabaseCoverUrl(item.imagen_url, 500, 625)}
                                    alt={item.detalle || 'Pieza de la bitácora de taller'}
                                    loading="lazy"
                                    className="group-hover:scale-105 transition-transform duration-700 ease-out"
                                    style={{
                                        position: 'absolute',
                                        inset: 0,
                                        width: '100%',
                                        height: '100%',
                                        objectFit: 'cover',
                                        display: 'block',
                                    }}
                                    onError={(event) => {
                                        const img = event.currentTarget;
                                        if (img.dataset.fallback) return;
                                        img.dataset.fallback = '1';
                                        img.src = item.imagen_url;
                                    }}
                                />
                            </div>

                            {item.detalle && (
                                <p
                                    className="pt-3 text-stone-600"
                                    style={{
                                        fontFamily: "'Inter', sans-serif",
                                        fontSize: '12px',
                                        fontWeight: 300,
                                        letterSpacing: '0.03em',
                                        lineHeight: 1.5,
                                        margin: 0,
                                    }}
                                >
                                    {item.detalle}
                                </p>
                            )}
                        </button>
                    ))}
                </div>
            ) : (
                <div className="text-center py-16 bg-gray-50 border border-dashed border-gray-200 rounded-sm">
                    <p className="text-gray-500 text-sm tracking-wide">
                        {categoria === 'TODOS'
                            ? 'Todavía no hay fotos en la bitácora.'
                            : 'Todavía no hay fotos en esta categoría.'}
                    </p>
                    {categoria !== 'TODOS' && (
                        <button
                            type="button"
                            onClick={() => setCategoria('TODOS')}
                            className="text-xs uppercase tracking-widest underline text-stone-800 mt-3 inline-block font-medium cursor-pointer"
                        >
                            Ver toda la bitácora
                        </button>
                    )}
                </div>
            )}

            {/* ── Ver más / contador ── */}
            {items.length > 0 && (
                <div className="mt-10 flex flex-col items-center gap-3">
                    {hasMore ? (
                        <button
                            type="button"
                            onClick={handleLoadMore}
                            disabled={loadingMore}
                            className="text-xs uppercase tracking-widest underline text-stone-800 hover:text-black transition-colors disabled:opacity-50"
                        >
                            {loadingMore ? 'Cargando...' : 'Ver más'}
                        </button>
                    ) : (
                        <span className="text-xs uppercase tracking-widest text-stone-400">
                            Fin de la bitácora
                        </span>
                    )}

                    <span className="text-xs text-stone-400 tracking-wider">
                        Mostrando {items.length} de {total}
                    </span>
                </div>
            )}

            <ImageLightbox
                isOpen={Boolean(modalImageUrl)}
                onClose={() => setModalImageUrl('')}
                imageUrl={modalImageUrl}
            />
        </div>
    );
};

export default BitacoraTaller;
