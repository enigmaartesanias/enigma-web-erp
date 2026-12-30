import React, { useEffect, useMemo, useState } from 'react';
import { pedidosDB } from '../utils/pedidosNeonClient';
import { Link } from 'react-router-dom';
import {
    FaArrowLeft, FaChartLine, FaMoneyBillWave, FaExclamationCircle,
    FaHammer, FaCheckCircle, FaTruck, FaTag, FaTrash, FaEye, FaSearch,
    FaChevronRight
} from 'react-icons/fa';
import { Toaster } from 'react-hot-toast';
import NotaPedido from './pedidos/NotaPedido';
import { TOLERANCIA_SALDO, formatLocalDate } from '../utils/pedidosUtils';
import { toDateInputValue } from '../utils/dateUtils';

const PAGE_SIZE = 20;
const ANIO = new Date().getFullYear();

const TABS = [
    { id: 'porProducir', label: 'Por producir', Icon: FaHammer, color: 'text-purple-600' },
    { id: 'listos', label: 'Listos', Icon: FaCheckCircle, color: 'text-green-600' },
    { id: 'entregados', label: 'Entregados', Icon: FaTruck, color: 'text-slate-600' }
];

const titulo = (valor) => (valor || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/(^|\s)\S/g, (letra) => letra.toUpperCase());

const dinero = (valor) => `S/ ${(Number(valor) || 0).toFixed(2)}`;

const esEntregado = (pedido) => pedido.estado_pedido === 'entregado';
// `cancelado` en la BD significa "pedido cerrado", no anulado: no se excluye.
const esCancelado = (pedido) => pedido.estado_pedido === 'cancelado';
const estaListo = (pedido) => !esEntregado(pedido) && pedido.estado_produccion === 'terminado';
const estaPorProducir = (pedido) => !esEntregado(pedido) && !esCancelado(pedido) && pedido.estado_produccion !== 'terminado';

// Fecha con la que el pedido entra al reporte: entrega si está cerrado, si no la de creación.
const fechaDePedido = (pedido) => toDateInputValue(
    esEntregado(pedido) && pedido.fecha_entrega ? pedido.fecha_entrega : pedido.fecha_pedido
);

const fechaVisible = (pedido) => formatLocalDate(
    esEntregado(pedido) && pedido.fecha_entrega ? pedido.fecha_entrega : pedido.fecha_pedido
) || '-';

const ReportePedidos = () => {
    const [pedidos, setPedidos] = useState([]);
    const [cargando, setCargando] = useState(true);

    // Rango del año en curso: el 1 de enero salta solo al año nuevo.
    const [fechaInicio, setFechaInicio] = useState(`${ANIO}-01-01`);
    const [fechaFin, setFechaFin] = useState(`${ANIO}-12-31`);
    const [anioSeleccionado, setAnioSeleccionado] = useState(String(ANIO));

    const [busqueda, setBusqueda] = useState('');
    const [tipo, setTipo] = useState('');
    const [metal, setMetal] = useState('');

    const [activeTab, setActiveTab] = useState('porProducir');
    const [page, setPage] = useState(1);
    const [expandidos, setExpandidos] = useState([]);

    const [selectedPedido, setSelectedPedido] = useState(null);

    useEffect(() => {
        let activo = true;
        (async () => {
            try {
                const data = await pedidosDB.getAll();
                if (activo) setPedidos(data || []);
            } finally {
                if (activo) setCargando(false);
            }
        })();
        return () => { activo = false; };
    }, []);

    const aniosDisponibles = useMemo(() => {
        const set = new Set(pedidos.map((p) => (fechaDePedido(p) || '').slice(0, 4)).filter(Boolean));
        set.add(String(ANIO));
        return [...set].sort((a, b) => b.localeCompare(a));
    }, [pedidos]);

    const cambiarAnio = (anio) => {
        setAnioSeleccionado(anio);
        if (anio) {
            setFechaInicio(`${anio}-01-01`);
            setFechaFin(`${anio}-12-31`);
        }
    };

    // Pedidos del rango de fechas (los cancelados no cuentan).
    const delRango = useMemo(() => pedidos.filter((pedido) => {
        if (esCancelado(pedido)) return false;
        const fecha = fechaDePedido(pedido);
        if (!fecha) return false;
        return fecha >= fechaInicio && fecha <= fechaFin;
    }), [pedidos, fechaInicio, fechaFin]);

    // Tipos y metales reales de los datos, para que el filtro coincida con el terminal.
    const opciones = useMemo(() => {
        const tipos = new Map();
        const metales = new Map();
        delRango.forEach((pedido) => (pedido.detalles_pedido || []).forEach((detalle) => {
            const valorTipo = (detalle.tipo_producto || '').trim();
            const valorMetal = (detalle.metal || '').trim();
            if (valorTipo && !tipos.has(valorTipo.toLowerCase())) tipos.set(valorTipo.toLowerCase(), titulo(valorTipo));
            if (valorMetal && !metales.has(valorMetal.toLowerCase())) metales.set(valorMetal.toLowerCase(), titulo(valorMetal));
        }));
        const ordenar = (a, b) => a[1].localeCompare(b[1], 'es');
        return {
            tipos: [...tipos.entries()].sort(ordenar),
            metales: [...metales.entries()].sort(ordenar)
        };
    }, [delRango]);

    // Tarjetas del periodo (año/rango completo, sin pestañas ni búsqueda).
    const stats = useMemo(() => delRango.reduce((acc, pedido) => {
        const total = Number(pedido.precio_total) || 0;
        const saldo = Number(pedido.monto_saldo) || 0;
        const envio = Number(pedido.envio_cobrado_al_cliente) || 0;
        acc.vendido += total;
        acc.cobrado += Math.max(0, total - saldo);
        acc.porCobrar += saldo > TOLERANCIA_SALDO ? saldo : 0;
        acc.netas += Math.max(0, total - envio);
        return acc;
    }, { vendido: 0, cobrado: 0, porCobrar: 0, netas: 0 }), [delRango]);

    const counts = useMemo(() => ({
        porProducir: delRango.filter(estaPorProducir).length,
        listos: delRango.filter(estaListo).length,
        entregados: delRango.filter(esEntregado).length
    }), [delRango]);

    // Pedidos visibles: pestaña + búsqueda + tipo/metal, ordenados del más reciente al más antiguo.
    const lista = useMemo(() => {
        const porTab = delRango.filter((pedido) => {
            if (activeTab === 'porProducir') return estaPorProducir(pedido);
            if (activeTab === 'listos') return estaListo(pedido);
            return esEntregado(pedido);
        });

        const termino = busqueda.trim().toLowerCase();
        return porTab.filter((pedido) => {
            if (termino) {
                const coincideCliente = (pedido.nombre_cliente || '').toLowerCase().includes(termino);
                const coincideProducto = (pedido.detalles_pedido || []).some((detalle) =>
                    (detalle.nombre_producto || '').toLowerCase().includes(termino)
                    || (detalle.tipo_producto || '').toLowerCase().includes(termino)
                    || (detalle.metal || '').toLowerCase().includes(termino)
                );
                if (!coincideCliente && !coincideProducto) return false;
            }

            if (tipo || metal) {
                const coincide = (pedido.detalles_pedido || []).some((detalle) =>
                    (!tipo || (detalle.tipo_producto || '').trim().toLowerCase() === tipo)
                    && (!metal || (detalle.metal || '').trim().toLowerCase() === metal)
                );
                if (!coincide) return false;
            }

            return true;
        }).sort((a, b) => (fechaDePedido(b) || '').localeCompare(fechaDePedido(a) || ''));
    }, [delRango, activeTab, busqueda, tipo, metal]);

    const resultado = useMemo(() => lista.reduce((acc, pedido) => {
        const total = Number(pedido.precio_total) || 0;
        const saldo = Number(pedido.monto_saldo) || 0;
        acc.vendido += total;
        acc.porCobrar += saldo > TOLERANCIA_SALDO ? saldo : 0;
        return acc;
    }, { vendido: 0, porCobrar: 0 }), [lista]);

    const totalPaginas = Math.max(1, Math.ceil(lista.length / PAGE_SIZE));
    const paginaActual = Math.min(page, totalPaginas);
    const visibles = useMemo(
        () => lista.slice((paginaActual - 1) * PAGE_SIZE, paginaActual * PAGE_SIZE),
        [lista, paginaActual]
    );

    useEffect(() => {
        setPage(1);
        setExpandidos([]);
    }, [activeTab, busqueda, tipo, metal, fechaInicio, fechaFin]);

    const toggleExpandido = (id) => {
        setExpandidos((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
    };

    const limpiarFiltros = () => {
        setFechaInicio(`${ANIO}-01-01`);
        setFechaFin(`${ANIO}-12-31`);
        setAnioSeleccionado(String(ANIO));
        setBusqueda('');
        setTipo('');
        setMetal('');
    };

    const hayFiltros = Boolean(busqueda || tipo || metal
        || fechaInicio !== `${ANIO}-01-01` || fechaFin !== `${ANIO}-12-31`);

    const inicioPagina = lista.length === 0 ? 0 : (paginaActual - 1) * PAGE_SIZE + 1;
    const finPagina = Math.min(paginaActual * PAGE_SIZE, lista.length);

    return (
        <div className="bg-gray-100 min-h-screen p-3 sm:p-6">
            <div className="max-w-7xl mx-auto">
                <div className="flex items-center mb-4 sm:mb-6 pt-2 md:pt-6">
                    <Link to="/inventario-home" className="text-gray-500 hover:text-gray-900 transition-colors">
                        <FaArrowLeft size={18} />
                    </Link>
                    <div className="ml-3">
                        <h1 className="text-lg font-bold text-gray-800">Resumen de Pedidos y Métricas</h1>
                        <p className="text-xs text-gray-500">Periodo {anioSeleccionado || `${fechaInicio} a ${fechaFin}`}</p>
                    </div>
                </div>

                {/* TARJETAS DEL PERIODO */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                    <div className="bg-white px-4 py-3 rounded-xl shadow-sm border-b-4 border-blue-500" title="Total facturado en el periodo">
                        <div className="flex justify-between items-start">
                            <div>
                                <p className="text-xs text-gray-500 uppercase font-bold tracking-wider">Vendido</p>
                                <h3 className="text-base md:text-lg font-bold text-gray-800 mt-1">{dinero(stats.vendido)}</h3>
                            </div>
                            <div className="p-1.5 bg-blue-50 text-blue-600 rounded-lg">
                                <FaChartLine size={16} />
                            </div>
                        </div>
                    </div>

                    <div className="bg-white px-4 py-3 rounded-xl shadow-sm border-b-4 border-emerald-500" title="Total ingresado: incluye adelantos y abonos parciales">
                        <div className="flex justify-between items-start">
                            <div>
                                <p className="text-xs text-gray-500 uppercase font-bold tracking-wider">Cobrado</p>
                                <h3 className="text-base md:text-lg font-bold text-gray-800 mt-1">{dinero(stats.cobrado)}</h3>
                            </div>
                            <div className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg">
                                <FaMoneyBillWave size={16} />
                            </div>
                        </div>
                    </div>

                    <div className="bg-white px-4 py-3 rounded-xl shadow-sm border-b-4 border-red-500" title="Saldo pendiente de cobro">
                        <div className="flex justify-between items-start">
                            <div>
                                <p className="text-xs text-gray-500 uppercase font-bold tracking-wider">Por cobrar</p>
                                <h3 className="text-base md:text-lg font-bold text-gray-800 mt-1">{dinero(stats.porCobrar)}</h3>
                            </div>
                            <div className="p-1.5 bg-red-50 text-red-600 rounded-lg">
                                <FaExclamationCircle size={16} />
                            </div>
                        </div>
                    </div>

                    <div className="bg-white px-4 py-3 rounded-xl shadow-sm border-b-4 border-slate-500" title="Ventas sin envío">
                        <div className="flex justify-between items-start">
                            <div>
                                <p className="text-xs text-gray-500 uppercase font-bold tracking-wider">Ventas Netas</p>
                                <h3 className="text-base md:text-lg font-bold text-gray-800 mt-1">{dinero(stats.netas)}</h3>
                            </div>
                            <div className="p-1.5 bg-slate-100 text-slate-600 rounded-lg">
                                <FaTag size={16} />
                            </div>
                        </div>
                    </div>
                </div>

                {/* FILTROS */}
                <div className="w-full flex flex-col lg:flex-row lg:items-center gap-3 bg-white p-3 rounded-lg shadow-sm mb-3">
                    <div className="flex items-center gap-2 flex-wrap">
                        <select
                            aria-label="Año"
                            value={anioSeleccionado}
                            onChange={(e) => cambiarAnio(e.target.value)}
                            className="border-gray-300 rounded-md text-xs py-1.5 px-2 border bg-white font-semibold text-gray-700"
                        >
                            {anioSeleccionado === '' && <option value="">Personalizado</option>}
                            {aniosDisponibles.map((anio) => (
                                <option key={anio} value={anio}>{anio}</option>
                            ))}
                        </select>
                        <span className="text-xs text-gray-500 font-medium">Del</span>
                        <input
                            type="date"
                            value={fechaInicio}
                            onChange={(e) => { setFechaInicio(e.target.value); setAnioSeleccionado(''); }}
                            className="border-gray-300 rounded-md text-xs py-1.5 px-2 focus:ring-blue-500 focus:border-blue-500 border"
                        />
                        <span className="text-xs text-gray-500 font-medium">Al</span>
                        <input
                            type="date"
                            value={fechaFin}
                            onChange={(e) => { setFechaFin(e.target.value); setAnioSeleccionado(''); }}
                            className="border-gray-300 rounded-md text-xs py-1.5 px-2 focus:ring-blue-500 focus:border-blue-500 border"
                        />
                    </div>

                    <div className="flex-1 relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                            <FaSearch className="text-gray-400" size={12} />
                        </div>
                        <input
                            type="text"
                            placeholder="Buscar cliente o producto..."
                            value={busqueda}
                            onChange={(e) => setBusqueda(e.target.value)}
                            className="block w-full pl-8 pr-3 py-1.5 border border-gray-300 rounded-md text-xs focus:ring-blue-500 focus:border-blue-500"
                        />
                    </div>

                    <div className="flex items-center gap-2">
                        <select
                            value={tipo}
                            onChange={(e) => setTipo(e.target.value)}
                            className="border-gray-300 rounded-md text-xs py-1.5 px-2 border bg-white"
                        >
                            <option value="">Tipo: todos</option>
                            {opciones.tipos.map(([valor, label]) => (
                                <option key={valor} value={valor}>{label}</option>
                            ))}
                        </select>
                        <select
                            value={metal}
                            onChange={(e) => setMetal(e.target.value)}
                            className="border-gray-300 rounded-md text-xs py-1.5 px-2 border bg-white"
                        >
                            <option value="">Metal: todos</option>
                            {opciones.metales.map(([valor, label]) => (
                                <option key={valor} value={valor}>{label}</option>
                            ))}
                        </select>
                        <button
                            type="button"
                            onClick={limpiarFiltros}
                            disabled={!hayFiltros}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors bg-white border-gray-300 text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                            title="Limpiar filtros"
                        >
                            <FaTrash size={10} /> Limpiar
                        </button>
                    </div>
                </div>

                {/* PESTAÑAS */}
                <nav className="flex flex-wrap gap-2 mb-3">
                    {TABS.map((tab) => {
                        const activo = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold border transition-colors ${activo
                                    ? 'bg-white border-gray-300 text-gray-900 shadow-sm'
                                    : 'bg-transparent border-transparent text-gray-500 hover:text-gray-800'}`}
                            >
                                <tab.Icon className={activo ? tab.color : 'text-gray-400'} size={13} />
                                <span>{tab.label}</span>
                                <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${activo ? 'bg-gray-900 text-white' : 'bg-gray-200 text-gray-600'}`}>
                                    {counts[tab.id]}
                                </span>
                            </button>
                        );
                    })}
                </nav>

                {/* RESULTADO DEL FILTRO */}
                <div className="bg-white rounded-lg px-4 py-2 shadow-sm border border-gray-100 mb-3 text-xs text-gray-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-semibold text-gray-700">
                        {lista.length} pedido{lista.length === 1 ? '' : 's'}
                    </span>
                    <span>Vendido {dinero(resultado.vendido)}</span>
                    <span>Por cobrar {dinero(resultado.porCobrar)}</span>
                </div>

                {/* TABLA */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="bg-gray-50 border-b border-gray-100">
                                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Cliente</th>
                                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Producto</th>
                                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Fecha</th>
                                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">Total</th>
                                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">Saldo</th>
                                    <th className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">Ver</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {cargando ? (
                                    <tr>
                                        <td colSpan={6} className="px-6 py-12 text-center text-gray-400 text-sm">
                                            Cargando pedidos...
                                        </td>
                                    </tr>
                                ) : visibles.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="px-6 py-12 text-center text-gray-400 text-sm">
                                            No hay pedidos en este grupo con los filtros actuales.
                                        </td>
                                    </tr>
                                ) : visibles.map((pedido) => {
                                    const detalles = pedido.detalles_pedido || [];
                                    const pendientes = pedido.detalles_pendientes || [];
                                    const totalPiezas = detalles.reduce((acc, detalle) => acc + (parseInt(detalle.cantidad) || 0), 0);
                                    const piezasPendientes = pendientes.reduce((acc, detalle) => acc + (parseInt(detalle.cantidad) || 0), 0);
                                    const idsPendientes = new Set(pendientes.map((detalle) => String(detalle.id_detalle)));
                                    const abierto = expandidos.includes(pedido.id_pedido);
                                    const saldo = Number(pedido.monto_saldo) || 0;

                                    return (
                                        <React.Fragment key={pedido.id_pedido}>
                                            <tr className="hover:bg-gray-50 transition-colors">
                                                <td className="px-4 py-3">
                                                    <div className="text-sm font-medium text-gray-900">{pedido.nombre_cliente}</div>
                                                    <div className="text-xs text-gray-400">#{String(pedido.id_pedido).padStart(3, '0')}</div>
                                                </td>

                                                <td className="px-4 py-3">
                                                    <div className="flex items-center gap-2 whitespace-nowrap">
                                                        <span className="text-sm text-gray-700">
                                                            {totalPiezas} {totalPiezas === 1 ? 'pieza' : 'piezas'}
                                                        </span>
                                                        {activeTab === 'porProducir' && pendientes.length > 0 && (
                                                            <span className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                                                                {piezasPendientes} por producir
                                                            </span>
                                                        )}
                                                        {detalles.length > 0 && (
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleExpandido(pedido.id_pedido)}
                                                                className="text-gray-400 hover:text-gray-700 p-0.5"
                                                                title={abierto ? 'Ocultar productos' : 'Ver productos'}
                                                                aria-label={abierto ? 'Ocultar productos' : 'Ver productos'}
                                                            >
                                                                <FaChevronRight size={10} className={`transition-transform ${abierto ? 'rotate-90' : ''}`} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>

                                                <td className="px-4 py-3 text-sm text-gray-500 whitespace-nowrap">{fechaVisible(pedido)}</td>

                                                <td className="px-4 py-3 text-sm font-semibold text-gray-800 text-right whitespace-nowrap">
                                                    {dinero(pedido.precio_total)}
                                                </td>

                                                <td className={`px-4 py-3 text-sm font-bold text-right whitespace-nowrap ${saldo > TOLERANCIA_SALDO ? 'text-red-600' : 'text-green-600'}`}>
                                                    {dinero(saldo > TOLERANCIA_SALDO ? saldo : 0)}
                                                </td>

                                                <td className="px-4 py-3 text-center whitespace-nowrap">
                                                    <button
                                                        type="button"
                                                        onClick={() => setSelectedPedido(pedido)}
                                                        className="text-blue-600 hover:text-blue-800 transition-colors bg-blue-50 p-1.5 rounded"
                                                        title="Ver nota del pedido"
                                                        aria-label="Ver nota del pedido"
                                                    >
                                                        <FaEye className="h-4 w-4" />
                                                    </button>
                                                </td>
                                            </tr>

                                            {abierto && detalles.length > 0 && (
                                                <tr className="bg-gray-50">
                                                    <td colSpan={6} className="px-4 md:px-8 py-3">
                                                        <div className="divide-y divide-gray-200">
                                                            {detalles.map((detalle, index) => {
                                                                const producido = !idsPendientes.has(String(detalle.id_detalle));
                                                                return (
                                                                    <div
                                                                        key={detalle.id_detalle || index}
                                                                        className="flex items-center justify-between gap-3 py-1.5"
                                                                    >
                                                                        <span className="text-sm text-gray-700">
                                                                            {detalle.nombre_producto || `${detalle.tipo_producto || 'Producto'} ${detalle.metal || ''}`.trim()}
                                                                        </span>
                                                                        <div className="flex items-center gap-3 whitespace-nowrap">
                                                                            {activeTab === 'porProducir' && (
                                                                                <span className={`text-xs font-semibold ${producido ? 'text-green-600' : 'text-amber-600'}`}>
                                                                                    ● {producido ? 'Producido' : 'Pendiente'}
                                                                                </span>
                                                                            )}
                                                                            <span className="text-xs font-bold text-gray-500">x{parseInt(detalle.cantidad) || 0}</span>
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </React.Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* PAGINACIÓN */}
                    <div className="bg-gray-50 px-4 py-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-gray-500">
                            {lista.length === 0
                                ? 'Sin resultados'
                                : `Mostrando ${inicioPagina}-${finPagina} de ${lista.length}`}
                        </span>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setPage(paginaActual - 1)}
                                disabled={paginaActual <= 1}
                                className="px-3 py-1.5 rounded-md text-xs font-semibold border bg-white border-gray-300 text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                Anterior
                            </button>
                            <span className="text-xs font-semibold text-gray-600">{paginaActual} / {totalPaginas}</span>
                            <button
                                type="button"
                                onClick={() => setPage(paginaActual + 1)}
                                disabled={paginaActual >= totalPaginas}
                                className="px-3 py-1.5 rounded-md text-xs font-semibold border bg-white border-gray-300 text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                Siguiente
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* MODAL DE DETALLE */}
            <NotaPedido
                isOpen={Boolean(selectedPedido)}
                pedido={selectedPedido}
                onClose={() => setSelectedPedido(null)}
            />

            <Toaster position="top-right" />
        </div>
    );
};

export default ReportePedidos;
