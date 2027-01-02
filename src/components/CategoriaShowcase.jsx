import React, { useEffect, useState } from 'react';
import Slider from 'react-slick';
import 'slick-carousel/slick/slick.css';
import 'slick-carousel/slick/slick-theme.css';
import { supabase } from '../supabaseClient';
import { esPortafolio, disponibilidadProducto } from '../utils/webPublic';
import { formatearTitulo } from '../utils/formatTitulo';
import { Link } from 'react-router-dom';
import OfertaBadge from './OfertaBadge';

// ── Flechas finas (solo escritorio): chevron delgado, sin círculo ni fondo ──
const Arrow = ({ direction, onClick }) => (
    <button
        type="button"
        onClick={onClick}
        aria-label={direction === 'prev' ? 'Anterior' : 'Siguiente'}
        className={`cs-arrow cs-arrow-${direction}`}
    >
        <svg width="14" height="26" viewBox="0 0 14 26" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {direction === 'prev' ? <path d="M12 2L2 13l10 11" /> : <path d="M2 2l10 11L2 24" />}
        </svg>
    </button>
);

const METALES = {
    COBRE: 'Cobre',
    ALPACA: 'Alpaca',
    PLATA: 'Plata',
    BRONCE: 'Bronce',
};

const normalizarMetal = (valor) => {
    const texto = String(valor || '').trim();
    if (!texto) return '';
    return METALES[texto.toUpperCase()] || texto.toLocaleLowerCase('es-PE').replace(/(^|\s)([a-záéíóúüñ])/g, (m, sep, letra) => `${sep}${letra.toLocaleUpperCase('es-PE')}`);
};

const obtenerPrecio = (valor) => {
    if (valor === null || valor === undefined || valor === '') return null;
    const numero = Number(valor);
    return Number.isFinite(numero) && numero > 0 ? numero : null;
};

const limpiarTitulo = (titulo) => formatearTitulo(titulo)
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const css = `
.cs-section{position:relative;overflow:hidden;background:#FAF8F4;padding:52px 0 54px;}

.cs-head{text-align:center;margin-bottom:24px;padding:0 20px;}
.cs-heading{margin:0;font-family:'Cormorant Garamond',serif;font-size:clamp(31px,7.2vw,40px);font-weight:400;line-height:1.12;letter-spacing:.012em;color:#241C16;}
.cs-rule{display:block;width:40px;height:1px;background:#A8844C;opacity:.7;margin:13px auto 12px;}
.cs-sub{margin:0 auto;max-width:330px;font-family:'Inter',sans-serif;font-size:12.5px;font-weight:300;line-height:1.65;letter-spacing:.01em;color:#6E6257;}

.cs-wrap{max-width:1120px;margin:0 auto;padding:0 10px;}

/* Carrusel */
.cs-slider{position:relative;}
.cs-slider .slick-slide{height:auto !important;transition:opacity .4s ease;}
.cs-slider .slick-list{overflow:hidden;}
.cs-slider .slick-track{display:flex;}
.cs-slider .slick-slide > div{height:100%;}
.cs-slide{padding:0 7px;height:100%;}

/* Foto: vertical 4:5, misma proporción que la vitrina de stock */
.cs-img-wrap{position:relative;width:100%;aspect-ratio:4 / 5;overflow:hidden;border-radius:1px;background:#EFEAE2;}
@supports not (aspect-ratio: 4 / 5){
  .cs-img-wrap{height:0;padding-bottom:125%;}
}
.cs-img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .6s cubic-bezier(.22,.61,.36,1);}
.cs-noimg{display:flex;align-items:center;justify-content:center;width:100%;height:100%;font-family:'Inter',sans-serif;font-size:11px;font-weight:300;color:#93877B;}
.cs-card:hover .cs-img{transform:scale(1.035);}
.cs-card:focus-visible{outline:1px solid #A8844C;outline-offset:3px;}

/* Texto bajo la foto: alineado a la izquierda */
.cs-card-title{margin:12px 0 0;font-family:'Cormorant Garamond',serif;font-size:20px;font-weight:500;line-height:1.22;letter-spacing:.005em;color:#241C16;text-align:left;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;transition:color .2s ease;}
.cs-card:hover .cs-card-title{color:#8F6D39;}
.cs-meta{margin:5px 0 0;font-family:'Inter',sans-serif;font-size:11px;font-weight:400;line-height:1.45;letter-spacing:.01em;color:#6E6257;text-align:left;}
.cs-price-row{display:flex;flex-wrap:wrap;align-items:baseline;gap:3px 8px;margin:7px 0 0;}
.cs-price{margin:0;font-family:'Inter',sans-serif;font-size:13px;font-weight:500;line-height:1.3;letter-spacing:.01em;color:#241C16;text-align:left;font-variant-numeric:tabular-nums;}
.cs-price-old{font-family:'Inter',sans-serif;font-size:11.5px;font-weight:400;line-height:1.3;font-variant-numeric:tabular-nums;}

/* Flechas: ocultas en móvil */
.cs-arrow{display:none;}

/* Mobile: la foto central destaca y se asoman las vecinas más tenues */
@media (max-width:768px){
  .cs-slider .slick-slide:not(.slick-center){opacity:.5;}
}

@media (min-width:769px){
  .cs-section{padding:72px 0 76px;}
  .cs-head{margin-bottom:32px;}
  .cs-wrap{padding:0 46px;}
  .cs-slider-wrap{padding:0 6px;}
  .cs-card-title{font-size:21px;min-height:2.46em;}
  .cs-meta{font-size:11.5px;}
  .cs-price{font-size:14px;}
  .cs-arrow{display:flex;align-items:center;justify-content:center;position:absolute;top:36%;transform:translateY(-50%);width:34px;height:48px;padding:0;background:transparent;border:0;cursor:pointer;color:#6E6257;transition:color .2s ease;z-index:5;}
  .cs-arrow:hover{color:#A8844C;}
  .cs-arrow:focus-visible{outline:1px solid #A8844C;outline-offset:2px;}
  .cs-arrow-prev{left:-38px;}
  .cs-arrow-next{right:-38px;}
}

@media (max-width:374px){
  .cs-slide{padding:0 5px;}
  .cs-card-title{font-size:19px;}
}

@media (hover:none){
  .cs-card:hover .cs-img{transform:none;}
}

@media (prefers-reduced-motion:reduce){
  .cs-img,.cs-card-title,.cs-arrow{transition:none;}
  .cs-card:hover .cs-img{transform:none;}
}
`;

const CategoriaShowcase = () => {
    const [productos, setProductos] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // ── Fetch — NO TOCAR ──
    useEffect(() => {
        let activo = true;

        async function fetchProductos(mostrarCarga = true) {
            try {
                if (mostrarCarga) setLoading(true);
                setError(null);
                const { data, error } = await supabase
                    .from('productos')
                    .select('*')
                    .eq('activo', true)
                    .eq('is_novedoso', true)
                    .order('created_at', { ascending: false });
                if (error) throw error;
                if (!activo) return;
                setProductos((data || []).filter(esPortafolio));
            } catch (err) {
                console.error('Error al cargar productos:', err.message);
                if (!activo) return;
                setError('No se pudieron cargar los productos.');
            } finally {
                if (mostrarCarga && activo) setLoading(false);
            }
        }

        fetchProductos(true);

        const onVisibility = () => {
            if (document.visibilityState === 'visible') fetchProductos(false);
        };
        document.addEventListener('visibilitychange', onVisibility);

        return () => {
            activo = false;
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, []);

    const settings = {
        infinite: productos.length > 4,
        speed: 450,
        slidesToShow: 4,
        slidesToScroll: 1,
        autoplay: false,
        draggable: true,
        swipe: true,
        dots: false,
        arrows: true,
        prevArrow: <Arrow direction="prev" />,
        nextArrow: <Arrow direction="next" />,
        responsive: [
            {
                breakpoint: 768,
                settings: {
                    slidesToShow: 1,
                    slidesToScroll: 1,
                    infinite: productos.length > 1,
                    draggable: true,
                    swipe: true,
                    arrows: false,
                    dots: false,
                    // Foto central con un pedazo de la anterior y la siguiente
                    centerMode: true,
                    centerPadding: '32px',
                    autoplay: false,
                },
            },
        ],
    };

    if (loading) {
        return (
            <section className="cs-section" aria-label="Creaciones del momento">
                <style>{css}</style>
                <div className="cs-head">
                    <h2 className="cs-heading">Creaciones del Momento</h2>
                    <span className="cs-rule" aria-hidden="true" />
                    <p className="cs-sub">Destacadas del taller y piezas a pedido.</p>
                </div>
                <div className="cs-wrap">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-pulse" aria-hidden="true">
                        {[1, 2, 3].map((item) => (
                            <div key={item} style={{ background: '#EFEAE2', aspectRatio: '4 / 5' }} />
                        ))}
                    </div>
                </div>
            </section>
        );
    }

    if (error) {
        return (
            <section className="cs-section" aria-label="Creaciones del momento">
                <style>{css}</style>
                <div className="cs-head">
                    <h2 className="cs-heading">Creaciones del Momento</h2>
                    <span className="cs-rule" aria-hidden="true" />
                    <p className="cs-sub" role="status">{error}</p>
                </div>
            </section>
        );
    }

    if (productos.length === 0) return null;

    return (
        <section className="cs-section" aria-label="Creaciones del momento">
            <style>{css}</style>

            <div className="cs-head">
                <h2 className="cs-heading">Creaciones del Momento</h2>
                <span className="cs-rule" aria-hidden="true" />
                <p className="cs-sub">Destacadas del taller y piezas a pedido.</p>
            </div>

            <div className="cs-wrap">
                <div className="cs-slider-wrap w-full mx-auto">
                    <div className="cs-slider">
                        <Slider {...settings}>
                            {productos.map((producto) => {
                                const titulo = limpiarTitulo(producto.titulo);
                                const disponibilidad = disponibilidadProducto(producto);
                                const disponible = disponibilidad.tipo === 'stock';
                                const estado = disponibilidad.label;
                                const metal = normalizarMetal(producto.material);
                                const meta = [estado, metal].filter(Boolean).join(' · ');

                                const precioRegular = obtenerPrecio(producto.precio_local) ?? obtenerPrecio(producto.precio);
                                const precioOferta = obtenerPrecio(producto.price_offer);
                                const tieneDescuento = Boolean(precioRegular && precioOferta && precioOferta < precioRegular);
                                const precioVisible = tieneDescuento ? precioOferta : precioRegular;
                                const prefijo = !disponible && precioVisible ? 'Desde ' : '';

                                return (
                                    <div key={producto.id} className="cs-slide">
                                        <Link to={`/producto/${producto.id}`} className="cs-card block">
                                            <div className="cs-img-wrap">
                                                {tieneDescuento && <OfertaBadge />}
                                                {producto.imagen_principal_url ? (
                                                    <img
                                                        src={producto.imagen_principal_url}
                                                        alt={titulo}
                                                        loading="lazy"
                                                        decoding="async"
                                                        className="cs-img"
                                                    />
                                                ) : (
                                                    <span className="cs-noimg">Sin fotografía</span>
                                                )}
                                            </div>

                                            <p className="cs-card-title">{titulo}</p>
                                            {meta && <p className="cs-meta">{meta}</p>}
                                            <div className="cs-price-row">
                                                <p className="cs-price">
                                                    {precioVisible ? `${prefijo}S/ ${precioVisible.toFixed(2)}` : 'Precio a consultar'}
                                                </p>
                                                {tieneDescuento && (
                                                    <span className="cs-price-old of-precio-antes">S/ {precioRegular.toFixed(2)}</span>
                                                )}
                                            </div>
                                        </Link>
                                    </div>
                                );
                            })}
                        </Slider>
                    </div>
                </div>
            </div>
        </section>
    );
};

export default CategoriaShowcase;
