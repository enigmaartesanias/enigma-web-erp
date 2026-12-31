import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { productosExternosDB } from '../../../utils/productosExternosNeonClient';
import { produccionDB } from '../../../utils/produccionNeonClient';
import { FaPlus, FaEdit, FaArrowLeft, FaBox, FaChevronDown, FaChevronUp, FaHistory, FaSlidersH, FaArchive, FaGlobe, FaClipboardCheck } from 'react-icons/fa';
import { getVinculosWeb, sincronizarProductoPorId } from '../../../utils/webSyncClient';
import { obtenerPrecioOferta, obtenerPrecioVenta, normalizarOfertaParaGuardar } from '../../../utils/precioVenta';
import toast, { Toaster } from 'react-hot-toast';
import ConfirmModal from '../../../components/ui/ConfirmModal';
import StockIngressModal from '../components/StockIngressModal';
import AjusteStockModal from '../components/AjusteStockModal';
import HistorialMovimientosModal from '../components/HistorialMovimientosModal';
import EnviarWebModal from '../components/EnviarWebModal';

export default function Inventario() {
    const navigate = useNavigate();
    const [productos, setProductos] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('');
    const [selectedMetal, setSelectedMetal] = useState('');
    const [filtroWeb, setFiltroWeb] = useState('all');
    const [vinculosPorCodigo, setVinculosPorCodigo] = useState({});

    const [pendientes, setPendientes] = useState([]);
    const [pendientesExpanded, setPendientesExpanded] = useState(true);
    const [selectedPendiente, setSelectedPendiente] = useState(null);
    const [showStockIngressModal, setShowStockIngressModal] = useState(false);

    const [confirmModal, setConfirmModal] = useState({
        isOpen: false, title: '', message: '', onConfirm: () => { }
    });

    const [productoAjuste, setProductoAjuste] = useState(null);
    const [productoHistorial, setProductoHistorial] = useState(null);
    const [productoParaWeb, setProductoParaWeb] = useState(null);

    // Menú de acciones (desplegable con texto, como en Pedidos)
    const [menuProducto, setMenuProducto] = useState(null);

    // Edición rápida de precio de venta
    const [precioEditando, setPrecioEditando] = useState(null);
    const [precioInput, setPrecioInput] = useState('');
    const [precioOfertaInput, setPrecioOfertaInput] = useState('');
    const [guardandoPrecio, setGuardandoPrecio] = useState(false);

    useEffect(() => { loadData(); }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const [prodData, pendData, vinculos] = await Promise.all([
                productosExternosDB.getAll(),
                produccionDB.getPendientesInventario(),
                getVinculosWeb(),
            ]);
            setProductos(prodData);
            setPendientes(pendData);
            const mapa = {};
            (vinculos || []).forEach((link) => {
                mapa[String(link.codigo_usuario || '').trim().toUpperCase()] = link;
            });
            setVinculosPorCodigo(mapa);
        } catch (error) {
            console.error('Error cargando datos:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleIngresar = (item) => {
        setSelectedPendiente(item);
        setShowStockIngressModal(true);
    };

    const handleIngresarSuccess = () => {
        setShowStockIngressModal(false);
        setSelectedPendiente(null);
        toast.success('✅ Producto ingresado al inventario');
        loadData();
    };

    const handleEnviarWeb = (producto) => {
        setProductoParaWeb(producto);
    };

    const cerrarPrecio = () => {
        setPrecioEditando(null);
        setPrecioInput('');
        setPrecioOfertaInput('');
    };

    const abrirPrecio = (producto) => {
        setPrecioEditando(producto);
        const actual = Number(producto.precio) || 0;
        const oferta = obtenerPrecioOferta(producto);
        setPrecioInput(actual > 0 ? String(actual) : '');
        setPrecioOfertaInput(oferta > 0 ? String(oferta) : '');
    };

    const guardarPrecio = async () => {
        if (!precioEditando) return;
        const valor = Number(precioInput);
        if (!Number.isFinite(valor) || valor <= 0) {
            toast.error('El precio de venta debe ser mayor a 0.');
            return;
        }
        let oferta = null;
        try {
            oferta = normalizarOfertaParaGuardar(valor, precioOfertaInput);
        } catch (error) {
            toast.error(error.message);
            return;
        }
        setGuardandoPrecio(true);
        try {
            const actualizado = await productosExternosDB.updatePrecio(precioEditando.id, valor, oferta);
            const guardado = {
                precio: Number(actualizado?.precio ?? valor),
                precio_adicional: actualizado?.precio_adicional ?? oferta,
            };
            setProductos(prev => prev.map(p => p.id === precioEditando.id ? { ...p, ...guardado } : p));
            sincronizarProductoPorId(precioEditando.id).catch(() => {});
            const enWeb = Boolean(vinculosPorCodigo[String(precioEditando.codigo_usuario || '').trim().toUpperCase()]);
            toast.success(
                enWeb
                    ? `Precio actualizado y sincronizado con la web: S/ ${obtenerPrecioVenta(guardado).toFixed(2)}`
                    : `Precio actualizado: S/ ${obtenerPrecioVenta(guardado).toFixed(2)}`
            );
            cerrarPrecio();
        } catch (error) {
            console.error(error);
            toast.error('No se pudo guardar el precio: ' + (error.message || 'error'));
        } finally {
            setGuardandoPrecio(false);
        }
    };

    const abrirAccion = (producto, accion) => {
        setMenuProducto(null);
        if (accion === 'historial') setProductoHistorial(producto);
        else if (accion === 'ajuste') setProductoAjuste(producto);
        else if (accion === 'editar') navigate(`/inventario/editar/${producto.id}`);
        else if (accion === 'web') handleEnviarWeb(producto);
        else if (accion === 'archivar') handleDelete(producto.id, producto.nombre);
    };

    const accionesProducto = (producto) => [
        { id: 'historial', label: 'Historial de movimientos', Icon: FaHistory, color: 'text-gray-500' },
        { id: 'ajuste', label: 'Ajustar stock', Icon: FaSlidersH, color: 'text-teal-600' },
        { id: 'editar', label: 'Editar producto', Icon: FaEdit, color: 'text-blue-500' },
        { id: 'web', label: 'Enviar a la web', Icon: FaGlobe, color: 'text-sky-500' },
        { id: 'archivar', label: 'Archivar producto', Icon: FaArchive, color: 'text-gray-400', danger: true },
    ];

    const handleDelete = (id, nombre) => {
        setConfirmModal({
            isOpen: true,
            title: 'Archivar producto',
            message: `¿Archivar "${nombre}"? Dejará de aparecer en el inventario, pero su historial se conserva.`,
            onConfirm: async () => {
                await productosExternosDB.archivar(id);
                toast.success('Producto archivado');
                loadData();
            }
        });
    };

    // ── Listas únicas para filtros ─────────────────────────────
    const categorias = [...new Set(productos.map(p => p.categoria?.toUpperCase()).filter(Boolean))].sort();
    const metales = [...new Set(productos.map(p => p.material?.toUpperCase()).filter(Boolean))].sort();

    const getEstadoWeb = (p) => {
        const link = vinculosPorCodigo[String(p.codigo_usuario || '').trim().toUpperCase()];
        if (!link) {
            return { label: 'Solo ERP', cls: 'bg-gray-100 text-gray-500 border-gray-200', enWeb: false };
        }
        if (link.estado_publicacion === 'publicado') {
            return { label: 'Publicado web', cls: 'bg-sky-50 text-sky-700 border-sky-100', enWeb: true };
        }
        if (link.estado_publicacion === 'agotado') {
            return { label: 'Agotado web', cls: 'bg-amber-50 text-amber-700 border-amber-100', enWeb: true };
        }
        return { label: 'Borrador web', cls: 'bg-sky-50 text-sky-700 border-sky-100', enWeb: true };
    };

    // ── Grid filtrado (ordenado por fecha de ingreso reciente: lo último ingresado primero) ──
    const filteredProductos = productos.filter(p => {
        const matchesSearch =
            (p.nombre?.toLowerCase().includes(searchTerm.toLowerCase())) ||
            (p.codigo_usuario?.toLowerCase().includes(searchTerm.toLowerCase()));
        const matchesCategory = !selectedCategory || (p.categoria?.toUpperCase() === selectedCategory);
        const matchesMetal = !selectedMetal || (p.material?.toUpperCase() === selectedMetal);
        const enWeb = getEstadoWeb(p).enWeb;
        const matchesWeb = filtroWeb === 'all' || (filtroWeb === 'en_web' ? enWeb : !enWeb);
        return matchesSearch && matchesCategory && matchesMetal && matchesWeb;
    });

    const sortedProductos = [...filteredProductos].sort((a, b) => {
        const timeA = a.fecha_registro ? new Date(a.fecha_registro).getTime() : Number(a.id || 0);
        const timeB = b.fecha_registro ? new Date(b.fecha_registro).getTime() : Number(b.id || 0);
        return timeB - timeA;
    });

    // ── Tarjeta resumen ────────────────────────────────────────
    const resumen = filteredProductos.reduce((acc, p) => {
        const stock = Number(p.stock_actual) || 0;
        const costo = Number(p.costo) || 0;
        const precio = obtenerPrecioVenta(p);
        acc.productos += 1;
        acc.unidades += stock;
        acc.totalCosto += stock * costo;
        acc.totalVenta += stock * precio;
        return acc;
    }, { productos: 0, unidades: 0, totalCosto: 0, totalVenta: 0 });

    // ── Productos fabricados sin costo registrado ──────────────
    const sinCosto = filteredProductos.filter(p =>
        (p.origen === 'PRODUCCION' || p.origen === 'INV_TALLER') &&
        (Number(p.costo) || 0) === 0
    ).length;

    const sinPrecio = filteredProductos.filter(p => !(obtenerPrecioVenta(p) > 0)).length;

    const fmt = (n) => `S/ ${Number(n).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    return (
        <div className="min-h-screen bg-gray-50 pb-10">
            <Toaster position="top-right" />

            {/* Topbar */}
            <div className="bg-white shadow-sm border-b sticky top-0 z-10">
                <div className="max-w-7xl mx-auto px-4 py-3 flex justify-between items-center">
                    <Link to="/inventario-home" className="flex items-center gap-2 text-gray-600 text-sm font-semibold">
                        <FaArrowLeft size={13} /> Volver
                    </Link>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => navigate('/revision-web')}
                            className="text-gray-600 border border-gray-200 px-3 py-2 rounded-lg text-xs font-bold hover:bg-gray-50 flex items-center gap-1.5"
                        >
                            <FaClipboardCheck size={11} /> Revisión web
                        </button>
                        <button
                            onClick={() => navigate('/stock-inicial')}
                            className="text-gray-600 border border-gray-200 px-3 py-2 rounded-lg text-xs font-bold hover:bg-gray-50 flex items-center gap-1.5"
                        >
                            <FaPlus size={10} /> Carga inicial
                        </button>
                        <button
                            onClick={() => navigate('/inventario/nuevo')}
                            className="bg-slate-800 text-white px-4 py-2 rounded-lg text-xs font-bold hover:bg-slate-700 flex items-center gap-1.5"
                        >
                            <FaPlus size={11} /> Nuevo producto
                        </button>
                    </div>
                </div>
            </div>

            <div className="max-w-7xl mx-auto px-4 py-5 space-y-5">

                {/* Header */}
                <div className="flex items-center justify-between flex-wrap gap-3">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-teal-50 flex items-center justify-center flex-shrink-0">
                            <FaBox className="text-teal-700 text-lg" />
                        </div>
                        <div>
                            <h1 className="text-base font-semibold text-gray-900 leading-tight">Reporte de inventario</h1>
                            <p className="text-xs text-gray-400">Enigma Artesanías · stock activo</p>
                        </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-teal-50 text-teal-700 px-3 py-1.5 rounded-lg">
                        <span className="w-1.5 h-1.5 rounded-full bg-teal-500 inline-block" />
                        Activo
                    </span>
                </div>

                {/* ── Tarjeta resumen ── */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {[
                        { label: 'Productos', value: resumen.productos, isNum: true, color: 'bg-indigo-50 text-indigo-700 border-indigo-100' },
                        { label: 'Unidades', value: resumen.unidades, isNum: true, color: 'bg-teal-50   text-teal-700   border-teal-100' },
                        { label: 'Costo total', value: fmt(resumen.totalCosto), isNum: false, color: 'bg-amber-50  text-amber-700  border-amber-100' },
                        { label: 'Valor venta', value: fmt(resumen.totalVenta), isNum: false, color: 'bg-green-50  text-green-700  border-green-100' },
                    ].map(card => (
                        <div key={card.label} className={`rounded-xl border px-4 py-3 flex flex-col gap-0.5 ${card.color}`}>
                            <span className="text-[10px] font-bold uppercase tracking-wider opacity-70">{card.label}</span>
                            <span className="text-lg font-black leading-tight">
                                {card.isNum ? card.value.toLocaleString('es-PE') : card.value}
                            </span>
                            {(selectedCategory || selectedMetal || searchTerm) && (
                                <span className="text-[9px] opacity-50 font-medium">filtrado</span>
                            )}
                        </div>
                    ))}
                </div>

                {/* ── Alerta global sin costo ── */}
                {!loading && sinCosto > 0 && (
                    <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
                        <span className="text-amber-500 text-base mt-0.5">⚠</span>
                        <div>
                            <p className="text-xs font-bold text-amber-800 leading-tight">
                                {sinCosto} {sinCosto === 1 ? 'producto fabricado no tiene' : 'productos fabricados no tienen'} costo registrado
                            </p>
                            <p className="text-[10px] text-amber-600 mt-0.5">
                                El reporte financiero puede estar incompleto. Edita el producto para agregar el costo real.
                            </p>
                        </div>
                    </div>
                )}

                {/* ── Alerta global sin precio ── */}
                {!loading && sinPrecio > 0 && (
                    <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
                        <span className="text-red-500 text-base mt-0.5">⚠</span>
                        <div>
                            <p className="text-xs font-bold text-red-800 leading-tight">
                                {sinPrecio} {sinPrecio === 1 ? 'producto no tiene' : 'productos no tienen'} precio de venta
                            </p>
                            <p className="text-[10px] text-red-600 mt-0.5">
                                Toca el precio en la tabla para asignarlo. Sin precio no se pueden vender.
                            </p>
                        </div>
                    </div>
                )}

                {/* Producción Pendiente */}
                {!loading && pendientes.length > 0 && (
                    <div className="bg-amber-50 border border-amber-100 rounded-xl overflow-hidden">
                        <button
                            onClick={() => setPendientesExpanded(!pendientesExpanded)}
                            className="w-full flex items-center justify-between px-4 py-3 text-amber-800 text-xs font-bold uppercase"
                        >
                            Producción en Taller ({pendientes.length})
                            {pendientesExpanded ? <FaChevronUp /> : <FaChevronDown />}
                        </button>
                        {pendientesExpanded && (
                            <div className="divide-y divide-amber-100 bg-white">
                                {pendientes.map(item => (
                                    <div key={item.id_produccion} className="flex items-center justify-between px-4 py-3">
                                        <span className="text-xs font-medium text-gray-700">{item.nombre_producto}</span>
                                        <button
                                            onClick={() => handleIngresar(item)}
                                            className="px-3 py-1 bg-amber-600 text-white text-[10px] rounded-lg"
                                        >
                                            INGRESAR
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* ── Filtros ── */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <input
                        type="text"
                        placeholder="Buscar código o nombre..."
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                        className="px-3 py-2.5 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-1 focus:ring-gray-300"
                    />
                    <select
                        value={selectedCategory}
                        onChange={e => setSelectedCategory(e.target.value)}
                        className="px-3 py-2.5 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-1 focus:ring-gray-300"
                    >
                        <option value="">Todas las categorías</option>
                        {categorias.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                    </select>
                    <select
                        value={selectedMetal}
                        onChange={e => setSelectedMetal(e.target.value)}
                        className="px-3 py-2.5 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-1 focus:ring-gray-300"
                    >
                        <option value="">Todos los metales</option>
                        {metales.map(m => <option key={m} value={m}>{m}</option>)}
                    </select>
                    <select
                        value={filtroWeb}
                        onChange={e => setFiltroWeb(e.target.value)}
                        className="px-3 py-2.5 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-1 focus:ring-gray-300"
                    >
                        <option value="all">Todos (web y ERP)</option>
                        <option value="sin_web">No está en la web</option>
                        <option value="en_web">Ya está en la web</option>
                    </select>
                </div>

                {/* ── Tabla responsive ── */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-x-auto">
                    <table className="min-w-full text-left text-xs">
                        <thead className="bg-gray-50 border-b border-gray-100">
                            <tr>
                                <th className="px-4 py-3 font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">Código</th>
                                <th className="px-4 py-3 font-bold text-gray-500 uppercase tracking-wider">Producto</th>
                                <th className="px-4 py-3 font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">Metal</th>
                                <th className="px-4 py-3 font-bold text-gray-500 uppercase tracking-wider text-center whitespace-nowrap">Stock</th>
                                <th className="px-4 py-3 font-bold text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">Costo unit.</th>
                                <th className="px-4 py-3 font-bold text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">Costo total</th>
                                <th className="px-4 py-3 font-bold text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">Precio</th>
                                <th className="px-4 py-3 font-bold text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">Valor venta</th>
                                <th className="px-4 py-3 font-bold text-gray-500 uppercase tracking-wider text-center whitespace-nowrap">Acciones</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                            {sortedProductos.map(p => {
                                const stock = Number(p.stock_actual) || 0;
                                const costo = Number(p.costo) || 0;
                                const precioRegular = Number(p.precio) || 0;
                                const precioOferta = obtenerPrecioOferta(p);
                                const precio = obtenerPrecioVenta(p);
                                const esFabricadoSinCosto =
                                    (p.origen === 'PRODUCCION' || p.origen === 'INV_TALLER') && costo === 0;
                                const estadoWeb = getEstadoWeb(p);

                                return (
                                    <tr key={p.id} className="hover:bg-gray-50 transition-colors">
                                        <td className="px-4 py-3 font-mono font-bold text-gray-700 whitespace-nowrap">
                                            {p.codigo_usuario}
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="font-semibold text-gray-800">{p.nombre}</div>
                                            {p.categoria && (
                                                <div className="text-[10px] text-gray-400 uppercase tracking-wide mt-0.5">{p.categoria}</div>
                                            )}
                                            <div className="mt-1">
                                                <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide border ${estadoWeb.cls}`}>
                                                    {estadoWeb.enWeb && <FaGlobe size={7} />}
                                                    {estadoWeb.label}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            {p.material ? (
                                                <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                                                    {p.material}
                                                </span>
                                            ) : (
                                                <span className="text-gray-300">—</span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-center font-black text-teal-600 whitespace-nowrap">
                                            {stock}
                                        </td>

                                        {/* ── Costo unitario con alerta si es fabricado sin costo ── */}
                                        <td className="px-4 py-3 text-right whitespace-nowrap">
                                            {esFabricadoSinCosto ? (
                                                <div className="flex flex-col items-end gap-0.5">
                                                    <span className="text-gray-400">S/ 0.00</span>
                                                    <span className="inline-flex items-center gap-1 text-[9px] font-bold text-amber-600 bg-amber-50 border border-amber-100 px-1.5 py-0.5 rounded-full leading-none">
                                                        ⚠ sin costo
                                                    </span>
                                                </div>
                                            ) : (
                                                <span className="text-gray-500">{fmt(costo)}</span>
                                            )}
                                        </td>

                                        <td className="px-4 py-3 text-right font-semibold text-amber-700 whitespace-nowrap">
                                            {fmt(stock * costo)}
                                        </td>
                                        <td className="px-4 py-3 text-right whitespace-nowrap">
                                            {precio > 0 ? (
                                                <button
                                                    onClick={() => abrirPrecio(p)}
                                                    className="inline-flex flex-col items-end gap-0.5 text-right hover:text-blue-600 transition group"
                                                    title="Editar precio de venta y oferta"
                                                >
                                                    {precioOferta > 0 ? (
                                                        <>
                                                            <span className="flex items-center gap-1 font-bold text-rose-600">
                                                                {fmt(precioOferta)}
                                                                <span className="text-[8px] font-bold uppercase bg-rose-50 border border-rose-200 text-rose-600 px-1 py-0.5 rounded leading-none">Oferta</span>
                                                            </span>
                                                            <span className="text-[10px] text-gray-400 line-through">{fmt(precioRegular)}</span>
                                                        </>
                                                    ) : (
                                                        <span className="text-gray-600 group-hover:text-blue-600 underline decoration-dotted underline-offset-2">
                                                            {fmt(precio)}
                                                        </span>
                                                    )}
                                                </button>
                                            ) : (
                                                <button
                                                    onClick={() => abrirPrecio(p)}
                                                    className="inline-flex items-center gap-1 text-[9px] font-bold text-red-600 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded-full leading-none hover:bg-red-100 transition"
                                                    title="Definir precio de venta"
                                                >
                                                    ⚠ SIN PRECIO
                                                </button>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-right font-semibold text-green-700 whitespace-nowrap">
                                            {fmt(stock * precio)}
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap text-center">
                                            <button
                                                onClick={() => setMenuProducto(p)}
                                                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 text-[10px] font-bold transition"
                                                title="Ver acciones del producto"
                                                aria-label={`Acciones de ${p.nombre}`}
                                            >
                                                ⋮ Acciones
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>

                        {/* Fila de totales */}
                        {sortedProductos.length > 0 && (
                            <tfoot className="bg-gray-50 border-t-2 border-gray-200">
                                <tr>
                                    <td colSpan={4} className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">
                                        Totales · {resumen.productos} productos · {resumen.unidades.toLocaleString('es-PE')} unidades
                                    </td>
                                    <td className="px-4 py-3" />
                                    <td className="px-4 py-3 text-right font-black text-amber-700 whitespace-nowrap">
                                        {fmt(resumen.totalCosto)}
                                    </td>
                                    <td className="px-4 py-3" />
                                    <td className="px-4 py-3 text-right font-black text-green-700 whitespace-nowrap">
                                        {fmt(resumen.totalVenta)}
                                    </td>
                                    <td />
                                </tr>

                                {/* ── Alerta en pie de tabla si hay fabricados sin costo ── */}
                                {sinCosto > 0 && (
                                    <tr>
                                        <td colSpan={9} className="px-4 pb-3">
                                            <div className="flex items-center gap-2 text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
                                                ⚠ {sinCosto} {sinCosto === 1 ? 'producto fabricado sin costo registrado' : 'productos fabricados sin costo registrado'} — el reporte financiero puede estar incompleto.
                                            </div>
                                        </td>
                                    </tr>
                                )}
                            </tfoot>
                        )}
                    </table>

                    {!loading && sortedProductos.length === 0 && (
                        <div className="text-center py-16 text-gray-400">
                            <FaBox className="mx-auto text-3xl mb-3 opacity-30" />
                            <p className="text-sm">No hay productos con stock disponible</p>
                        </div>
                    )}
                </div>
            </div>

            {showStockIngressModal && (
                <StockIngressModal
                    item={selectedPendiente}
                    onSuccess={handleIngresarSuccess}
                    onCancel={() => setShowStockIngressModal(false)}
                />
            )}

            {productoAjuste && (
                <AjusteStockModal
                    producto={productoAjuste}
                    onClose={() => setProductoAjuste(null)}
                    onDone={loadData}
                />
            )}

            {productoHistorial && (
                <HistorialMovimientosModal
                    producto={productoHistorial}
                    onClose={() => setProductoHistorial(null)}
                />
            )}

            <EnviarWebModal
                producto={productoParaWeb}
                onClose={() => setProductoParaWeb(null)}
                onEnviado={loadData}
            />

            <ConfirmModal
                isOpen={confirmModal.isOpen}
                onClose={() => setConfirmModal({ ...confirmModal, isOpen: false })}
                onConfirm={confirmModal.onConfirm}
                title={confirmModal.title}
                message={confirmModal.message}
            />

            {/* Menú de acciones del producto (mismo patrón que Pedidos) */}
            {menuProducto && (
                <div
                    className="fixed inset-0 z-[130] bg-black/40 flex items-end sm:items-center justify-center"
                    onClick={() => setMenuProducto(null)}
                >
                    <div
                        className="w-full sm:max-w-sm bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[80vh] flex flex-col overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="sm:hidden w-10 h-1 bg-gray-200 rounded-full mx-auto mt-2.5" />
                        <div className="px-4 py-3 border-b border-gray-100 flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="text-sm font-bold text-gray-900 truncate">{menuProducto.nombre}</p>
                                <p className="text-[10px] text-gray-400 font-mono">
                                    {menuProducto.codigo_usuario} · stock {Number(menuProducto.stock_actual) || 0}
                                </p>
                            </div>
                            <button
                                onClick={() => setMenuProducto(null)}
                                className="p-1.5 -mr-1.5 text-gray-400 hover:text-gray-600"
                                aria-label="Cerrar menú"
                            >
                                ✕
                            </button>
                        </div>
                        <div className="p-2 overflow-y-auto">
                            {accionesProducto(menuProducto).map((accion) => (
                                <button
                                    key={accion.id}
                                    onClick={() => abrirAccion(menuProducto, accion.id)}
                                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left text-sm font-medium transition-colors ${
                                        accion.danger ? 'text-red-600 hover:bg-red-50' : 'text-gray-700 hover:bg-gray-50'
                                    }`}
                                >
                                    <accion.Icon className={accion.danger ? 'text-red-500' : accion.color} size={14} />
                                    {accion.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* Edición rápida de precio de venta */}
            {precioEditando && (
                <div
                    className="fixed inset-0 z-[140] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
                    onClick={() => { if (!guardandoPrecio) cerrarPrecio(); }}
                >
                    <div
                        className="w-full sm:max-w-sm bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="px-4 py-3 border-b border-gray-100 flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Precio de venta</p>
                                <p className="text-sm font-bold text-gray-900 truncate">{precioEditando.nombre}</p>
                                <p className="text-[10px] text-gray-400 font-mono">{precioEditando.codigo_usuario}</p>
                            </div>
                            <button
                                onClick={cerrarPrecio}
                                className="p-1.5 -mr-1.5 text-gray-400 hover:text-gray-600"
                                aria-label="Cerrar"
                                disabled={guardandoPrecio}
                            >
                                ✕
                            </button>
                        </div>
                        <div className="p-4 space-y-3">
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">
                                    Precio venta regular (S/) *
                                </label>
                                <div className="relative">
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">S/</span>
                                    <input
                                        type="number"
                                        inputMode="decimal"
                                        min="0"
                                        step="1"
                                        autoFocus
                                        value={precioInput}
                                        onChange={(e) => setPrecioInput(e.target.value)}
                                        onKeyDown={(e) => { if (e.key === 'Enter') guardarPrecio(); }}
                                        placeholder="Ej: 100"
                                        className="w-full pl-8 pr-3 py-2.5 border border-gray-300 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">
                                    Precio oferta (S/) <span className="font-normal normal-case text-gray-400">opcional</span>
                                </label>
                                <div className="relative">
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">S/</span>
                                    <input
                                        type="number"
                                        inputMode="decimal"
                                        min="0"
                                        step="1"
                                        value={precioOfertaInput}
                                        onChange={(e) => setPrecioOfertaInput(e.target.value)}
                                        onKeyDown={(e) => { if (e.key === 'Enter') guardarPrecio(); }}
                                        placeholder="Sin oferta"
                                        className="w-full pl-8 pr-3 py-2.5 border border-gray-300 rounded-xl text-sm font-bold text-rose-600 outline-none focus:ring-2 focus:ring-rose-400 focus:border-transparent"
                                    />
                                </div>
                                <p className="mt-1 text-[10px] text-gray-400">
                                    Si lo defines, debe ser menor al precio regular. La web y ventas lo usan como precio de oferta (regular tachado).
                                </p>
                            </div>
                            {(() => {
                                const enWeb = Boolean(vinculosPorCodigo[String(precioEditando.codigo_usuario || '').trim().toUpperCase()]);
                                return enWeb ? (
                                    <p className="text-[10px] text-sky-700 bg-sky-50 border border-sky-100 rounded-lg px-2.5 py-1.5">
                                        Pieza vinculada a la web: el cambio se guarda en el inventario y se refleja en la web.
                                    </p>
                                ) : null;
                            })()}
                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={cerrarPrecio}
                                    disabled={guardandoPrecio}
                                    className="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-xs font-bold hover:bg-gray-50 disabled:opacity-50"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    onClick={guardarPrecio}
                                    disabled={guardandoPrecio || !(Number(precioInput) > 0)}
                                    className="flex-1 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    {guardandoPrecio ? 'Guardando...' : 'Guardar precio'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
