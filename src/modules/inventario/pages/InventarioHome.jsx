import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    Package, ShoppingCart, Hammer, BarChart3, FileText,
    ClipboardList, Users, Database, QrCode,
    Receipt, Tag, History, RefreshCw, ChevronDown, ArrowLeft, ExternalLink, Globe
} from 'lucide-react';
import { FaChartLine, FaMoneyBillWave } from 'react-icons/fa';
import { pedidosDB } from '../../../utils/pedidosNeonClient';
import { produccionDB } from '../../../utils/produccionNeonClient';
import { cuentasPorCobrarDB } from '../../../utils/cuentasPorCobrarClient';
import { flushWebSyncPendientes, getConteoPendientesFlujoWeb } from '../../../utils/webSyncClient';

export default function InventarioHome() {
    const navigate = useNavigate();
    const [counts, setCounts] = useState({ pending: 0, production: 0, porIngresar: 0, pendientesWeb: 0, deudasPendientes: 0, deudasVencidas: 0 });
    const [pendingOrders, setPendingOrders] = useState([]);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [isPendingOpen, setIsPendingOpen] = useState(false);
    const [orderToConfirm, setOrderToConfirm] = useState(null);

    useEffect(() => {
        fetchStatus();
        // Fase 8: reintenta envíos web que quedaron pendientes por red.
        flushWebSyncPendientes().catch(() => {});
        const interval = setInterval(fetchStatus, 30000);
        return () => clearInterval(interval);
    }, []);

    const fetchStatus = async () => {
        setIsRefreshing(true);
        try {
            const [pedidos, pendientesInv, pendientesWeb, resumenDeudas] = await Promise.all([
                pedidosDB.getAll(),
                produccionDB.getPendientesInventario(),
                getConteoPendientesFlujoWeb(),
                cuentasPorCobrarDB.getResumen()
            ]);

            const pendingList = pedidos
                .filter(p =>
                    p.estado_pedido !== 'entregado' &&
                    p.estado_produccion !== 'terminado' &&
                    p.estado_produccion !== 'en_proceso' &&
                    p.estado_pedido !== 'cancelado'
                )
                .sort((a, b) => new Date(a.fecha_pedido) - new Date(b.fecha_pedido));

            setPendingOrders(pendingList);

            setCounts({
                pending: pendingList.length,
                production: pedidos.filter(p =>
                    p.estado_produccion === 'en_proceso' &&
                    p.estado_pedido !== 'entregado'
                ).length,
                porIngresar: pendientesInv.length,
                pendientesWeb: Number(pendientesWeb) || 0,
                deudasPendientes: resumenDeudas.totalCuentas,
                deudasVencidas: resumenDeudas.cuentasVencidas
            });
        } catch (error) {
            console.error('Error fetching status:', error);
        } finally {
            setIsRefreshing(false);
        }
    };

    const groups = [
        {
            id: 'logistica',
            title: 'LOGÍSTICA',
            icon: ClipboardList,
            accent: '#F59E0B',
            items: [
                { label: 'PEDIDOS', id: 'pedidos', sub: 'Control de pedidos', path: '/admin/pedidos', icon: ClipboardList, accent: '#F59E0B' },
                { label: 'REPORTE PEDIDOS', sub: 'Análisis e histórico', path: '/admin/reportes', icon: FileText, accent: '#9CA3AF' }
            ]
        },
        {
            id: 'comercial',
            title: 'COMERCIAL',
            icon: ShoppingCart,
            accent: '#3B82F6',
            items: [
                { label: 'VENDER', sub: 'Registrar ventas', path: '/ventas/nueva', icon: ShoppingCart, accent: '#60A5FA' },
                { label: 'REPORTE VENTAS', sub: 'Estadísticas ventas', path: '/ventas/reporte', icon: BarChart3, accent: '#9CA3AF' }
            ]
        },
        {
            id: 'operaciones',
            title: 'PRODUCCIÓN',
            icon: Hammer,
            accent: '#10B981',
            items: [
                { label: 'PRODUCCIÓN', id: 'produccion', sub: 'Gestión del taller', path: '/produccion', icon: Hammer, accent: '#34D399' },
                { label: 'REPORTE PRODUCCIÓN', sub: 'Métricas y costos', path: '/produccion-reporte', icon: BarChart3, accent: '#9CA3AF' }
            ]
        },
        {
            id: 'almacen',
            title: 'ALMACÉN',
            icon: Package,
            accent: '#94A3B8',
            items: [
                { label: 'INVENTARIO', sub: 'Agregar productos', path: '/inventario/nuevo', icon: Package, accent: '#CBD5E1' },
                { label: 'REPORTE INVENTARIO', id: 'reporte_inventario', sub: 'Stock y detalles', path: '/inventario', icon: FileText, accent: '#9CA3AF' }
            ]
        },
        {
            id: 'insumos',
            title: 'MATERIALES',
            icon: Database,
            accent: '#F97316',
            items: [
                { label: 'MATERIALES', sub: 'Stock, compras y consumos', path: '/materiales', icon: Database, accent: '#FB923C' }
            ]
        },
        {
            id: 'finanzas',
            title: 'FINANZAS',
            icon: Receipt,
            accent: '#A855F7',
            items: [
                { label: 'GASTOS', sub: 'Fijos y variables', path: '/gastos', icon: Receipt, accent: '#C084FC' },
                { label: 'CUENTAS POR COBRAR', id: 'deudas', sub: 'Gestión de créditos', path: '/cuentas-por-cobrar', icon: FileText, accent: '#9CA3AF' }
            ]
        }
    ];

    const maestros = [
        { title: 'Clientes', icon: Users, path: '/clientes', accent: '#60A5FA' },
        { title: 'Tipos Prod', icon: Tag, path: '/configuracion/tipos-producto', accent: '#34D399' },
        { title: 'QR Etiquetas', icon: QrCode, path: '/admin/codigos-qr', accent: '#94A3B8' },
        { title: 'Carga Inicial', icon: History, path: '/stock-inicial', accent: '#9CA3AF' }
    ];

    const IndividualCard = ({ item }) => {
        let statusText = null;
        let statusStyle = { color: '#FCD34D', backgroundColor: 'rgba(245, 158, 11, 0.14)', borderColor: 'rgba(245, 158, 11, 0.35)' };

        if (item.id === 'pedidos' && counts.pending > 0) {
            statusText = null;
        } else if (item.id === 'reporte_inventario' && counts.porIngresar > 0) {
            statusText = `${counts.porIngresar} POR INGRESAR`;
        } else if (item.id === 'deudas') {
            if (counts.deudasVencidas > 0) {
                statusText = `${counts.deudasVencidas} VENCIDAS`;
                statusStyle = { color: '#FCA5A5', backgroundColor: 'rgba(239, 68, 68, 0.15)', borderColor: 'rgba(239, 68, 68, 0.4)' };
            } else if (counts.deudasPendientes > 0) {
                statusText = `${counts.deudasPendientes} PENDIENTES`;
                statusStyle = { color: '#93C5FD', backgroundColor: 'rgba(59, 130, 246, 0.15)', borderColor: 'rgba(59, 130, 246, 0.4)' };
            }
        }

        return (
            <Link
                to={item.path}
                className="enigma-dark-tile rounded-xl px-3 py-2.5 flex items-center gap-2.5 transition-all duration-150 active:scale-95 group"
            >
                <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                    style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', border: '1px solid rgba(255, 255, 255, 0.07)' }}
                >
                    <item.icon className="w-4 h-4 transition-transform group-hover:scale-110" style={{ color: item.accent }} strokeWidth={1.75} />
                </div>
                <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-gray-100 group-hover:text-orange-400 uppercase tracking-wide leading-tight truncate">
                        {item.label}
                    </div>
                    {statusText ? (
                        <span
                            className="inline-block mt-1 px-1.5 py-0.5 rounded text-xs font-semibold uppercase tracking-tight border"
                            style={{ ...statusStyle, fontSize: '9px', lineHeight: 1.1 }}
                        >
                            {statusText}
                        </span>
                    ) : (
                        <div className="text-gray-500 truncate leading-tight" style={{ fontSize: '10px', marginTop: '2px' }}>
                            {item.sub}
                        </div>
                    )}
                </div>
            </Link>
        );
    };

    const PendingOrdersList = () => {
        if (pendingOrders.length === 0) return null;

        const calculateDays = (dateStr) => {
            const today = new Date();
            const created = new Date(dateStr);
            const diffTime = Math.abs(today - created);
            return Math.floor(diffTime / (1000 * 60 * 60 * 24));
        };

        const confirmProduction = () => {
            const orderId = orderToConfirm.id_pedido;
            setOrderToConfirm(null);
            setIsPendingOpen(false);
            navigate(`/produccion?pedido=${orderId}`);
        };

        return (
            <div
                className="mt-2.5 rounded-xl overflow-hidden"
                style={{ backgroundColor: '#101013', border: '1px solid #242429' }}
            >
                <button
                    onClick={() => setIsPendingOpen(!isPendingOpen)}
                    className="w-full px-3 py-2 flex justify-between items-center transition-colors hover:bg-gray-900"
                >
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-gray-300 tracking-wider uppercase" style={{ fontSize: '10px' }}>
                            Pedidos pendientes
                        </span>
                        <span
                            className="px-2 py-0.5 rounded-full font-bold"
                            style={{ fontSize: '10px', color: '#FDBA74', backgroundColor: 'rgba(234, 88, 12, 0.2)', border: '1px solid rgba(234, 88, 12, 0.45)' }}
                        >
                            {pendingOrders.length}
                        </span>
                    </div>
                    <ChevronDown className={`w-4 h-4 text-gray-500 transition-transform duration-200 ${isPendingOpen ? 'transform rotate-180' : ''}`} />
                </button>

                {isPendingOpen && (
                    <div className="divide-y divide-gray-800 overflow-y-auto" style={{ maxHeight: '210px', borderTop: '1px solid #202025' }}>
                        {pendingOrders.map((order) => (
                            <div
                                key={order.id_pedido}
                                onClick={() => setOrderToConfirm(order)}
                                className="px-3 py-2 hover:bg-gray-800 cursor-pointer flex items-center justify-between transition-colors"
                            >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1 text-xs">
                                    <span className="text-orange-400 font-semibold whitespace-nowrap">#{order.id_pedido}</span>
                                    <span className="text-gray-200 truncate">{order.nombre_cliente}</span>
                                    <span className="text-gray-500 whitespace-nowrap" style={{ fontSize: '11px' }}>
                                        • {calculateDays(order.fecha_pedido)}d
                                    </span>
                                </div>
                                {order.monto_saldo > 0 && (
                                    <span className="text-xs font-semibold text-red-400 flex-shrink-0 ml-2">
                                        S/ {order.monto_saldo.toFixed(2)}
                                    </span>
                                )}
                            </div>
                        ))}
                    </div>
                )}

                {orderToConfirm && (
                    <div
                        className="fixed inset-0 flex items-center justify-center p-4"
                        style={{ zIndex: 100, backgroundColor: 'rgba(0, 0, 0, 0.72)', backdropFilter: 'blur(4px)' }}
                    >
                        <div
                            className="rounded-2xl shadow-2xl p-5 w-full"
                            style={{ maxWidth: '280px', backgroundColor: '#16161A', border: '1px solid #2E2E35' }}
                        >
                            <div className="flex flex-col items-center gap-3 text-center mb-5">
                                <div
                                    className="w-11 h-11 rounded-full flex items-center justify-center"
                                    style={{ backgroundColor: 'rgba(234, 88, 12, 0.16)', border: '1px solid rgba(234, 88, 12, 0.35)' }}
                                >
                                    <Hammer className="w-5 h-5 text-orange-400" />
                                </div>
                                <div>
                                    <p className="text-sm text-white font-semibold">Iniciar Producción</p>
                                    <p className="text-xs text-gray-400 mt-1">Pedido #{orderToConfirm.id_pedido} · {orderToConfirm.nombre_cliente}</p>
                                </div>
                            </div>
                            <div className="flex gap-2">
                                <button
                                    onClick={() => setOrderToConfirm(null)}
                                    className="flex-1 py-2.5 text-xs font-semibold text-gray-300 rounded-xl transition-colors"
                                    style={{ backgroundColor: '#222228', border: '1px solid #32323A' }}
                                >
                                    Cerrar
                                </button>
                                <button
                                    onClick={confirmProduction}
                                    className="flex-1 py-2.5 text-xs font-bold text-white rounded-xl transition-all active:scale-95"
                                    style={{ backgroundColor: '#EA580C' }}
                                >
                                    Confirmar
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        );
    };

    const logisticaGroup = groups[0];
    const secondaryGroups = groups.slice(1);

    return (
        <div className="min-h-screen text-gray-100 pb-8" style={{ backgroundColor: '#2f2f32ff' }}>
            <style>{`
                .enigma-dark-tile {
                    background-color: #303039ff;
                    border: 1px solid #26262C;
                }
                .enigma-dark-tile:hover {
                    background-color: #1A1A20;
                    border-color: #EA580C;
                    box-shadow: 0 4px 18px rgba(234, 88, 12, 0.12);
                }
                .enigma-dark-tile:active {
                    border-color: #F97316;
                    background-color: #1E1916;
                }
                .enigma-dark-chip {
                    background-color: #131317;
                    border: 1px solid #24242A;
                }
                .enigma-dark-chip:hover {
                    background-color: #1A1A20;
                    border-color: #F97316;
                }
            `}</style>

            {/* Header compacto y opaco (sin superposiciones al hacer scroll) */}
            <header
                className="sticky top-0 z-50"
                style={{ backgroundColor: '#0B0B0D', borderBottom: '1px solid #1E1E24' }}
            >
                <div className="max-w-6xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
                    <Link
                        to="/dashboard-master"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-400 hover:text-white px-2.5 py-1.5 rounded-lg transition-colors"
                        style={{ backgroundColor: '#151519', border: '1px solid #26262C' }}
                    >
                        <ArrowLeft size={13} />
                        <span>Dashboard</span>
                    </Link>

                    <div className="text-center min-w-0">
                        <h1 className="text-sm sm:text-base font-bold text-white tracking-tight leading-none">
                            Enigma ERP
                        </h1>
                        <a
                            href="https://artesaniasenigma.com/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-gray-400 hover:text-orange-400 transition-colors"
                            style={{ fontSize: '10px' }}
                        >
                            <span>artesaniasenigma.com</span>
                            <ExternalLink size={9} />
                        </a>
                    </div>

                    <button
                        onClick={fetchStatus}
                        title="Actualizar estado"
                        className="p-2 rounded-lg text-gray-400 hover:text-orange-400 transition-colors"
                        style={{ backgroundColor: '#151519', border: '1px solid #26262C' }}
                    >
                        <RefreshCw size={14} className={isRefreshing ? 'animate-spin text-orange-400' : ''} />
                    </button>
                </div>
            </header>

            <main className="max-w-6xl mx-auto px-3 sm:px-5 pt-3 space-y-4">
                {/* Aviso: piezas que salieron de producción y faltan publicar en la web */}
                {counts.pendientesWeb > 0 && (
                    <Link
                        to="/admin/productos?flujo=1"
                        className="enigma-dark-tile rounded-xl px-3 py-2.5 flex items-center justify-between gap-3 transition-all active:scale-[0.99]"
                        style={{ borderColor: 'rgba(245, 158, 11, 0.45)' }}
                    >
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div
                                className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                                style={{ backgroundColor: 'rgba(245, 158, 11, 0.16)', border: '1px solid rgba(245, 158, 11, 0.35)' }}
                            >
                                <Globe size={15} style={{ color: '#FBBF24' }} />
                            </div>
                            <div className="min-w-0">
                                <p className="text-xs font-semibold text-gray-100 leading-tight">
                                    Web: {counts.pendientesWeb} {counts.pendientesWeb === 1 ? 'pieza pendiente' : 'piezas pendientes'} de publicar
                                </p>
                                <p className="text-gray-400 truncate" style={{ fontSize: '10px', marginTop: '2px' }}>
                                    Vienen de producción. Toca para subir fotos y publicar.
                                </p>
                            </div>
                        </div>
                        <span
                            className="px-2 py-0.5 rounded-full font-bold flex-shrink-0"
                            style={{ fontSize: '10px', color: '#FDE68A', backgroundColor: 'rgba(245, 158, 11, 0.2)', border: '1px solid rgba(245, 158, 11, 0.45)' }}
                        >
                            {counts.pendientesWeb}
                        </span>
                    </Link>
                )}

                {/* Bloque Principal: Logística + Pedidos Pendientes */}
                <section
                    className="rounded-2xl p-3"
                    style={{ backgroundColor: '#111115', border: '1px solid #25252C' }}
                >
                    <h2 className="text-xs font-semibold text-gray-300 uppercase flex items-center gap-1.5 mb-2.5" style={{ fontSize: '10px', letterSpacing: '0.18em' }}>
                        <logisticaGroup.icon size={13} style={{ color: logisticaGroup.accent }} />
                        <span>{logisticaGroup.title}</span>
                    </h2>
                    <div className="grid grid-cols-2 gap-2.5">
                        {logisticaGroup.items.map((item, idx) => (
                            <IndividualCard key={idx} item={item} />
                        ))}
                    </div>
                    <PendingOrdersList />
                </section>

                {/* Módulos Operativos Compactos (1 col en móvil, 2-3 cols en desktop) */}
                <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {secondaryGroups.map((group) => (
                        <div
                            key={group.id}
                            className="rounded-2xl p-3"
                            style={{ backgroundColor: '#101014', border: '1px solid #1E1E24' }}
                        >
                            <h2 className="font-semibold text-gray-400 uppercase flex items-center gap-1.5 mb-2" style={{ fontSize: '10px', letterSpacing: '0.16em' }}>
                                <group.icon size={12} style={{ color: group.accent }} />
                                <span>{group.title}</span>
                            </h2>
                            <div className={`grid gap-2 ${group.items.length === 1 ? 'grid-cols-1' : 'grid-cols-2 md:grid-cols-1 xl:grid-cols-2'}`}>
                                {group.items.map((item, idx) => (
                                    <IndividualCard key={idx} item={item} />
                                ))}
                            </div>
                        </div>
                    ))}
                </section>

                {/* Finanzas Avanzadas (Compacto 3 columnas) */}
                <section>
                    <h2 className="font-semibold text-gray-400 uppercase flex items-center gap-1.5 mb-2 px-1" style={{ fontSize: '10px', letterSpacing: '0.16em' }}>
                        <FaChartLine style={{ color: '#818CF8' }} />
                        <span>Finanzas Avanzadas</span>
                    </h2>
                    <div className="grid grid-cols-3 gap-2 sm:gap-3">
                        <Link
                            to="/dashboard"
                            className="enigma-dark-tile rounded-xl p-2.5 sm:p-3 flex flex-col items-center justify-center gap-1 text-center transition-all active:scale-95"
                            style={{ borderTop: '2px solid #6366F1' }}
                        >
                            <FaChartLine className="text-lg sm:text-xl" style={{ color: '#818CF8' }} />
                            <span className="font-bold text-gray-100 uppercase tracking-wide" style={{ fontSize: '10px' }}>Dashboard</span>
                            <span className="text-gray-500 hidden sm:block uppercase" style={{ fontSize: '9px' }}>Rentabilidad Real</span>
                        </Link>

                        <Link
                            to="/deudas"
                            className="enigma-dark-tile rounded-xl p-2.5 sm:p-3 flex flex-col items-center justify-center gap-1 text-center transition-all active:scale-95"
                            style={{ borderTop: '2px solid #EF4444' }}
                        >
                            <FaMoneyBillWave className="text-lg sm:text-xl" style={{ color: '#F87171' }} />
                            <span className="font-bold text-gray-100 uppercase tracking-wide" style={{ fontSize: '10px' }}>Deudas</span>
                            <span className="text-gray-500 hidden sm:block uppercase" style={{ fontSize: '9px' }}>Gestión Créditos</span>
                        </Link>

                        <Link
                            to="/ventas/popularidad"
                            className="enigma-dark-tile rounded-xl p-2.5 sm:p-3 flex flex-col items-center justify-center gap-1 text-center transition-all active:scale-95"
                            style={{ borderTop: '2px solid #F59E0B' }}
                        >
                            <span className="text-base sm:text-lg leading-none">⭐</span>
                            <span className="font-bold text-gray-100 uppercase tracking-wide" style={{ fontSize: '10px' }}>Popularidad</span>
                            <span className="text-gray-500 hidden sm:block uppercase" style={{ fontSize: '9px' }}>Producto Estrella</span>
                        </Link>
                    </div>
                </section>

                {/* Datos Maestros Compactos */}
                <section className="pt-2">
                    <div className="flex items-center gap-2 mb-2 px-1">
                        <span className="font-bold text-gray-500 uppercase whitespace-nowrap" style={{ fontSize: '10px', letterSpacing: '0.2em' }}>
                            Datos Maestros
                        </span>
                        <div className="flex-1" style={{ height: '1px', backgroundColor: '#1E1E24' }} />
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                        {maestros.map((item, idx) => (
                            <Link
                                key={idx}
                                to={item.path}
                                className="enigma-dark-chip group flex flex-col sm:flex-row items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl transition-all active:scale-95"
                            >
                                <item.icon className="w-4 h-4 flex-shrink-0 transition-transform group-hover:scale-110" style={{ color: item.accent }} />
                                <span className="font-semibold text-gray-300 group-hover:text-white uppercase tracking-wide text-center truncate" style={{ fontSize: '10px' }}>
                                    {item.title}
                                </span>
                            </Link>
                        ))}
                    </div>
                </section>
            </main>
        </div>
    );
}