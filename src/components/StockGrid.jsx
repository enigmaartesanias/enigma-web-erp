import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import { esStockInmediato, disponibilidadProducto } from '../utils/webPublic';
import { formatearTitulo } from '../utils/formatTitulo';

/**
 * StockGrid: Piezas en taller con entrega inmediata — vitrina editorial.
 * - Muestra hasta 6 piezas: 2 columnas en móvil y 3 en tablet/escritorio.
 * - Conserva las mismas consultas y enlaces a la ficha del producto.
 * - Muestra metal, disponibilidad y descuento real solo cuando existen.
 */

const METALES = {
    COBRE: 'Cobre',
    ALPACA: 'Alpaca',
    PLATA: 'Plata',
    BRONCE: 'Bronce',
};

const normalizarMetal = (valor) => {
    const texto = String(valor || '').trim();
    if (!texto) return '';
    const clave = texto.toUpperCase();
    if (METALES[clave]) return METALES[clave];
    return texto
        .toLocaleLowerCase('es-PE')
        .replace(/(^|[\s/])([a-záéíóúüñ])/g, (match, separador, letra) => `${separador}${letra.toLocaleUpperCase('es-PE')}`);
};

const obtenerMetal = (producto) => {
    const relaciones = Array.isArray(producto?.producto_material) ? producto.producto_material : [];
    const desdeRelacion = relaciones
        .map((relacion) => relacion?.materiales?.nombre)
        .find((nombre) => Boolean(nombre));
    return normalizarMetal(desdeRelacion || producto?.material);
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
.sg-section{width:100%;padding:52px 0 58px;background:#FAF8F4;scroll-margin-top:72px;font-family:'Inter',sans-serif;}
.sg-wrap{max-width:1120px;margin:0 auto;padding:0 20px;}

.sg-head{text-align:center;margin-bottom:26px;}
.sg-heading{margin:0;font-family:'Cormorant Garamond',serif;font-size:clamp(31px,7.2vw,40px);font-weight:400;line-height:1.12;letter-spacing:.012em;color:#241C16;}
.sg-rule{display:block;width:40px;height:1px;background:#A8844C;opacity:.7;margin:13px auto 12px;}
.sg-sub{margin:0 auto;max-width:340px;font-family:'Inter',sans-serif;font-size:12.5px;font-weight:300;line-height:1.65;letter-spacing:.01em;color:#6E6257;}

.sg-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:30px 15px;align-items:stretch;}
.sg-card{display:flex;flex-direction:column;height:100%;min-width:0;background:transparent;border:0;box-shadow:none;}

.sg-media{position:relative;width:100%;aspect-ratio:4 / 5;overflow:hidden;background:#EFEAE2;border-radius:1px;}
@supports not (aspect-ratio: 4 / 5){
  .sg-media{height:0;padding-bottom:125%;}
}
.sg-media-link{position:absolute;top:0;left:0;right:0;bottom:0;display:block;}
.sg-media-link:focus-visible{outline:1px solid #A8844C;outline-offset:-3px;}
.sg-img{position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover;border-radius:0;transition:transform .65s cubic-bezier(.22,.61,.36,1);}
.sg-card:hover .sg-img{transform:scale(1.035);}
.sg-noimg{position:absolute;top:0;left:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;font-family:'Inter',sans-serif;font-size:11px;font-weight:300;color:#93877B;}

.sg-badge{position:absolute;top:10px;left:10px;z-index:2;display:inline-flex;align-items:center;max-width:calc(100% - 20px);padding:5px 8px 4px;border-radius:1px;background:rgba(31,24,19,.92);color:#F4ECDF;font-family:'Inter',sans-serif;font-size:9px;font-weight:500;line-height:1.2;letter-spacing:.12em;text-transform:uppercase;pointer-events:none;}

.sg-body{display:flex;flex-direction:column;flex:1;min-width:0;padding-top:11px;text-align:left;}

.sg-title{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-family:'Cormorant Garamond',serif;font-size:19px;font-weight:500;line-height:1.2;letter-spacing:.005em;color:#241C16;text-decoration:none;transition:color .2s ease;}
.sg-title:hover{color:#8F6D39;}
.sg-title:focus-visible{outline:1px solid #A8844C;outline-offset:2px;}

.sg-meta{margin:5px 0 0;font-family:'Inter',sans-serif;font-size:11px;font-weight:400;line-height:1.45;letter-spacing:.01em;color:#6E6257;}

.sg-foot{margin-top:auto;padding-top:7px;}
.sg-price{display:flex;flex-wrap:wrap;align-items:baseline;gap:3px 8px;font-family:'Inter',sans-serif;font-variant-numeric:tabular-nums;}
.sg-price-now{font-size:14px;font-weight:500;line-height:1.2;letter-spacing:.01em;color:#241C16;}
.sg-price-old{font-size:11.5px;font-weight:400;line-height:1.2;letter-spacing:.01em;color:#93877B;text-decoration:line-through;text-decoration-thickness:1px;text-decoration-color:#B8AB9C;}
.sg-price-ask{font-family:'Inter',sans-serif;font-size:12px;font-weight:400;line-height:1.3;color:#6E6257;}

.sg-more-wrap{text-align:center;margin-top:34px;}
.sg-more-link{display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:46px;padding:12px 24px;border:1px solid rgba(168,132,76,.7);border-radius:1px;background:transparent;color:#241C16;font-family:'Inter',sans-serif;font-size:10px;font-weight:500;line-height:1.2;letter-spacing:.19em;text-indent:.08em;text-transform:uppercase;text-decoration:none;transition:background-color .25s ease,color .25s ease,border-color .25s ease;}
.sg-more-link:hover{background:#231A14;border-color:#231A14;color:#FAF8F4;}
.sg-more-link:focus-visible{outline:2px solid #A8844C;outline-offset:3px;}
.sg-more-link svg{flex-shrink:0;transition:transform .25s ease;}
.sg-more-link:hover svg{transform:translateX(3px);}

@media (max-width:374px){
  .sg-wrap{padding:0 16px;}
  .sg-grid{gap:26px 12px;}
  .sg-badge{top:8px;left:8px;max-width:calc(100% - 16px);padding:4px 6px 3px;font-size:8px;letter-spacing:.08em;}
  .sg-title{font-size:18px;}
  .sg-price-now{font-size:13.5px;}
  .sg-price-old{font-size:11px;}
}

@media (min-width:640px){
  .sg-section{padding:64px 0 72px;}
  .sg-wrap{padding:0 28px;}
  .sg-head{margin-bottom:34px;}
  .sg-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:36px 20px;}
  .sg-grid--four{grid-template-columns:repeat(2,minmax(0,1fr));max-width:640px;margin:0 auto;}
  .sg-title{font-size:21px;}
  .sg-meta{font-size:11.5px;}
  .sg-price-now{font-size:15px;}
  .sg-price-old{font-size:12px;}
  .sg-badge{top:11px;left:11px;font-size:9.5px;padding:6px 9px 5px;}
  .sg-more-wrap{margin-top:40px;}
}

@media (min-width:1024px){
  .sg-section{padding:76px 0 84px;}
  .sg-wrap{padding:0 32px;}
  .sg-grid{gap:42px 26px;}
  .sg-grid--four{grid-template-columns:repeat(4,minmax(0,1fr));max-width:1024px;}
  .sg-head{margin-bottom:38px;}
  .sg-title{font-size:22px;}
  .sg-body{padding-top:12px;}
  .sg-meta{font-size:12px;}
  .sg-price-now{font-size:15px;}
}

@media (hover:none){
  .sg-card:hover .sg-img{transform:none;}
}

@media (prefers-reduced-motion:reduce){
  .sg-img,.sg-title,.sg-more-link,.sg-more-link svg{transition:none;}
  .sg-card:hover .sg-img{transform:none;}
}
`;

const StockGrid = () => {
    const [productos, setProductos] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let activo = true;

        const fetchStockProducts = async (mostrarCarga = true) => {
            try {
                if (mostrarCarga) setLoading(true);
                const { data, error } = await supabase
                    .from('productos')
                    .select('*, categorias(nombre), producto_material(materiales(nombre))')
                    .eq('activo', true)
                    .eq('is_ready_to_ship', true)
                    .gt('stock_quantity', 0)
                    .order('id', { ascending: false })
                    .limit(12);

                if (error) throw error;
                if (!activo) return;
                setProductos(
                    (data || [])
                        .filter(esStockInmediato)
                        .slice(0, 6)
                );
            } catch (err) {
                console.error('Error al cargar productos en stock inmediato:', err.message);
                if (activo) setProductos([]);
            } finally {
                if (mostrarCarga && activo) setLoading(false);
            }
        };

        fetchStockProducts(true);

        const onVisibility = () => {
            if (document.visibilityState === 'visible') fetchStockProducts(false);
        };
        document.addEventListener('visibilitychange', onVisibility);

        return () => {
            activo = false;
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, []);

    if (loading || productos.length === 0) return null;

    return (
        <section id="disponibles" aria-label="Piezas disponibles" className="sg-section">
            <style>{css}</style>

            <div className="sg-wrap">
                <div className="sg-head">
                    <h2 className="sg-heading">Piezas Disponibles</h2>
                    <span className="sg-rule" aria-hidden="true" />
                    <p className="sg-sub">
                        Forjadas a mano, listas para entrega inmediata.
                    </p>
                </div>

                <div className={`sg-grid${productos.length <= 4 ? ' sg-grid--four' : ''}`}>
                    {productos.map((producto) => {
                        const titulo = limpiarTitulo(producto.titulo);
                        const metal = obtenerMetal(producto);
                        const estado = disponibilidadProducto(producto).label;
                        const meta = [metal, estado].filter(Boolean).join(' · ');

                        const precioRegular = obtenerPrecio(producto.precio_local) ?? obtenerPrecio(producto.precio);
                        const precioOferta = obtenerPrecio(producto.price_offer);
                        const porcentaje = precioRegular && precioOferta && precioOferta < precioRegular
                            ? Math.round(((precioRegular - precioOferta) / precioRegular) * 100)
                            : 0;
                        const tieneDescuento = porcentaje > 0;
                        const precioVisible = tieneDescuento ? precioOferta : precioRegular;

                        return (
                            <article key={producto.id} className="sg-card">
                                <div className="sg-media">
                                    {tieneDescuento && (
                                        <span className="sg-badge">
                                            {porcentaje}% de descuento
                                        </span>
                                    )}

                                    <Link
                                        to={`/producto/${producto.id}`}
                                        title={`Ver ficha de ${titulo}`}
                                        aria-label={`Ver ficha de ${titulo}`}
                                        className="sg-media-link"
                                    >
                                        {producto.imagen_principal_url ? (
                                            <img
                                                src={producto.imagen_principal_url}
                                                alt={titulo}
                                                loading="lazy"
                                                decoding="async"
                                                className="sg-img"
                                            />
                                        ) : (
                                            <span className="sg-noimg">Sin fotografía</span>
                                        )}
                                    </Link>
                                </div>

                                <div className="sg-body">
                                    <Link
                                        to={`/producto/${producto.id}`}
                                        title={titulo}
                                        className="sg-title"
                                    >
                                        {titulo}
                                    </Link>

                                    {meta && <p className="sg-meta">{meta}</p>}

                                    <div className="sg-foot">
                                        {precioVisible ? (
                                            <div className="sg-price">
                                                <span className="sg-price-now">S/ {precioVisible.toFixed(2)}</span>
                                                {tieneDescuento && (
                                                    <span className="sg-price-old">S/ {precioRegular.toFixed(2)}</span>
                                                )}
                                            </div>
                                        ) : (
                                            <span className="sg-price-ask">Precio a consultar</span>
                                        )}
                                    </div>
                                </div>
                            </article>
                        );
                    })}
                </div>

                <div className="sg-more-wrap">
                    <Link to="/stock" className="sg-more-link" title="Ver catálogo completo de piezas disponibles">
                        <span>Ver todo el stock</span>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <line x1="4" y1="12" x2="19" y2="12" />
                            <polyline points="13 6 19 12 13 18" />
                        </svg>
                    </Link>
                </div>
            </div>
        </section>
    );
};

export default StockGrid;
