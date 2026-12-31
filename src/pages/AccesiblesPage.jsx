import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../supabaseClient';
import ImageModal from '../components/ImageModal';
import { FaWhatsapp } from 'react-icons/fa';
import { disponibilidadProducto } from '../utils/webPublic';

const cssPage = `
.ap-media{display:block;width:100%;padding:0;border:0;background:#f7f6f4;cursor:zoom-in;}
.ap-media:disabled{cursor:default;}
.ap-wa-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;margin-top:10px;padding:8px 14px;border:1px solid #d6d3d1;background:#ffffff;color:#44403c;font-family:'Inter',sans-serif;font-size:10px;font-weight:500;letter-spacing:.12em;text-transform:uppercase;text-decoration:none;transition:all .2s ease;}
.ap-wa-btn:hover{background:#1c1917;border-color:#1c1917;color:#ffffff;}
.ap-badge-oferta{position:absolute;top:9px;left:9px;z-index:10;background:rgba(18,14,11,.94);color:#e5c378;border:1px solid rgba(212,175,55,.8);font-family:'Inter',sans-serif;font-size:9px;font-weight:600;letter-spacing:.18em;text-transform:uppercase;padding:3px 8px;border-radius:2px;pointer-events:none;}
`;

const CATEGORIAS_ORDEN = ['COLLAR', 'PULSERA', 'ARETE', 'ANILLO'];

const AccesiblesPage = () => {
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [selectedCategory, setSelectedCategory] = useState('TODOS');
    const [modalImageUrl, setModalImageUrl] = useState('');

    useEffect(() => {
        document.title = 'Mi tienda - Enigma';

        // Página no indexable: se inyecta la meta mientras se visita y se
        // restaura al salir para no ocultar el resto del sitio.
        const original = document.querySelector('meta[name="robots"]');
        const previous = original ? original.getAttribute('content') : null;
        let meta = original;
        if (!meta) {
            meta = document.createElement('meta');
            meta.setAttribute('name', 'robots');
            document.head.appendChild(meta);
        }
        meta.setAttribute('content', 'noindex,nofollow');

        return () => {
            if (original) {
                if (previous !== null) original.setAttribute('content', previous);
            } else {
                meta.remove();
            }
        };
    }, []);

    useEffect(() => {
        let activo = true;

        const fetchAccesibles = async (mostrarCarga = true) => {
            try {
                if (mostrarCarga) setLoading(true);
                setError(null);

                const { data, error: queryError } = await supabase
                    .from('productos')
                    .select('*, categorias(nombre)')
                    .eq('activo', true)
                    .eq('is_ready_to_ship', true)
                    .gt('stock_quantity', 0)
                    .order('id', { ascending: false });

                if (queryError) throw queryError;
                if (!activo) return;
                setProducts(data || []);
            } catch (err) {
                console.error('Error al cargar piezas accesibles:', err);
                if (!activo) return;
                setError(err.message || 'No se pudieron cargar las piezas.');
                setProducts([]);
            } finally {
                if (mostrarCarga && activo) setLoading(false);
            }
        };

        fetchAccesibles(true);

        const onVisibility = () => {
            if (document.visibilityState === 'visible') fetchAccesibles(false);
        };
        document.addEventListener('visibilitychange', onVisibility);

        return () => {
            activo = false;
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, []);

    const getWhatsAppUrl = (prod) => {
        const whatsappNumber = import.meta.env.VITE_WHATSAPP_PHONE || '51960282376';
        const precio = prod.price_offer && Number(prod.price_offer) > 0 ? prod.price_offer : prod.precio;
        const precioStr = precio ? Number(precio).toFixed(2) : 'Consultar';
        const mensaje = `Hola Enigma, deseo adquirir la pieza en Stock Inmediato "${prod.titulo}" (S/ ${precioStr}).`;
        return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(mensaje)}`;
    };

    const availableCategories = useMemo(() => {
        const set = new Set();
        products.forEach((p) => {
            const nombre = (p.categorias?.nombre || '').trim().toUpperCase();
            if (nombre) set.add(nombre);
        });
        const presentes = CATEGORIAS_ORDEN.filter((c) => set.has(c));
        const otras = Array.from(set).filter((c) => !CATEGORIAS_ORDEN.includes(c)).sort();
        return ['TODOS', ...presentes, ...otras];
    }, [products]);

    const filteredProducts = useMemo(() => {
        if (selectedCategory === 'TODOS') return products;
        return products.filter(
            (p) => (p.categorias?.nombre || '').trim().toUpperCase() === selectedCategory
        );
    }, [products, selectedCategory]);

    if (loading) {
        return (
            <div className="container mx-auto px-4 py-24 text-center min-h-[50vh] flex flex-col justify-center items-center">
                <div className="w-10 h-10 border-2 border-stone-300 border-t-stone-800 rounded-full animate-spin mb-4" />
                <p className="text-sm tracking-widest text-stone-500 uppercase">Cargando piezas...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="container mx-auto px-4 py-24 text-center">
                <h1 className="text-2xl font-light text-stone-900 mb-3">No se pudieron cargar las piezas</h1>
                <p className="text-sm text-stone-600">{error}</p>
            </div>
        );
    }

    return (
        <div className="container mx-auto px-4 py-10 max-w-7xl">
            <style>{cssPage}</style>

            <div className="text-center mb-8">
                <h1 className="text-3xl sm:text-4xl md:text-5xl font-normal text-gray-900 tracking-tight font-sans mb-3">
                    Mi tienda
                </h1>
                <p className="text-sm sm:text-base text-stone-600 font-light max-w-md mx-auto leading-relaxed">
                    Piezas accesibles y bisutería. Toca una foto para verla más grande y contáctanos.
                </p>
            </div>

            {availableCategories.length > 2 && (
                <div className="w-full flex justify-center mb-10">
                    <div className="flex flex-wrap justify-center gap-x-8 gap-y-3 px-2 border-b border-gray-200 pb-3">
                        {availableCategories.map((categoria) => {
                            const isActive = selectedCategory === categoria;
                            return (
                                <button
                                    key={categoria}
                                    type="button"
                                    onClick={() => setSelectedCategory(categoria)}
                                    className={`
                                        text-xs sm:text-sm font-bold transition-all duration-300 pb-1
                                        uppercase tracking-widest cursor-pointer
                                        ${isActive
                                            ? 'text-black border-b-2 border-black'
                                            : 'text-gray-400 hover:text-gray-800 border-b-2 border-transparent'}
                                    `}
                                >
                                    {categoria}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {filteredProducts.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-8 md:gap-x-6 md:gap-y-10">
                    {filteredProducts.map((producto) => {
                        const precioRegular = producto.precio !== null ? Number(producto.precio) : null;
                        const precioOferta = producto.price_offer !== null ? Number(producto.price_offer) : null;
                        const tieneOferta = precioOferta !== null && precioOferta > 0 && precioRegular !== null && precioOferta < precioRegular;
                        const precioVisible = tieneOferta ? precioOferta : precioRegular;
                        const disponibilidad = disponibilidadProducto(producto);

                        return (
                            <article key={producto.id} className="group block">
                                <button
                                    type="button"
                                    onClick={() => producto.imagen_principal_url && setModalImageUrl(producto.imagen_principal_url)}
                                    disabled={!producto.imagen_principal_url}
                                    title={producto.imagen_principal_url ? 'Ver foto ampliada' : 'Sin fotografía'}
                                    className="ap-media aspect-[4/5] w-full overflow-hidden relative bg-[#f7f6f4]"
                                    style={{ aspectRatio: '4 / 5' }}
                                >
                                    {tieneOferta && (
                                        <div className="ap-badge-oferta">Oferta</div>
                                    )}

                                    {producto.imagen_principal_url ? (
                                        <img
                                            src={producto.imagen_principal_url}
                                            alt={producto.titulo}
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
                                        />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center text-xs text-gray-400 font-light">
                                            Sin fotografía
                                        </div>
                                    )}
                                </button>

                                <div className="pt-3 text-left">
                                    <h2
                                        className="line-clamp-2 text-stone-800"
                                        style={{
                                            fontFamily: "'Cormorant Garamond', serif",
                                            fontSize: '17px',
                                            fontWeight: '400',
                                            lineHeight: '1.3',
                                            letterSpacing: '0.01em',
                                            margin: 0,
                                        }}
                                    >
                                        {producto.titulo}
                                    </h2>

                                    <p
                                        style={{
                                            marginTop: '4px',
                                            fontFamily: "'Inter', sans-serif",
                                            fontSize: '10px',
                                            fontWeight: '500',
                                            letterSpacing: '0.12em',
                                            textTransform: 'uppercase',
                                            color: '#047857',
                                        }}
                                    >
                                        {disponibilidad.label}
                                    </p>

                                    <div
                                        className="flex items-baseline gap-2"
                                        style={{ marginTop: '6px', fontFamily: "'Inter', sans-serif" }}
                                    >
                                        {precioVisible ? (
                                            <>
                                                <span
                                                    style={{
                                                        fontSize: '12px',
                                                        fontWeight: '400',
                                                        letterSpacing: '0.04em',
                                                        color: '#57534e',
                                                    }}
                                                >
                                                    S/ {precioVisible.toFixed(2)}
                                                </span>
                                                {tieneOferta && (
                                                    <span
                                                        className="line-through"
                                                        style={{
                                                            fontSize: '11px',
                                                            fontWeight: '300',
                                                            letterSpacing: '0.04em',
                                                            color: '#a8a29e',
                                                        }}
                                                    >
                                                        S/ {precioRegular.toFixed(2)}
                                                    </span>
                                                )}
                                            </>
                                        ) : (
                                            <span
                                                style={{
                                                    fontSize: '12px',
                                                    fontWeight: '300',
                                                    letterSpacing: '0.04em',
                                                    color: '#78716c',
                                                }}
                                            >
                                                A pedido
                                            </span>
                                        )}
                                    </div>

                                    <a
                                        href={getWhatsAppUrl(producto)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="ap-wa-btn"
                                        title={`Contacto: ${producto.titulo}`}
                                    >
                                        <FaWhatsapp size={13} />
                                        <span>Contacto</span>
                                    </a>
                                </div>
                            </article>
                        );
                    })}
                </div>
            ) : (
                <div className="text-center py-16 bg-gray-50 border border-dashed border-gray-200 rounded-sm">
                    <p className="text-gray-500 text-sm tracking-wide">
                        No hay piezas disponibles bajo el filtro seleccionado.
                    </p>
                    <button
                        type="button"
                        onClick={() => setSelectedCategory('TODOS')}
                        className="text-xs uppercase tracking-widest underline text-stone-800 mt-3 inline-block font-medium cursor-pointer"
                    >
                        Ver todas las piezas
                    </button>
                </div>
            )}

            <ImageModal
                isOpen={Boolean(modalImageUrl)}
                onClose={() => setModalImageUrl('')}
                imageUrl={modalImageUrl}
            />
        </div>
    );
};

export default AccesiblesPage;
