import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    FaArrowLeft, FaPlus, FaTrash, FaSave, FaEdit, FaTimes,
    FaBoxOpen, FaHistory, FaTags, FaChartBar, FaBalanceScale
} from 'react-icons/fa';
import toast, { Toaster } from 'react-hot-toast';
import { materialesDB } from '../../../utils/materialesNeonClient';
import { getLocalDate } from '../../../utils/dateUtils';

const fmt = (n, d = 2) => (Number(n) || 0).toLocaleString('es-PE', {
    minimumFractionDigits: d,
    maximumFractionDigits: d
});

const factorUnidad = (unidad) => (String(unidad || '').toLowerCase().startsWith('gramo') ? 100 : 1);
const esGramo = (unidad) => factorUnidad(unidad) === 100;

const TIPOS = [
    { value: 'INICIAL', label: 'Inventario inicial', color: 'bg-sky-50 text-sky-700 border-sky-200' },
    { value: 'COMPRA', label: 'Compra', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    { value: 'CONSUMO', label: 'Consumo', color: 'bg-rose-50 text-rose-700 border-rose-200' },
    { value: 'REVERSION', label: 'Reversión', color: 'bg-amber-50 text-amber-700 border-amber-200' },
    { value: 'AJUSTE', label: 'Ajuste', color: 'bg-violet-50 text-violet-700 border-violet-200' }
];

const tipoInfo = (tipo) => TIPOS.find((t) => t.value === tipo) || { label: tipo, color: 'bg-gray-50 text-gray-600 border-gray-200' };

const lineaVacia = () => ({ material_id: '', cantidad: '', precio_100g: '' });

export default function Materiales() {
    const navigate = useNavigate();
    const [tab, setTab] = useState('stock');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const [stock, setStock] = useState([]);
    const [catalogo, setCatalogo] = useState([]);
    const [movimientos, setMovimientos] = useState([]);
    const [consumos, setConsumos] = useState([]);

    const [ingreso, setIngreso] = useState({
        tipo: 'INICIAL',
        fecha: getLocalDate(),
        observaciones: '',
        lineas: [lineaVacia()]
    });

    const [nuevoCatalogo, setNuevoCatalogo] = useState({
        nombre: '', categoria: 'METAL', unidad: 'Gramos', precio_100g: '', orden: '', stock_minimo: ''
    });
    const [editCatalogo, setEditCatalogo] = useState(null);

    const [ajuste, setAjuste] = useState({ material_id: '', signo: 'sumar', cantidad: '', motivo: '' });
    const [editMov, setEditMov] = useState(null);

    const [filtros, setFiltros] = useState({
        mes: getLocalDate().substring(0, 7),
        tipo: '',
        material_id: ''
    });

    const cargar = useCallback(async () => {
        setLoading(true);
        try {
            const [stockData, catalogoData, movs, cons] = await Promise.all([
                materialesDB.getStock(),
                materialesDB.getMetales(true),
                materialesDB.getMovimientos({}),
                materialesDB.getConsumosProduccion({})
            ]);
            setStock(stockData || []);
            setCatalogo(catalogoData || []);
            setMovimientos(movs || []);
            setConsumos(cons || []);
        } catch (error) {
            console.error(error);
            toast.error('No se pudieron cargar los materiales');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { cargar(); }, [cargar]);

    const materialesActivos = useMemo(
        () => catalogo.filter((m) => m.activo).sort((a, b) => (a.orden || 0) - (b.orden || 0)),
        [catalogo]
    );

    const resumenStock = useMemo(() => {
        const gramos = stock.filter((m) => esGramo(m.unidad)).reduce((s, m) => s + m.stock_actual, 0);
        const valor = stock.reduce((s, m) => s + (Number(m.valor_stock) || 0), 0);
        const bajos = stock.filter((m) => m.stock_minimo > 0 && m.stock_actual <= m.stock_minimo);
        return { gramos, valor, bajos };
    }, [stock]);

    const movimientosFiltrados = useMemo(() => {
        return movimientos.filter((m) => {
            const fecha = String(m.fecha || '').substring(0, 10);
            const okMes = !filtros.mes || fecha.startsWith(filtros.mes);
            const okTipo = !filtros.tipo || m.tipo === filtros.tipo;
            const okMat = !filtros.material_id || String(m.material_id) === String(filtros.material_id);
            return okMes && okTipo && okMat;
        });
    }, [movimientos, filtros]);

    const resumenReporte = useMemo(() => {
        const compras = movimientosFiltrados
            .filter((m) => m.tipo === 'INICIAL' || m.tipo === 'COMPRA')
            .reduce((s, m) => s + m.costo_total, 0);
        const consumo = movimientosFiltrados
            .filter((m) => m.tipo === 'CONSUMO')
            .reduce((s, m) => s + m.costo_total, 0);
        const merma = consumos
            .filter((c) => String(c.fecha || '').substring(0, 7) === filtros.mes)
            .reduce((s, c) => s + c.costo_merma, 0);
        const mermaGramos = consumos
            .filter((c) => String(c.fecha || '').substring(0, 7) === filtros.mes)
            .reduce((s, c) => s + c.merma_gramos, 0);
        return { compras, consumo, merma, mermaGramos };
    }, [movimientosFiltrados, consumos, filtros.mes]);

    const materialPorId = useMemo(() => {
        const map = {};
        catalogo.forEach((m) => { map[m.id] = m; });
        return map;
    }, [catalogo]);

    // ---------------- Ingresos ----------------
    const actualizarLinea = (index, field, value) => {
        setIngreso((prev) => {
            const lineas = [...prev.lineas];
            const linea = { ...lineas[index], [field]: value };
            if (field === 'material_id') {
                const mat = materialPorId[value];
                if (mat && !linea.precio_100g) {
                    linea.precio_100g = mat.precio_100g > 0 ? String(mat.precio_100g) : '';
                }
            }
            lineas[index] = linea;
            return { ...prev, lineas };
        });
    };

    const agregarLinea = () => setIngreso((prev) => ({ ...prev, lineas: [...prev.lineas, lineaVacia()] }));
    const quitarLinea = (index) => setIngreso((prev) => ({
        ...prev,
        lineas: prev.lineas.length === 1 ? prev.lineas : prev.lineas.filter((_, i) => i !== index)
    }));

    const totalIngreso = useMemo(() => ingreso.lineas.reduce((s, l) => {
        const mat = materialPorId[l.material_id];
        if (!mat) return s;
        return s + ((Number(l.cantidad) || 0) / factorUnidad(mat.unidad)) * (Number(l.precio_100g) || 0);
    }, 0), [ingreso.lineas, materialPorId]);

    const guardarIngreso = async (e) => {
        e.preventDefault();
        const lineasValidas = ingreso.lineas.filter((l) => l.material_id && Number(l.cantidad) > 0);
        if (lineasValidas.length === 0) {
            toast.error('Agrega al menos un material con cantidad');
            return;
        }
        try {
            setSaving(true);
            await materialesDB.crearMovimientos(
                lineasValidas.map((l) => ({
                    material_id: Number(l.material_id),
                    cantidad: Number(l.cantidad),
                    precio_100g: Number(l.precio_100g) || 0
                })),
                { tipo: ingreso.tipo, fecha: ingreso.fecha, observaciones: ingreso.observaciones }
            );
            toast.success(ingreso.tipo === 'INICIAL' ? 'Inventario inicial registrado' : 'Compra registrada');
            setIngreso({ tipo: ingreso.tipo, fecha: getLocalDate(), observaciones: '', lineas: [lineaVacia()] });
            await cargar();
            setTab('stock');
        } catch (error) {
            toast.error(error.message);
        } finally {
            setSaving(false);
        }
    };

    // ---------------- Catálogo ----------------
    const guardarCatalogo = async (e) => {
        e.preventDefault();
        if (!nuevoCatalogo.nombre.trim()) {
            toast.error('El nombre es obligatorio');
            return;
        }
        try {
            setSaving(true);
            await materialesDB.createMetal({
                nombre: nuevoCatalogo.nombre,
                categoria: nuevoCatalogo.categoria,
                unidad: nuevoCatalogo.unidad,
                precio_100g: Number(nuevoCatalogo.precio_100g) || 0,
                orden: Number(nuevoCatalogo.orden) || (catalogo.length + 1),
                stock_minimo: Number(nuevoCatalogo.stock_minimo) || 0
            });
            toast.success('Material creado');
            setNuevoCatalogo({ nombre: '', categoria: 'METAL', unidad: 'Gramos', precio_100g: '', orden: '', stock_minimo: '' });
            await cargar();
        } catch (error) {
            toast.error(error.message);
        } finally {
            setSaving(false);
        }
    };

    const iniciarEditCatalogo = (m) => setEditCatalogo({
        id: m.id,
        nombre: m.nombre,
        categoria: m.categoria || 'METAL',
        unidad: m.unidad || 'Gramos',
        precio_100g: String(m.precio_100g || ''),
        orden: String(m.orden || ''),
        stock_minimo: String(m.stock_minimo || ''),
        activo: m.activo !== false
    });

    const guardarEditCatalogo = async () => {
        try {
            setSaving(true);
            await materialesDB.updateMetal(editCatalogo.id, {
                nombre: editCatalogo.nombre,
                categoria: editCatalogo.categoria,
                unidad: editCatalogo.unidad,
                precio_100g: Number(editCatalogo.precio_100g) || 0,
                orden: Number(editCatalogo.orden) || 0,
                stock_minimo: Number(editCatalogo.stock_minimo) || 0,
                activo: editCatalogo.activo
            });
            toast.success('Material actualizado');
            setEditCatalogo(null);
            await cargar();
        } catch (error) {
            toast.error(error.message);
        } finally {
            setSaving(false);
        }
    };

    const desactivarCatalogo = async (m) => {
        if (!window.confirm(`¿Ocultar "${m.nombre}" del catálogo?`)) return;
        try {
            await materialesDB.deleteMetal(m.id);
            toast.success('Material ocultado');
            await cargar();
        } catch (error) {
            toast.error(error.message);
        }
    };

    // ---------------- Ajuste ----------------
    const guardarAjuste = async (e) => {
        e.preventDefault();
        const mat = materialPorId[ajuste.material_id];
        if (!mat) { toast.error('Selecciona un material'); return; }
        const cantidad = Number(ajuste.cantidad) || 0;
        if (cantidad <= 0) { toast.error('La cantidad debe ser mayor a 0'); return; }
        try {
            setSaving(true);
            await materialesDB.crearMovimiento({
                material_id: mat.id,
                tipo: 'AJUSTE',
                cantidad: ajuste.signo === 'restar' ? -cantidad : cantidad,
                precio_100g: mat.costo_promedio_100g || mat.precio_100g || 0,
                fecha: getLocalDate(),
                observaciones: ajuste.motivo || 'Ajuste de inventario'
            });
            toast.success('Ajuste registrado');
            setAjuste({ material_id: '', signo: 'sumar', cantidad: '', motivo: '' });
            await cargar();
        } catch (error) {
            toast.error(error.message);
        } finally {
            setSaving(false);
        }
    };

    // ---------------- Movimientos ----------------
    const anularMovimiento = async (mov) => {
        if (!window.confirm(`¿Anular el movimiento ${mov.tipo} de ${mov.material_nombre}?`)) return;
        try {
            await materialesDB.anularMovimiento(mov.id);
            toast.success('Movimiento anulado');
            await cargar();
        } catch (error) {
            toast.error(error.message);
        }
    };

    const abrirEditMov = (mov) => setEditMov({
        id: mov.id,
        tipo: mov.tipo,
        material_nombre: mov.material_nombre,
        fecha: String(mov.fecha || '').substring(0, 10),
        cantidad: String(mov.cantidad || ''),
        precio_100g: String(mov.precio_100g || ''),
        observaciones: mov.observaciones || ''
    });

    const guardarEditMov = async () => {
        try {
            setSaving(true);
            await materialesDB.actualizarMovimiento(editMov.id, {
                fecha: editMov.fecha,
                cantidad: Number(editMov.cantidad) || 0,
                precio_100g: Number(editMov.precio_100g) || 0,
                observaciones: editMov.observaciones
            });
            toast.success('Movimiento actualizado');
            setEditMov(null);
            await cargar();
        } catch (error) {
            toast.error(error.message);
        } finally {
            setSaving(false);
        }
    };

    const tabs = [
        { id: 'stock', label: 'Stock', icon: FaBoxOpen },
        { id: 'ingresos', label: 'Ingresos', icon: FaBalanceScale },
        { id: 'catalogo', label: 'Catálogo', icon: FaTags },
        { id: 'reporte', label: 'Reporte', icon: FaChartBar }
    ];

    return (
        <div className="min-h-screen bg-gray-50 pb-10">
            <header className="bg-white border-b border-gray-200 sticky top-0 z-30">
                <div className="max-w-5xl mx-auto px-3 py-2 flex items-center gap-2">
                    <button onClick={() => navigate('/inventario-home')} className="p-1.5 hover:bg-gray-100 rounded-full text-gray-600">
                        <FaArrowLeft size={16} />
                    </button>
                    <div className="min-w-0">
                        <h1 className="text-sm font-bold text-gray-800 uppercase tracking-wide">Materiales</h1>
                        <p className="text-[10px] text-gray-500">Inventario, compras, costo promedio y merma</p>
                    </div>
                </div>
                <div className="max-w-5xl mx-auto px-3 pb-2 flex gap-1 overflow-x-auto">
                    {tabs.map((t) => (
                        <button
                            key={t.id}
                            onClick={() => setTab(t.id)}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase whitespace-nowrap transition ${
                                tab === t.id ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                            }`}
                        >
                            <t.icon size={11} /> {t.label}
                        </button>
                    ))}
                </div>
            </header>

            <main className="max-w-5xl mx-auto px-3 py-4 space-y-4">
                {loading ? (
                    <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-xs text-gray-400">
                        Cargando materiales...
                    </div>
                ) : (
                    <>
                        {tab === 'stock' && (
                            <StockTab
                                stock={stock}
                                resumen={resumenStock}
                                onIngreso={() => setTab('ingresos')}
                                onAjuste={() => {
                                    if (stock.length === 0) {
                                        toast.error('Primero registra o activa un material');
                                        return;
                                    }
                                    setAjuste({ material_id: stock[0].id, signo: 'sumar', cantidad: '', motivo: '' });
                                }}
                            />
                        )}

                        {tab === 'ingresos' && (
                            <IngresosTab
                                ingreso={ingreso}
                                setIngreso={setIngreso}
                                materiales={materialesActivos}
                                materialPorId={materialPorId}
                                total={totalIngreso}
                                saving={saving}
                                onSubmit={guardarIngreso}
                                onAgregar={agregarLinea}
                                onQuitar={quitarLinea}
                                onCambiar={actualizarLinea}
                                ultimos={movimientos.filter((m) => m.tipo === 'INICIAL' || m.tipo === 'COMPRA').slice(0, 8)}
                            />
                        )}

                        {tab === 'catalogo' && (
                            <CatalogoTab
                                catalogo={catalogo}
                                nuevo={nuevoCatalogo}
                                setNuevo={setNuevoCatalogo}
                                saving={saving}
                                onGuardar={guardarCatalogo}
                                onEditar={iniciarEditCatalogo}
                                onDesactivar={desactivarCatalogo}
                            />
                        )}

                        {tab === 'reporte' && (
                            <ReporteTab
                                filtros={filtros}
                                setFiltros={setFiltros}
                                materiales={catalogo}
                                movimientos={movimientosFiltrados}
                                resumen={resumenReporte}
                                onEditar={abrirEditMov}
                                onAnular={anularMovimiento}
                            />
                        )}
                    </>
                )}
            </main>

            {/* Modal ajuste */}
            {ajuste.material_id !== '' && (
                <ModalShell title="Ajuste de inventario" onClose={() => setAjuste({ material_id: '', signo: 'sumar', cantidad: '', motivo: '' })}>
                    <form onSubmit={guardarAjuste} className="space-y-3">
                        <div>
                            <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Material</label>
                            <select
                                value={ajuste.material_id}
                                onChange={(e) => setAjuste({ ...ajuste, material_id: e.target.value })}
                                className="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                            >
                                <option value="">Seleccionar...</option>
                                {materialesActivos.map((m) => (
                                    <option key={m.id} value={m.id}>{m.nombre} · {fmt(m.stock_actual)} {m.unidad}</option>
                                ))}
                            </select>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Tipo</label>
                                <select
                                    value={ajuste.signo}
                                    onChange={(e) => setAjuste({ ...ajuste, signo: e.target.value })}
                                    className="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                                >
                                    <option value="sumar">Sumar al stock</option>
                                    <option value="restar">Restar del stock</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Cantidad</label>
                                <input
                                    type="number" step="0.01" min="0"
                                    value={ajuste.cantidad}
                                    onChange={(e) => setAjuste({ ...ajuste, cantidad: e.target.value })}
                                    className="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs"
                                    placeholder="0.00"
                                />
                            </div>
                        </div>
                        <div>
                            <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Motivo</label>
                            <input
                                type="text"
                                value={ajuste.motivo}
                                onChange={(e) => setAjuste({ ...ajuste, motivo: e.target.value })}
                                className="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs"
                                placeholder="Conteo físico, merma no registrada..."
                            />
                        </div>
                        <button type="submit" disabled={saving} className="w-full py-2 rounded-lg bg-gray-900 text-white text-[11px] font-bold uppercase disabled:opacity-50">
                            {saving ? 'Guardando...' : 'Registrar ajuste'}
                        </button>
                    </form>
                </ModalShell>
            )}

            {/* Modal editar movimiento */}
            {editMov && (
                <ModalShell title={`Editar ${tipoInfo(editMov.tipo).label}`} onClose={() => setEditMov(null)}>
                    <div className="space-y-3">
                        <p className="text-[11px] text-gray-500 font-semibold uppercase">{editMov.material_nombre}</p>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Fecha</label>
                                <input type="date" value={editMov.fecha} onChange={(e) => setEditMov({ ...editMov, fecha: e.target.value })} className="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs" />
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Cantidad</label>
                                <input type="number" step="0.01" value={editMov.cantidad} onChange={(e) => setEditMov({ ...editMov, cantidad: e.target.value })} className="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs" />
                            </div>
                        </div>
                        <div>
                            <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Precio por 100 g / unidad</label>
                            <input type="number" step="0.0001" value={editMov.precio_100g} onChange={(e) => setEditMov({ ...editMov, precio_100g: e.target.value })} className="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs" />
                        </div>
                        <div>
                            <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Observaciones</label>
                            <input type="text" value={editMov.observaciones} onChange={(e) => setEditMov({ ...editMov, observaciones: e.target.value })} className="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs" />
                        </div>
                        <button onClick={guardarEditMov} disabled={saving} className="w-full py-2 rounded-lg bg-gray-900 text-white text-[11px] font-bold uppercase disabled:opacity-50">
                            {saving ? 'Guardando...' : 'Guardar cambios'}
                        </button>
                    </div>
                </ModalShell>
            )}

            {/* Modal editar catálogo */}
            {editCatalogo && (
                <ModalShell title="Editar material" onClose={() => setEditCatalogo(null)}>
                    <div className="space-y-3">
                        <div>
                            <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Nombre</label>
                            <input type="text" value={editCatalogo.nombre} onChange={(e) => setEditCatalogo({ ...editCatalogo, nombre: e.target.value.toUpperCase() })} className="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs font-bold uppercase" />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Categoría</label>
                                <select value={editCatalogo.categoria} onChange={(e) => setEditCatalogo({ ...editCatalogo, categoria: e.target.value })} className="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs bg-white">
                                    <option value="METAL">Metal</option>
                                    <option value="PIEDRA">Piedra</option>
                                    <option value="CUERO">Cuero</option>
                                    <option value="INSUMO">Insumo</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Unidad</label>
                                <select value={editCatalogo.unidad} onChange={(e) => setEditCatalogo({ ...editCatalogo, unidad: e.target.value })} className="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs bg-white">
                                    <option value="Gramos">Gramos</option>
                                    <option value="Unidad">Unidad</option>
                                </select>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Precio / 100 g</label>
                                <input type="number" step="0.0001" value={editCatalogo.precio_100g} onChange={(e) => setEditCatalogo({ ...editCatalogo, precio_100g: e.target.value })} className="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs" />
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Stock mínimo</label>
                                <input type="number" step="0.01" value={editCatalogo.stock_minimo} onChange={(e) => setEditCatalogo({ ...editCatalogo, stock_minimo: e.target.value })} className="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs" />
                            </div>
                        </div>
                        <label className="flex items-center gap-2 text-[11px] text-gray-600 font-semibold">
                            <input type="checkbox" checked={editCatalogo.activo} onChange={(e) => setEditCatalogo({ ...editCatalogo, activo: e.target.checked })} />
                            Activo
                        </label>
                        <button onClick={guardarEditCatalogo} disabled={saving} className="w-full py-2 rounded-lg bg-gray-900 text-white text-[11px] font-bold uppercase disabled:opacity-50">
                            {saving ? 'Guardando...' : 'Guardar material'}
                        </button>
                    </div>
                </ModalShell>
            )}

            <Toaster position="top-right" />
        </div>
    );
}

// ============================================================
// SUBCOMPONENTES
// ============================================================
function StatCard({ label, value, hint, accent = 'text-gray-800' }) {
    return (
        <div className="bg-white border border-gray-200 rounded-xl p-3">
            <p className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">{label}</p>
            <p className={`text-lg font-extrabold leading-tight ${accent}`}>{value}</p>
            {hint && <p className="text-[9px] text-gray-400 mt-0.5">{hint}</p>}
        </div>
    );
}

function StockTab({ stock, resumen, onIngreso, onAjuste }) {
    return (
        <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
                <StatCard label="Stock total" value={`${fmt(resumen.gramos, 2)} g`} hint="Metales en gramos" />
                <StatCard label="Valor inventario" value={`S/ ${fmt(resumen.valor, 2)}`} accent="text-emerald-700" hint="Costo promedio" />
                <StatCard label="Stock bajo" value={resumen.bajos.length} accent={resumen.bajos.length ? 'text-rose-600' : 'text-gray-800'} hint="Según mínimo" />
            </div>

            <div className="flex gap-2">
                <button onClick={onIngreso} className="flex-1 sm:flex-none px-3 py-2 rounded-lg bg-gray-900 text-white text-[11px] font-bold uppercase flex items-center justify-center gap-1.5">
                    <FaPlus size={10} /> Registrar ingreso
                </button>
                <button onClick={onAjuste} className="flex-1 sm:flex-none px-3 py-2 rounded-lg bg-white border border-gray-300 text-gray-700 text-[11px] font-bold uppercase flex items-center justify-center gap-1.5">
                    <FaBalanceScale size={10} /> Ajustar stock
                </button>
            </div>

            {stock.length === 0 ? (
                <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-xs text-gray-400">
                    No hay materiales activos. Crea uno en la pestaña Catálogo.
                </div>
            ) : (
                <>
                    <div className="hidden sm:block bg-white border border-gray-200 rounded-xl overflow-hidden">
                        <table className="w-full text-xs">
                            <thead className="bg-gray-50 text-gray-500 border-b border-gray-200">
                                <tr>
                                    <th className="px-3 py-2 text-left font-bold uppercase text-[9px]">Material</th>
                                    <th className="px-3 py-2 text-right font-bold uppercase text-[9px]">Stock</th>
                                    <th className="px-3 py-2 text-right font-bold uppercase text-[9px]">Último precio</th>
                                    <th className="px-3 py-2 text-right font-bold uppercase text-[9px]">Costo promedio</th>
                                    <th className="px-3 py-2 text-right font-bold uppercase text-[9px]">Valor</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {stock.map((m) => (
                                    <tr key={m.id} className="hover:bg-gray-50">
                                        <td className="px-3 py-2">
                                            <div className="font-bold text-gray-800 uppercase">{m.nombre}</div>
                                            <div className="text-[9px] text-gray-400 uppercase">{m.categoria} · {m.unidad}</div>
                                        </td>
                                        <td className="px-3 py-2 text-right font-semibold text-gray-700">
                                            {fmt(m.stock_actual)} <span className="text-[9px] text-gray-400">{m.unidad}</span>
                                            {m.stock_minimo > 0 && m.stock_actual <= m.stock_minimo && (
                                                <span className="ml-1 text-[8px] font-bold text-rose-600 uppercase">Bajo</span>
                                            )}
                                        </td>
                                        <td className="px-3 py-2 text-right text-gray-600">S/ {fmt(m.precio_100g, 4)}</td>
                                        <td className="px-3 py-2 text-right font-semibold text-blue-700">S/ {fmt(m.costo_promedio_100g, 4)}</td>
                                        <td className="px-3 py-2 text-right font-bold text-emerald-700">S/ {fmt(m.valor_stock)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="sm:hidden space-y-2">
                        {stock.map((m) => (
                            <div key={m.id} className="bg-white border border-gray-200 rounded-xl p-3">
                                <div className="flex justify-between items-start gap-2">
                                    <div>
                                        <p className="text-xs font-bold text-gray-800 uppercase">{m.nombre}</p>
                                        <p className="text-[9px] text-gray-400 uppercase">{m.categoria} · {m.unidad}</p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-sm font-extrabold text-gray-800">{fmt(m.stock_actual)} <span className="text-[9px] font-medium text-gray-400">{m.unidad}</span></p>
                                        <p className="text-[9px] text-emerald-700 font-bold">S/ {fmt(m.valor_stock)}</p>
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-gray-100 text-[10px]">
                                    <div><span className="text-gray-400">Último:</span> S/ {fmt(m.precio_100g, 4)}</div>
                                    <div className="text-right"><span className="text-gray-400">Promedio:</span> S/ {fmt(m.costo_promedio_100g, 4)}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
}

function IngresosTab({ ingreso, setIngreso, materiales, materialPorId, total, saving, onSubmit, onAgregar, onQuitar, onCambiar, ultimos }) {
    return (
        <div className="space-y-3">
            <form onSubmit={onSubmit} className="bg-white border border-gray-200 rounded-xl p-3 space-y-3">
                <div className="flex gap-2">
                    {['INICIAL', 'COMPRA'].map((t) => (
                        <button
                            key={t}
                            type="button"
                            onClick={() => setIngreso({ ...ingreso, tipo: t })}
                            className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold uppercase border ${
                                ingreso.tipo === t ? 'bg-gray-900 text-white border-gray-900' : 'bg-gray-50 text-gray-600 border-gray-200'
                            }`}
                        >
                            {t === 'INICIAL' ? 'Inventario inicial' : 'Compra'}
                        </button>
                    ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                        <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Fecha</label>
                        <input type="date" value={ingreso.fecha} onChange={(e) => setIngreso({ ...ingreso, fecha: e.target.value })} className="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs" required />
                    </div>
                    <div>
                        <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Observaciones</label>
                        <input type="text" value={ingreso.observaciones} onChange={(e) => setIngreso({ ...ingreso, observaciones: e.target.value })} className="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs" placeholder="Opcional" />
                    </div>
                </div>

                <div className="space-y-2">
                    {ingreso.lineas.map((linea, index) => {
                        const mat = materialPorId[linea.material_id];
                        const subtotal = mat ? ((Number(linea.cantidad) || 0) / factorUnidad(mat.unidad)) * (Number(linea.precio_100g) || 0) : 0;
                        return (
                            <div key={index} className="border border-gray-200 rounded-lg p-2.5 bg-gray-50/60">
                                <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end">
                                    <div className="col-span-2 sm:col-span-4">
                                        <label className="block text-[9px] font-bold text-gray-500 uppercase mb-1">Material</label>
                                        <select value={linea.material_id} onChange={(e) => onCambiar(index, 'material_id', e.target.value)} className="w-full border border-gray-300 rounded-lg px-2 py-1.5 text-xs bg-white font-bold">
                                            <option value="">Seleccionar...</option>
                                            {materiales.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                                        </select>
                                    </div>
                                    <div className="sm:col-span-2">
                                        <label className="block text-[9px] font-bold text-gray-500 uppercase mb-1">Cantidad</label>
                                        <input type="number" step="0.01" min="0" value={linea.cantidad} onChange={(e) => onCambiar(index, 'cantidad', e.target.value)} className="w-full border border-gray-300 rounded-lg px-2 py-1.5 text-xs text-right" placeholder="0.00" />
                                    </div>
                                    <div className="sm:col-span-2">
                                        <label className="block text-[9px] font-bold text-gray-500 uppercase mb-1">S/ por 100 g</label>
                                        <input type="number" step="0.0001" min="0" value={linea.precio_100g} onChange={(e) => onCambiar(index, 'precio_100g', e.target.value)} className="w-full border border-gray-300 rounded-lg px-2 py-1.5 text-xs text-right" placeholder="0.0000" />
                                    </div>
                                    <div className="sm:col-span-3">
                                        <label className="block text-[9px] font-bold text-gray-500 uppercase mb-1">Subtotal</label>
                                        <div className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-xs text-right bg-white font-bold text-emerald-700">S/ {fmt(subtotal)}</div>
                                    </div>
                                    <div className="sm:col-span-1 flex justify-end">
                                        <button type="button" onClick={() => onQuitar(index)} className="p-1.5 text-gray-400 hover:text-red-500 rounded">
                                            <FaTrash size={12} />
                                        </button>
                                    </div>
                                </div>
                                {mat && (
                                    <p className="text-[9px] text-gray-400 mt-1">
                                        {esGramo(mat.unidad) ? `Equivale a S/ ${fmt((Number(linea.precio_100g) || 0) / 100, 4)} por gramo` : 'Precio por unidad'}
                                    </p>
                                )}
                            </div>
                        );
                    })}
                </div>

                <div className="flex items-center justify-between gap-2">
                    <button type="button" onClick={onAgregar} className="px-2.5 py-1.5 rounded-lg bg-gray-100 text-gray-700 text-[10px] font-bold uppercase flex items-center gap-1">
                        <FaPlus size={9} /> Agregar material
                    </button>
                    <div className="text-right">
                        <span className="text-[9px] text-gray-400 uppercase block">Total</span>
                        <span className="text-base font-extrabold text-gray-900">S/ {fmt(total)}</span>
                    </div>
                </div>

                <button type="submit" disabled={saving} className="w-full py-2 rounded-lg bg-gray-900 text-white text-[11px] font-bold uppercase flex items-center justify-center gap-1.5 disabled:opacity-50">
                    <FaSave size={11} /> {saving ? 'Guardando...' : ingreso.tipo === 'INICIAL' ? 'Guardar inventario inicial' : 'Guardar compra'}
                </button>
            </form>

            {ultimos.length > 0 && (
                <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
                    <div className="px-3 py-2 border-b border-gray-100 flex items-center gap-1.5">
                        <FaHistory size={10} className="text-gray-400" />
                        <span className="text-[10px] font-bold text-gray-500 uppercase">Últimos ingresos</span>
                    </div>
                    <div className="divide-y divide-gray-100">
                        {ultimos.map((m) => (
                            <div key={m.id} className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                                <div className="min-w-0">
                                    <p className="font-bold text-gray-800 uppercase truncate">{m.material_nombre}</p>
                                    <p className="text-[9px] text-gray-400">{String(m.fecha).substring(0, 10)} · {tipoInfo(m.tipo).label}</p>
                                </div>
                                <div className="text-right shrink-0">
                                    <p className="font-semibold text-gray-700">{fmt(m.cantidad)} {m.material_unidad}</p>
                                    <p className="text-[9px] text-emerald-700 font-bold">S/ {fmt(m.costo_total)}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

function CatalogoTab({ catalogo, nuevo, setNuevo, saving, onGuardar, onEditar, onDesactivar }) {
    return (
        <div className="space-y-3">
            <form onSubmit={onGuardar} className="bg-white border border-gray-200 rounded-xl p-3 space-y-2">
                <p className="text-[10px] font-bold text-gray-500 uppercase">Nuevo material</p>
                <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end">
                    <div className="col-span-2 sm:col-span-4">
                        <label className="block text-[9px] font-bold text-gray-500 uppercase mb-1">Nombre</label>
                        <input type="text" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value.toUpperCase() })} className="w-full border border-gray-300 rounded-lg px-2 py-1.5 text-xs font-bold uppercase" placeholder="COBRE" />
                    </div>
                    <div className="sm:col-span-2">
                        <label className="block text-[9px] font-bold text-gray-500 uppercase mb-1">Categoría</label>
                        <select value={nuevo.categoria} onChange={(e) => setNuevo({ ...nuevo, categoria: e.target.value })} className="w-full border border-gray-300 rounded-lg px-2 py-1.5 text-xs bg-white">
                            <option value="METAL">Metal</option>
                            <option value="PIEDRA">Piedra</option>
                            <option value="CUERO">Cuero</option>
                            <option value="INSUMO">Insumo</option>
                        </select>
                    </div>
                    <div className="sm:col-span-2">
                        <label className="block text-[9px] font-bold text-gray-500 uppercase mb-1">Unidad</label>
                        <select value={nuevo.unidad} onChange={(e) => setNuevo({ ...nuevo, unidad: e.target.value })} className="w-full border border-gray-300 rounded-lg px-2 py-1.5 text-xs bg-white">
                            <option value="Gramos">Gramos</option>
                            <option value="Unidad">Unidad</option>
                        </select>
                    </div>
                    <div className="sm:col-span-2">
                        <label className="block text-[9px] font-bold text-gray-500 uppercase mb-1">S/ por 100 g</label>
                        <input type="number" step="0.0001" value={nuevo.precio_100g} onChange={(e) => setNuevo({ ...nuevo, precio_100g: e.target.value })} className="w-full border border-gray-300 rounded-lg px-2 py-1.5 text-xs text-right" placeholder="0.0000" />
                    </div>
                    <div className="sm:col-span-2">
                        <button type="submit" disabled={saving} className="w-full py-1.5 rounded-lg bg-gray-900 text-white text-[10px] font-bold uppercase disabled:opacity-50">
                            Guardar
                        </button>
                    </div>
                </div>
            </form>

            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
                <div className="px-3 py-2 border-b border-gray-100 flex items-center gap-1.5">
                    <FaTags size={10} className="text-gray-400" />
                    <span className="text-[10px] font-bold text-gray-500 uppercase">Catálogo</span>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                        <thead className="bg-gray-50 text-gray-500 border-b border-gray-200">
                            <tr>
                                <th className="px-3 py-2 text-left font-bold uppercase text-[9px]">Material</th>
                                <th className="px-3 py-2 text-left font-bold uppercase text-[9px]">Categoría</th>
                                <th className="px-3 py-2 text-center font-bold uppercase text-[9px]">Unidad</th>
                                <th className="px-3 py-2 text-right font-bold uppercase text-[9px]">S/ 100 g</th>
                                <th className="px-3 py-2 text-center font-bold uppercase text-[9px]">Estado</th>
                                <th className="px-3 py-2 text-center font-bold uppercase text-[9px]"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {catalogo.map((m) => (
                                <tr key={m.id} className={`hover:bg-gray-50 ${m.activo ? '' : 'opacity-50'}`}>
                                    <td className="px-3 py-2 font-bold text-gray-800 uppercase">{m.nombre}</td>
                                    <td className="px-3 py-2 text-gray-500 text-[10px] uppercase">{m.categoria}</td>
                                    <td className="px-3 py-2 text-center text-gray-500 text-[10px]">{m.unidad}</td>
                                    <td className="px-3 py-2 text-right font-semibold text-blue-700">S/ {fmt(m.precio_100g, 4)}</td>
                                    <td className="px-3 py-2 text-center">
                                        <span className={`px-1.5 py-0.5 rounded text-[8px] font-bold uppercase ${m.activo ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
                                            {m.activo ? 'Activo' : 'Oculto'}
                                        </span>
                                    </td>
                                    <td className="px-3 py-2">
                                        <div className="flex items-center justify-center gap-1">
                                            <button onClick={() => onEditar(m)} className="p-1.5 text-gray-400 hover:text-blue-600 rounded" title="Editar">
                                                <FaEdit size={12} />
                                            </button>
                                            {m.activo && (
                                                <button onClick={() => onDesactivar(m)} className="p-1.5 text-gray-400 hover:text-red-500 rounded" title="Ocultar">
                                                    <FaTrash size={12} />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}

function ReporteTab({ filtros, setFiltros, materiales, movimientos, resumen, onEditar, onAnular }) {
    return (
        <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <StatCard label="Ingresos" value={`S/ ${fmt(resumen.compras)}`} hint="Inicial + compras" />
                <StatCard label="Consumo" value={`S/ ${fmt(resumen.consumo)}`} accent="text-rose-600" hint="Material usado" />
                <StatCard label="Merma" value={`S/ ${fmt(resumen.merma)}`} accent="text-amber-700" hint={`${fmt(resumen.mermaGramos)} g`} />
                <StatCard label="Movimientos" value={movimientos.length} hint="En el filtro" />
            </div>

            <div className="bg-white border border-gray-200 rounded-xl p-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                    <label className="block text-[9px] font-bold text-gray-500 uppercase mb-1">Mes</label>
                    <input type="month" value={filtros.mes} onChange={(e) => setFiltros({ ...filtros, mes: e.target.value })} className="w-full border border-gray-300 rounded-lg px-2 py-1.5 text-xs" />
                </div>
                <div>
                    <label className="block text-[9px] font-bold text-gray-500 uppercase mb-1">Tipo</label>
                    <select value={filtros.tipo} onChange={(e) => setFiltros({ ...filtros, tipo: e.target.value })} className="w-full border border-gray-300 rounded-lg px-2 py-1.5 text-xs bg-white">
                        <option value="">Todos</option>
                        {TIPOS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </select>
                </div>
                <div className="col-span-2 sm:col-span-2">
                    <label className="block text-[9px] font-bold text-gray-500 uppercase mb-1">Material</label>
                    <select value={filtros.material_id} onChange={(e) => setFiltros({ ...filtros, material_id: e.target.value })} className="w-full border border-gray-300 rounded-lg px-2 py-1.5 text-xs bg-white">
                        <option value="">Todos</option>
                        {materiales.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                    </select>
                </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-xs min-w-[620px]">
                        <thead className="bg-gray-50 text-gray-500 border-b border-gray-200">
                            <tr>
                                <th className="px-2.5 py-2 text-left font-bold uppercase text-[9px]">Fecha</th>
                                <th className="px-2.5 py-2 text-left font-bold uppercase text-[9px]">Tipo</th>
                                <th className="px-2.5 py-2 text-left font-bold uppercase text-[9px]">Material</th>
                                <th className="px-2.5 py-2 text-right font-bold uppercase text-[9px]">Cantidad</th>
                                <th className="px-2.5 py-2 text-right font-bold uppercase text-[9px]">S/ 100 g</th>
                                <th className="px-2.5 py-2 text-right font-bold uppercase text-[9px]">Total</th>
                                <th className="px-2.5 py-2 text-center font-bold uppercase text-[9px]"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {movimientos.length === 0 ? (
                                <tr>
                                    <td colSpan="7" className="px-3 py-8 text-center text-gray-400">Sin movimientos en este filtro.</td>
                                </tr>
                            ) : movimientos.map((m) => {
                                const info = tipoInfo(m.tipo);
                                const manual = m.tipo !== 'CONSUMO' && m.tipo !== 'REVERSION';
                                return (
                                    <tr key={m.id} className={`hover:bg-gray-50 ${m.anulado ? 'opacity-40 line-through' : ''}`}>
                                        <td className="px-2.5 py-2 text-gray-500 whitespace-nowrap">{String(m.fecha).substring(0, 10)}</td>
                                        <td className="px-2.5 py-2">
                                            <span className={`px-1.5 py-0.5 rounded border text-[8px] font-bold uppercase ${info.color}`}>{info.label}</span>
                                        </td>
                                        <td className="px-2.5 py-2 font-bold text-gray-800 uppercase">{m.material_nombre}</td>
                                        <td className="px-2.5 py-2 text-right font-semibold text-gray-700">
                                            {m.tipo === 'AJUSTE' && m.cantidad > 0 ? '+' : ''}{fmt(m.cantidad)} <span className="text-[8px] text-gray-400">{m.material_unidad}</span>
                                        </td>
                                        <td className="px-2.5 py-2 text-right text-gray-500">S/ {fmt(m.precio_100g, 4)}</td>
                                        <td className="px-2.5 py-2 text-right font-bold text-emerald-700">S/ {fmt(m.costo_total)}</td>
                                        <td className="px-2.5 py-2">
                                            {manual && !m.anulado && (
                                                <div className="flex items-center justify-center gap-0.5">
                                                    <button onClick={() => onEditar(m)} className="p-1.5 text-gray-400 hover:text-blue-600 rounded" title="Editar">
                                                        <FaEdit size={11} />
                                                    </button>
                                                    <button onClick={() => onAnular(m)} className="p-1.5 text-gray-400 hover:text-red-500 rounded" title="Anular">
                                                        <FaTimes size={11} />
                                                    </button>
                                                </div>
                                            )}
                                            {m.tipo === 'CONSUMO' && m.produccion_id && (
                                                <span className="text-[8px] text-gray-400 uppercase">Prod #{m.produccion_id}</span>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}

function ModalShell({ title, onClose, children }) {
    return (
        <div
            className="fixed inset-0 flex items-center justify-center p-3"
            style={{ zIndex: 80, backgroundColor: 'rgba(9,9,12,0.72)', backdropFilter: 'blur(4px)' }}
        >
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden border border-gray-200">
                <div className="px-3.5 py-2.5 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                    <h3 className="text-[11px] font-bold text-gray-700 uppercase tracking-wide">{title}</h3>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-700 p-1"><FaTimes size={13} /></button>
                </div>
                <div className="p-3.5">{children}</div>
            </div>
        </div>
    );
}
