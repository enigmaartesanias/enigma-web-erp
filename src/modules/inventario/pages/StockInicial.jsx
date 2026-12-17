import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FaArrowLeft, FaPlus, FaTrash, FaSave, FaQrcode, FaBoxOpen } from 'react-icons/fa';
import toast, { Toaster } from 'react-hot-toast';
import { productosExternosDB } from '../../../utils/productosExternosNeonClient';
import { tiposProductoDB } from '../../../utils/tiposProductoDB';
import { materialesDB } from '../../../utils/materialesNeonClient';
import { CANALES, CANAL_DEFAULT, etiquetaCanal } from '../../../utils/canalesVenta';
import { sincronizarStockSeguro } from '../../../utils/webSyncClient';

const hoy = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const vacio = () => ({
    categoria: '',
    material: '',
    nombre: '',
    precio: '',
    costo: '',
    cantidad: 1,
    canal_venta: CANAL_DEFAULT,
});

export default function StockInicial() {
    const navigate = useNavigate();
    const [categorias, setCategorias] = useState([]);
    const [materiales, setMateriales] = useState([]);
    const [fecha, setFecha] = useState(hoy());
    const [form, setForm] = useState(vacio());
    const [items, setItems] = useState([]);
    const [saving, setSaving] = useState(false);
    const [resultado, setResultado] = useState(null);

    useEffect(() => {
        const cargar = async () => {
            try {
                const [cats, mats] = await Promise.all([
                    tiposProductoDB.getAll(),
                    materialesDB.getMetales(false),
                ]);
                setCategorias(cats || []);
                setMateriales(mats || []);
            } catch (error) {
                console.error(error);
                toast.error('No se pudieron cargar categorías y materiales.');
            }
        };
        cargar();
    }, []);

    const totalUnidades = useMemo(
        () => items.reduce((sum, it) => sum + (parseInt(it.cantidad, 10) || 0), 0),
        [items]
    );

    const setField = (name, value) => setForm((prev) => ({ ...prev, [name]: value }));

    const agregar = () => {
        if (!form.categoria) return toast.error('Selecciona la categoría.');
        if (!form.material) return toast.error('Selecciona el material.');
        if (!form.nombre.trim()) return toast.error('Escribe el nombre o modelo.');

        const cantidad = parseInt(form.cantidad, 10) || 1;
        if (cantidad < 1) return toast.error('La cantidad mínima es 1.');

        setItems((prev) => [
            ...prev,
            {
                ...form,
                nombre: form.nombre.trim(),
                precio: parseFloat(form.precio) || 0,
                costo: parseFloat(form.costo) || 0,
                cantidad,
            },
        ]);

        // Mantener categoría, material y canal para cargar rápido la siguiente pieza
        setForm((prev) => ({
            ...vacio(),
            categoria: prev.categoria,
            material: prev.material,
            canal_venta: prev.canal_venta,
        }));
    };

    const quitar = (index) => {
        setItems((prev) => prev.filter((_, i) => i !== index));
    };

    const guardar = async () => {
        if (items.length === 0) return toast.error('Agrega al menos una pieza.');
        setSaving(true);
        try {
            const fechaISO = new Date(`${fecha}T12:00:00`).toISOString();
            const creados = await productosExternosDB.crearInventarioInicial(
                items.map((it) => ({ ...it, fecha: fechaISO }))
            );
            // Si algún código ya estaba publicado, empuja la nueva cantidad.
            creados.forEach((c) => sincronizarStockSeguro(c.codigo).catch(() => {}));
            setResultado(creados);
            setItems([]);
            toast.success(`${creados.length} productos cargados.`);
        } catch (error) {
            console.error(error);
            toast.error('Error al guardar: ' + (error.message || 'desconocido'));
        } finally {
            setSaving(false);
        }
    };

    const inputClass =
        'w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-1 focus:ring-gray-400';
    const labelClass = 'block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1';

    return (
        <div className="min-h-screen bg-gray-50 pb-24">
            <Toaster position="top-right" />

            <div className="bg-white border-b sticky top-0 z-10">
                <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
                    <Link to="/inventario-home" className="flex items-center gap-2 text-gray-600 text-sm font-semibold">
                        <FaArrowLeft size={13} /> Volver
                    </Link>
                    <div className="text-right">
                        <h1 className="text-sm font-bold text-gray-900 leading-tight">Inventario inicial</h1>
                        <p className="text-[10px] text-gray-400">Carga de piezas físicas · sin fotos</p>
                    </div>
                </div>
            </div>

            <div className="max-w-4xl mx-auto px-4 py-5 space-y-5">
                {resultado && (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
                        <div className="flex items-start gap-3">
                            <FaBoxOpen className="text-emerald-600 mt-0.5" />
                            <div className="flex-1">
                                <p className="text-sm font-bold text-emerald-800">
                                    {resultado.length} productos cargados
                                </p>
                                <p className="text-[11px] text-emerald-700 mt-0.5">
                                    Códigos generados. Ya pueden venderse y etiquetarse.
                                </p>
                                <div className="mt-3 flex flex-wrap gap-2">
                                    {resultado.map((r) => (
                                        <span
                                            key={r.codigo}
                                            className="font-mono text-[11px] font-bold bg-white border border-emerald-200 text-emerald-800 px-2 py-1 rounded"
                                        >
                                            {r.codigo}
                                        </span>
                                    ))}
                                </div>
                                <div className="mt-3 flex flex-wrap gap-2">
                                    <button
                                        onClick={() => navigate('/admin/codigos-qr')}
                                        className="inline-flex items-center gap-1.5 bg-emerald-600 text-white text-xs font-bold px-3 py-2 rounded-lg"
                                    >
                                        <FaQrcode size={12} /> Imprimir etiquetas
                                    </button>
                                    <button
                                        onClick={() => setResultado(null)}
                                        className="text-xs font-semibold text-emerald-700 px-3 py-2"
                                    >
                                        Cargar más piezas
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Formulario de una fila */}
                <div className="bg-white border border-gray-100 rounded-xl p-4 shadow-sm">
                    <div className="flex items-center justify-between mb-3">
                        <h2 className="text-xs font-bold text-gray-700 uppercase tracking-wider">Agregar pieza</h2>
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] text-gray-400 font-semibold uppercase">Fecha</span>
                            <input
                                type="date"
                                value={fecha}
                                onChange={(e) => setFecha(e.target.value)}
                                className="px-2 py-1.5 border border-gray-200 rounded-lg text-xs"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-12 gap-2.5">
                        <div className="md:col-span-2">
                            <label className={labelClass}>Categoría</label>
                            <select value={form.categoria} onChange={(e) => setField('categoria', e.target.value)} className={inputClass}>
                                <option value="">—</option>
                                {categorias.map((c) => (
                                    <option key={c.id} value={c.nombre}>{c.nombre}</option>
                                ))}
                            </select>
                        </div>
                        <div className="md:col-span-2">
                            <label className={labelClass}>Material</label>
                            <select value={form.material} onChange={(e) => setField('material', e.target.value)} className={inputClass}>
                                <option value="">—</option>
                                {materiales.map((m) => (
                                    <option key={m.id} value={m.nombre}>{m.nombre}</option>
                                ))}
                            </select>
                        </div>
                        <div className="col-span-2 md:col-span-3">
                            <label className={labelClass}>Nombre / modelo</label>
                            <input
                                type="text"
                                value={form.nombre}
                                onChange={(e) => setField('nombre', e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && agregar()}
                                placeholder="Ej: arete flor azul"
                                className={inputClass}
                            />
                        </div>
                        <div className="md:col-span-1">
                            <label className={labelClass}>Precio</label>
                            <input
                                type="number"
                                min="0"
                                step="0.5"
                                value={form.precio}
                                onChange={(e) => setField('precio', e.target.value)}
                                placeholder="50"
                                className={inputClass}
                            />
                        </div>
                        <div className="md:col-span-1">
                            <label className={labelClass}>Costo est.</label>
                            <input
                                type="number"
                                min="0"
                                step="0.5"
                                value={form.costo}
                                onChange={(e) => setField('costo', e.target.value)}
                                placeholder="20"
                                className={inputClass}
                            />
                        </div>
                        <div className="md:col-span-1">
                            <label className={labelClass}>Cant.</label>
                            <input
                                type="number"
                                min="1"
                                step="1"
                                value={form.cantidad}
                                onChange={(e) => setField('cantidad', e.target.value)}
                                className={inputClass}
                            />
                        </div>
                        <div className="md:col-span-2 flex items-end">
                            <button
                                type="button"
                                onClick={agregar}
                                className="w-full py-2.5 bg-gray-900 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-gray-800"
                            >
                                <FaPlus size={10} /> Agregar
                            </button>
                        </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                            Canal de venta
                        </label>
                        <select
                            value={form.canal_venta}
                            onChange={(e) => setField('canal_venta', e.target.value)}
                            className="px-3 py-1.5 border border-gray-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-gray-400"
                        >
                            {CANALES.map((c) => (
                                <option key={c.value} value={c.value}>{c.label}</option>
                            ))}
                        </select>
                        <span className="text-[10px] text-gray-400">
                            “Solo WhatsApp” no se publica en la web.
                        </span>
                    </div>

                    <p className="text-[10px] text-gray-400 mt-2">
                        El código se genera solo al guardar (ej. ARE-ALP-001). Una pieza = una unidad.
                        El precio puede quedar en 0: no se podrá vender hasta fijarlo.
                    </p>
                </div>

                {/* Lista pendiente */}
                <div className="bg-white border border-gray-100 rounded-xl shadow-sm overflow-hidden">
                    <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                        <h2 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                            Por guardar
                        </h2>
                        <span className="text-[11px] font-semibold text-gray-500">
                            {items.length} productos · {totalUnidades} unidades
                        </span>
                    </div>

                    {items.length === 0 ? (
                        <div className="py-10 text-center text-gray-400 text-xs">
                            Aún no agregaste piezas.
                        </div>
                    ) : (
                        <div className="divide-y divide-gray-50">
                            {items.map((it, index) => (
                                <div key={index} className="px-4 py-2.5 flex items-center gap-3 text-xs">
                                    <div className="flex-1 min-w-0">
                                        <p className="font-semibold text-gray-800 truncate">{it.nombre}</p>
                                        <p className="text-[10px] text-gray-400 uppercase tracking-wide">
                                            {it.categoria} · {it.material} · S/ {Number(it.precio).toFixed(2)}
                                            {it.costo > 0 ? ` · costo S/ ${Number(it.costo).toFixed(2)}` : ''}
                                        </p>
                                        <p className="text-[10px] text-gray-400">
                                            {etiquetaCanal(it.canal_venta)}
                                        </p>
                                    </div>
                                    <span className="font-bold text-gray-700 whitespace-nowrap">×{it.cantidad}</span>
                                    <button
                                        onClick={() => quitar(index)}
                                        className="text-red-400 hover:text-red-600 p-1"
                                        title="Quitar"
                                    >
                                        <FaTrash size={11} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}

                    {items.length > 0 && (
                        <div className="px-4 py-3 bg-gray-50 border-t border-gray-100 flex justify-end">
                            <button
                                onClick={guardar}
                                disabled={saving}
                                className="inline-flex items-center gap-2 bg-teal-600 text-white text-xs font-bold px-4 py-2.5 rounded-lg hover:bg-teal-700 disabled:opacity-50"
                            >
                                <FaSave size={12} /> {saving ? 'Guardando...' : 'Guardar inventario'}
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
