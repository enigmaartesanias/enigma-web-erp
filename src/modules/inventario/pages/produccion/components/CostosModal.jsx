import React, { useEffect, useState } from 'react';
import {
    FaTimes,
    FaHammer,
    FaSpinner,
    FaCheck,
    FaExclamationTriangle,
    FaChevronDown,
    FaChevronUp
} from 'react-icons/fa';
import { MERMAS_DISPONIBLES, REPARTO_UTILIDAD } from '../constantes.js';

// Número corto para etiquetas: 20.00 -> "20", 5.50 -> "5.5", 39.98 -> "39.98"
const fmtCorto = (n) => String(Number(Number(n || 0).toFixed(2)));

const inputStyle = {
    backgroundColor: '#ffffff',
    color: '#0f172a',
    fontSize: '16px',
    fontWeight: 700,
    minHeight: '48px'
};

const labelStyle = {
    fontSize: '14px',
    fontWeight: 600,
    color: '#374151'
};

const hintStyle = {
    fontSize: '13px',
    lineHeight: 1.35
};

const CostosModal = ({
    isOpen,
    itemToFinish,
    costosFormData,
    setCostosFormData,
    calculoAvanzadoLive,
    destino = 'stock_web',
    onCambiarDestino,
    loading,
    onClose,
    onConfirm
}) => {
    const [mostrarDesglose, setMostrarDesglose] = useState(false);

    useEffect(() => {
        if (isOpen) setMostrarDesglose(false);
    }, [isOpen, itemToFinish?.id_produccion]);

    if (!isOpen || !itemToFinish) return null;

    const cantidad = parseInt(itemToFinish.cantidad, 10) || 1;
    const variasPiezas = cantidad > 1;
    const nombreProducto = itemToFinish.nombre_producto
        || `${itemToFinish.tipo_producto} · ${itemToFinish.metal}`;
    const isValid = calculoAvanzadoLive.isValid;
    const stockOk = calculoAvanzadoLive.stockSuficiente;
    const mermaActual = Number(calculoAvanzadoLive.mermaPorcentaje) || 0;

    const {
        costoBase,
        costoMerma,
        costoMetal,
        insumosExtra,
        costoManoObra,
        costoDesgaste,
        costoTotalLote,
        costoUnitarioCalculado,
        precioSugeridoUnitario,
        precioSugeridoLote,
        horasPorPieza,
        precioVenta,
        ganancia,
        gananciaTotal,
        margenPct,
        tarifaHoraReal,
        bajoCosto,
        estadoUtilidad,
        repartoUtilidad,
        precio100g,
        pesoConMerma
    } = calculoAvanzadoLive;

    const filas = [
        { label: 'Metal base', lote: costoBase },
        { label: `Merma ${mermaActual}%`, lote: costoMerma },
        { label: 'Insumos', lote: insumosExtra },
        { label: 'Mano de obra', lote: costoManoObra },
        { label: 'Desgaste', lote: costoDesgaste }
    ];

    // Precio de venta: en PEDIDO viene de la línea del pedido (solo lectura).
    const esPedido = itemToFinish.tipo_produccion === 'PEDIDO';
    const precioDelPedido = Number(itemToFinish.precio_venta_unitario) || 0;
    const precioBloqueado = esPedido && precioDelPedido > 0;
    const faltaPrecio = !precioBloqueado && !(Number(costosFormData.precio_venta) > 0);
    const puedeConfirmar = isValid && !faltaPrecio;

    // Utilidad "limpia" para mostrar (evita -0.00 por redondeo)
    const utilidadUnit = Math.abs(ganancia) < 0.005 ? 0 : ganancia;
    const utilidadLote = Math.abs(gananciaTotal) < 0.005 ? 0 : gananciaTotal;

    const pozos = [
        { key: 'materiales', label: 'Materiales', unit: costoMetal / cantidad, lote: costoMetal, color: '#b45309' },
        { key: 'insumos', label: 'Insumos', unit: insumosExtra / cantidad, lote: insumosExtra, color: '#7c3aed' },
        { key: 'sueldo', label: 'Tu sueldo', unit: costoManoObra / cantidad, lote: costoManoObra, color: '#2563eb' },
        { key: 'desgaste', label: 'Desgaste', unit: costoDesgaste / cantidad, lote: costoDesgaste, color: '#64748b' },
        { key: 'utilidad', label: 'Utilidad', unit: utilidadUnit, lote: utilidadLote, color: bajoCosto ? '#dc2626' : '#059669' }
    ];
    const pctDelPrecio = (montoUnitario) => (precioVenta > 0 ? (montoUnitario / precioVenta) * 100 : 0);
    const repartoFilas = [
        { label: 'Reinversión', pct: REPARTO_UTILIDAD.reinversion, lote: repartoUtilidad.reinversion },
        { label: 'Ahorro', pct: REPARTO_UTILIDAD.ahorro, lote: repartoUtilidad.ahorro },
        { label: 'Retiro', pct: REPARTO_UTILIDAD.retiro, lote: repartoUtilidad.retiro }
    ];

    const destinoActual = destino || 'stock_web';

    return (
        <div
            className="fixed inset-0 flex items-center justify-center sm:p-4 animate-in fade-in"
            style={{ zIndex: 70, backgroundColor: 'rgba(9, 9, 12, 0.78)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }}
        >
            <div
                className="bg-white w-full max-h-[90vh] sm:max-h-[85vh] rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col border border-gray-300 overflow-hidden"
                style={{ maxWidth: '520px', maxHeight: '90vh' }}
            >
                {/* Encabezado */}
                <div
                    style={{ backgroundColor: '#0f172a', color: '#ffffff' }}
                    className="px-4 py-3 flex justify-between items-start gap-3 flex-shrink-0"
                >
                    <div className="min-w-0">
                        <span style={{ color: '#34d399', fontSize: '12px', fontWeight: 700, letterSpacing: '0.04em' }} className="block">
                            Finalizar fabricación
                        </span>
                        <h3 style={{ color: '#ffffff', fontSize: '18px', lineHeight: 1.25 }} className="font-bold mt-0.5 break-words">
                            {nombreProducto}
                        </h3>
                        <div className="flex flex-wrap gap-2 mt-2">
                            <span style={{ backgroundColor: '#1e293b', color: '#f1f5f9', borderColor: '#334155', fontSize: '12px' }} className="px-2.5 py-1 border rounded-lg font-semibold">
                                {itemToFinish.metal}
                            </span>
                            <span style={{ backgroundColor: '#1e293b', color: '#f1f5f9', borderColor: '#334155', fontSize: '12px' }} className="px-2.5 py-1 border rounded-lg font-semibold">
                                {cantidad} {cantidad === 1 ? 'pieza' : 'piezas'}
                            </span>
                            <span style={{ backgroundColor: '#78350f', color: '#fef3c7', borderColor: '#92400e', fontSize: '12px' }} className="px-2.5 py-1 border rounded-lg font-semibold">
                                Complejidad: {itemToFinish.complejidad || 'Normal'}
                            </span>
                            {precioBloqueado && (
                                <span
                                    style={{ backgroundColor: '#064e3b', color: '#d1fae5', borderColor: '#065f46', fontSize: '12px' }}
                                    className="px-2.5 py-1 border rounded-lg font-bold"
                                    title="Precio real de la línea del pedido (no editable)"
                                >
                                    Precio: S/ {fmtCorto(precioVenta)} c/u
                                </span>
                            )}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        style={{ color: '#94a3b8', minWidth: '40px', minHeight: '40px' }}
                        className="hover:text-white flex items-center justify-center flex-shrink-0 rounded-lg"
                        aria-label="Cerrar"
                    >
                        <FaTimes size={18} />
                    </button>
                </div>

                {/* Contenido desplazable */}
                <div className="p-4 space-y-4 overflow-y-auto flex-1" style={{ minHeight: 0 }}>
                    {/* Datos del trabajo real */}
                    <div style={{ backgroundColor: '#f8fafc' }} className="p-4 rounded-2xl border border-gray-200 space-y-4">
                        <h4 style={{ fontSize: '14px' }} className="font-bold text-gray-800 flex items-center gap-2">
                            <FaHammer className="text-gray-600" size={14} /> Datos del trabajo
                        </h4>

                        <div className="grid grid-cols-2 gap-3 items-start">
                            <div>
                                <label className="block mb-1" style={labelStyle} title="Horas de trabajo por pieza">
                                    Horas por pieza *
                                </label>
                                <div className="relative">
                                    <input
                                        type="number" inputMode="decimal" step="0.1" min="0.1" placeholder="Ej: 2" required
                                        value={costosFormData.horas_trabajo_real}
                                        onChange={(e) => setCostosFormData(prev => ({ ...prev, horas_trabajo_real: e.target.value }))}
                                        style={inputStyle}
                                        className="w-full rounded-xl border border-gray-300 px-3 py-2 pr-8 font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 font-semibold" style={{ fontSize: '13px' }}>h</span>
                                </div>
                            </div>

                            <div>
                                <label className="block mb-1" style={labelStyle} title="Piedras, cuero, resina, pigmentos, pátina… por pieza">
                                    Insumos por pieza (S/)
                                </label>
                                <div className="relative">
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 font-semibold" style={{ fontSize: '13px' }}>S/</span>
                                    <input
                                        type="number" inputMode="decimal" step="0.50" min="0" placeholder="Ej: 30"
                                        value={costosFormData.costo_insumos_extra}
                                        onChange={(e) => setCostosFormData(prev => ({ ...prev, costo_insumos_extra: e.target.value }))}
                                        style={inputStyle}
                                        className="w-full rounded-xl border border-gray-300 pl-9 pr-3 py-2 font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                </div>
                            </div>
                        </div>

                        {!precioBloqueado && (
                            <div>
                                <label className="block mb-1" style={labelStyle} title={esPedido ? 'Precio real de venta por pieza' : 'Precio de venta por pieza'}>
                                    {esPedido ? 'Precio real por pieza (S/) *' : 'Precio de venta por pieza (S/) *'}
                                </label>
                                <div className="relative">
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 font-semibold" style={{ fontSize: '13px' }}>S/</span>
                                    <input
                                        type="number" inputMode="decimal" step="1" min="0" placeholder={esPedido ? 'Precio del pedido' : 'Ej: 90'}
                                        value={costosFormData.precio_venta}
                                        onChange={(e) => setCostosFormData(prev => ({ ...prev, precio_venta: e.target.value }))}
                                        style={inputStyle}
                                        className="w-full rounded-xl border border-gray-300 pl-9 pr-3 py-2 font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                </div>
                                <p className="mt-1.5 text-gray-600" style={hintStyle}>
                                    Sugerido según costo: <span className="font-semibold text-gray-800">S/ {precioSugeridoUnitario.toFixed(2)} c/u</span>
                                    {variasPiezas ? ` · S/ ${precioSugeridoLote.toFixed(2)} lote` : ''}
                                </p>
                                {esPedido && (
                                    <p className="text-gray-500 mt-1" style={hintStyle}>
                                        Pedido sin precio registrado · ingresa el precio real.
                                    </p>
                                )}
                                {faltaPrecio && (
                                    <p className="mt-1 text-amber-600 font-semibold" style={hintStyle}>
                                        Ingresa el precio de venta para continuar.
                                    </p>
                                )}
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-3 items-start">
                            <div>
                                <label className="block mb-1" style={labelStyle}>
                                    Peso del lote (g)
                                </label>
                                <input
                                    type="number" inputMode="decimal" step="0.01" min="0" placeholder="0.00"
                                    value={costosFormData.peso_material_gramos}
                                    onChange={(e) => setCostosFormData(prev => ({ ...prev, peso_material_gramos: e.target.value }))}
                                    style={inputStyle}
                                    className="w-full rounded-xl border border-gray-300 px-3 py-2 font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                />
                                {pesoConMerma > 0 && (
                                    <p className="text-gray-600 mt-1.5" style={hintStyle}>
                                        Consumo con merma: <span className="font-semibold text-gray-800">{pesoConMerma.toFixed(2)} g</span>
                                        {' · '}material S/ {precio100g.toFixed(2)}/100 g
                                    </p>
                                )}
                            </div>

                            <div>
                                <label className="block mb-1" style={labelStyle}>
                                    Merma
                                </label>
                                <div className="flex gap-2">
                                    {MERMAS_DISPONIBLES.map((pct) => (
                                        <button
                                            key={pct}
                                            type="button"
                                            onClick={() => setCostosFormData(prev => ({ ...prev, merma_porcentaje: String(pct) }))}
                                            style={{
                                                fontSize: '15px',
                                                minHeight: '48px',
                                                backgroundColor: mermaActual === pct ? '#065f46' : '#ffffff',
                                                color: mermaActual === pct ? '#ffffff' : '#334155',
                                                borderColor: mermaActual === pct ? '#065f46' : '#cbd5e1'
                                            }}
                                            className="flex-1 border-2 rounded-xl font-bold"
                                        >
                                            {pct}%
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {!stockOk && (
                            <div
                                className="flex items-start gap-2 text-red-700 bg-red-50 border border-red-200 rounded-xl p-3"
                                style={hintStyle}
                            >
                                <FaExclamationTriangle size={14} className="mt-0.5 flex-shrink-0" />
                                <span>
                                    Stock insuficiente: hay {calculoAvanzadoLive.stockDisponible.toFixed(2)} g y se necesitan {pesoConMerma.toFixed(2)} g. Registra un ingreso en Materiales.
                                </span>
                            </div>
                        )}
                    </div>

                    {/* Resultado principal */}
                    <div className="rounded-2xl border border-gray-200 shadow-sm p-4 space-y-3 bg-white">
                        <h4 style={{ fontSize: '14px' }} className="font-bold text-gray-800">Resultado</h4>

                        {variasPiezas ? (
                            <div className="grid grid-cols-2 gap-3">
                                <div style={{ backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' }} className="p-3 rounded-xl border">
                                    <span style={{ color: '#065f46', fontSize: '12px' }} className="font-bold block">Costo por pieza</span>
                                    <span style={{ color: '#047857', fontSize: '22px' }} className="font-extrabold leading-tight block mt-0.5">
                                        S/ {costoUnitarioCalculado.toFixed(2)}
                                    </span>
                                </div>
                                <div style={{ backgroundColor: '#eff6ff', borderColor: '#bfdbfe' }} className="p-3 rounded-xl border">
                                    <span style={{ color: '#1d4ed8', fontSize: '12px' }} className="font-bold block">Costo del lote ({cantidad})</span>
                                    <span style={{ color: '#1e40af', fontSize: '20px' }} className="font-extrabold leading-tight block mt-0.5">
                                        S/ {costoTotalLote.toFixed(2)}
                                    </span>
                                </div>
                            </div>
                        ) : (
                            <div style={{ backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' }} className="p-3 rounded-xl border flex items-center justify-between gap-3">
                                <span style={{ color: '#065f46', fontSize: '14px' }} className="font-bold">Costo por pieza</span>
                                <span style={{ color: '#047857', fontSize: '24px' }} className="font-extrabold">S/ {costoUnitarioCalculado.toFixed(2)}</span>
                            </div>
                        )}

                        {precioVenta > 0 ? (
                            estadoUtilidad === 'ok' ? (
                                <div style={{ backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' }} className="p-3 rounded-xl border flex items-center justify-between gap-3">
                                    <div className="min-w-0">
                                        <span style={{ color: '#065f46', fontSize: '13px' }} className="font-bold block">Ganancia por pieza</span>
                                        {variasPiezas && (
                                            <span style={{ color: '#047857', fontSize: '12px' }} className="block mt-0.5">
                                                Lote: S/ {utilidadLote.toFixed(2)}
                                            </span>
                                        )}
                                    </div>
                                    <div className="text-right flex-shrink-0">
                                        <span style={{ color: '#047857', fontSize: '22px' }} className="font-extrabold leading-tight block">
                                            S/ {utilidadUnit.toFixed(2)}
                                        </span>
                                        <span style={{ color: '#059669', fontSize: '12px' }} className="font-semibold">
                                            Margen {margenPct.toFixed(0)}%
                                        </span>
                                    </div>
                                </div>
                            ) : estadoUtilidad === 'bajo_costo' ? (
                                <div style={{ backgroundColor: '#fef2f2', borderColor: '#fecaca' }} className="rounded-xl border p-3 text-red-700">
                                    <p style={{ fontSize: '14px', fontWeight: 700 }}>Precio por debajo del costo</p>
                                    <p style={{ fontSize: '13px', lineHeight: 1.4 }} className="mt-1">
                                        Faltan S/ {Math.abs(utilidadUnit).toFixed(2)} c/u
                                        {variasPiezas ? ` (S/ ${Math.abs(utilidadLote).toFixed(2)} lote)` : ''}. No hay utilidad.
                                    </p>
                                </div>
                            ) : (
                                <div style={{ backgroundColor: '#fffbeb', borderColor: '#fde68a' }} className="rounded-xl border p-3 text-amber-800">
                                    <p style={{ fontSize: '14px', fontWeight: 700 }}>Sin utilidad</p>
                                    <p style={{ fontSize: '13px', lineHeight: 1.4 }} className="mt-1">
                                        El precio solo cubre costos y tu sueldo. No queda para ahorro ni reinversión.
                                    </p>
                                </div>
                            )
                        ) : (
                            <p className="text-gray-500" style={hintStyle}>
                                Ingresa el precio de venta para ver la ganancia y el margen.
                            </p>
                        )}
                    </div>

                    {/* Destino: solo para producción STOCK */}
                    {!esPedido && (
                        <div className="rounded-2xl border border-gray-200 p-4 space-y-3 bg-white">
                            <h4 style={{ fontSize: '14px' }} className="font-bold text-gray-800">Destino de la pieza</h4>
                            <div className="grid grid-cols-1 gap-2.5" role="radiogroup" aria-label="Destino de la pieza">
                                {[
                                    {
                                        value: 'stock_web',
                                        title: 'Stock + Web',
                                        desc: 'Ingresa al inventario y abre la ficha web para fotos y publicación.',
                                        recomendado: true
                                    },
                                    {
                                        value: 'solo_stock',
                                        title: 'Solo stock',
                                        desc: 'Ingresa al inventario. No se publica en la web.'
                                    }
                                ].map((opcion) => {
                                    const activo = destinoActual === opcion.value;
                                    return (
                                        <button
                                            key={opcion.value}
                                            type="button"
                                            role="radio"
                                            aria-checked={activo}
                                            onClick={() => onCambiarDestino?.(opcion.value)}
                                            style={{
                                                borderColor: activo ? '#059669' : '#cbd5e1',
                                                backgroundColor: activo ? '#ecfdf5' : '#ffffff',
                                                minHeight: '64px'
                                            }}
                                            className="w-full text-left p-3 rounded-xl border-2 flex items-start gap-3 transition-colors"
                                        >
                                            <span
                                                style={{ borderColor: activo ? '#059669' : '#94a3b8' }}
                                                className="mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0"
                                            >
                                                {activo && <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 block" />}
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className="flex items-center gap-2 flex-wrap">
                                                    <span style={{ fontSize: '15px', fontWeight: 700, color: '#111827' }}>{opcion.title}</span>
                                                    {opcion.recomendado && (
                                                        <span
                                                            style={{ fontSize: '11px', fontWeight: 700 }}
                                                            className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700"
                                                        >
                                                            Recomendado
                                                        </span>
                                                    )}
                                                </span>
                                                <span style={{ fontSize: '12.5px', lineHeight: 1.35, color: '#4b5563' }} className="block mt-0.5">
                                                    {opcion.desc}
                                                </span>
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* Desglose plegable: no carga la pantalla */}
                    <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden">
                        <button
                            type="button"
                            onClick={() => setMostrarDesglose(v => !v)}
                            style={{ minHeight: '48px' }}
                            className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left"
                        >
                            <span style={{ fontSize: '14px', fontWeight: 700, color: '#1f2937' }}>
                                Ver desglose del costo
                            </span>
                            {mostrarDesglose
                                ? <FaChevronUp className="text-gray-500" size={13} />
                                : <FaChevronDown className="text-gray-500" size={13} />}
                        </button>

                        {mostrarDesglose && (
                            <div className="px-4 pb-4 pt-3 border-t border-gray-100 space-y-4">
                                <div>
                                    <p className="font-bold text-gray-700 mb-2" style={{ fontSize: '13px' }}>
                                        Costo del lote{cantidad > 1 ? ` (${cantidad} piezas)` : ''}
                                    </p>
                                    <table className="w-full" style={{ fontSize: '13px' }}>
                                        <thead>
                                            <tr className="text-gray-500" style={{ fontSize: '12px' }}>
                                                <th className="text-left font-semibold pb-1.5">Concepto</th>
                                                <th className="text-right font-semibold pb-1.5">Por pieza</th>
                                                {variasPiezas && (
                                                    <th className="text-right font-semibold pb-1.5">Lote</th>
                                                )}
                                            </tr>
                                        </thead>
                                        <tbody className="text-gray-700">
                                            {filas.map((fila) => (
                                                <tr key={fila.label} className="border-t border-gray-100">
                                                    <td className="py-1.5">{fila.label}</td>
                                                    <td className="py-1.5 text-right font-medium">S/ {(fila.lote / cantidad).toFixed(2)}</td>
                                                    {variasPiezas && (
                                                        <td className="py-1.5 text-right font-medium">S/ {fila.lote.toFixed(2)}</td>
                                                    )}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                {precioVenta > 0 && (
                                    <div>
                                        <p className="font-bold text-gray-700 mb-2" style={{ fontSize: '13px' }}>
                                            Distribución de S/ {precioVenta.toFixed(2)} c/u
                                        </p>
                                        <table className="w-full" style={{ fontSize: '13px' }}>
                                            <thead>
                                                <tr className="text-gray-500" style={{ fontSize: '12px' }}>
                                                    <th className="text-left font-semibold pb-1.5">Se reparte en</th>
                                                    <th className="text-right font-semibold pb-1.5">Por pieza</th>
                                                    {variasPiezas && (
                                                        <th className="text-right font-semibold pb-1.5">Lote</th>
                                                    )}
                                                </tr>
                                            </thead>
                                            <tbody className="text-gray-700">
                                                {pozos.map(p => {
                                                    const esUtilidad = p.key === 'utilidad';
                                                    const valorUnit = esUtilidad ? utilidadUnit : p.unit;
                                                    const valorLote = esUtilidad ? utilidadLote : p.lote;
                                                    const claseValor = esUtilidad
                                                        ? (bajoCosto ? 'text-red-700 font-extrabold' : estadoUtilidad === 'ok' ? 'text-emerald-700 font-extrabold' : 'text-gray-700 font-bold')
                                                        : 'font-medium text-gray-700';
                                                    const detallePct = esUtilidad && estadoUtilidad === 'bajo_costo'
                                                        ? 'insuficiente'
                                                        : `${pctDelPrecio(p.unit).toFixed(1)}%`;
                                                    return (
                                                        <tr key={p.key} className="border-t border-gray-100">
                                                            <td className="py-1.5">
                                                                <div className="flex items-center gap-2 min-w-0">
                                                                    <span className="inline-block w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: p.color }} />
                                                                    <span className={esUtilidad ? 'font-bold' : ''}>{p.label}</span>
                                                                    <span className="text-gray-400 flex-shrink-0" style={{ fontSize: '12px' }}>{detallePct}</span>
                                                                </div>
                                                            </td>
                                                            <td className={`py-1.5 text-right ${claseValor}`}>
                                                                S/ {valorUnit.toFixed(2)}
                                                            </td>
                                                            {variasPiezas && (
                                                                <td className={`py-1.5 text-right ${claseValor}`}>
                                                                    S/ {valorLote.toFixed(2)}
                                                                </td>
                                                            )}
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>

                                        {estadoUtilidad === 'ok' && (
                                            <div
                                                style={{ backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' }}
                                                className="rounded-xl border p-2.5 mt-3 grid grid-cols-3 gap-2"
                                                title="Solo referencia visual: el dinero real se reparte cuando el pedido esté cobrado."
                                            >
                                                {repartoFilas.map(fila => (
                                                    <div key={fila.label} className="text-center min-w-0">
                                                        <div className="font-bold text-emerald-800 truncate" style={{ fontSize: '12px' }}>
                                                            {fila.label} {fila.pct}%
                                                        </div>
                                                        <div className="font-bold text-emerald-900" style={{ fontSize: '13px' }}>
                                                            S/ {(fila.lote / cantidad).toFixed(2)}
                                                        </div>
                                                        {variasPiezas && (
                                                            <div className="text-emerald-700 leading-tight" style={{ fontSize: '11px' }}>
                                                                S/ {fila.lote.toFixed(2)} lote
                                                            </div>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}

                                <div className="flex items-center justify-between text-gray-600 pt-2 border-t border-gray-100" style={{ fontSize: '13px' }}>
                                    <span>Tu hora real</span>
                                    <span className="font-bold text-gray-800">
                                        {horasPorPieza > 0 ? `S/ ${tarifaHoraReal.toFixed(2)} / h` : '—'}
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Pie fijo */}
                <div style={{ backgroundColor: '#f8fafc' }} className="border-t border-gray-200 flex-shrink-0 p-3 flex gap-2.5">
                    <button
                        type="button"
                        onClick={onClose}
                        style={{ backgroundColor: '#ffffff', color: '#334155', borderColor: '#cbd5e1', fontSize: '15px', minHeight: '50px' }}
                        className="flex-1 border-2 hover:bg-gray-100 rounded-xl font-semibold"
                    >
                        Cancelar
                    </button>

                    <button
                        type="button"
                        onClick={onConfirm}
                        disabled={loading || !puedeConfirmar}
                        style={{
                            fontSize: '15px',
                            minHeight: '50px',
                            ...(puedeConfirmar
                                ? { backgroundColor: '#059669', color: '#ffffff', borderColor: '#047857' }
                                : { backgroundColor: '#334155', color: '#ffffff', borderColor: '#1e293b' })
                        }}
                        className={`flex-[2] px-3 rounded-xl font-bold transition-all flex items-center justify-center gap-2 shadow-sm border-2 ${
                            puedeConfirmar ? 'cursor-pointer active:scale-95' : 'cursor-not-allowed opacity-90'
                        }`}
                    >
                        {loading ? (
                            <>
                                <FaSpinner className="animate-spin text-white" size={16} />
                                <span style={{ color: '#ffffff' }}>Procesando...</span>
                            </>
                        ) : (
                            <>
                                <FaCheck style={{ color: '#ffffff' }} size={16} />
                                <span style={{ color: '#ffffff' }}>
                                    {!esPedido && destinoActual === 'stock_web'
                                        ? 'Confirmar y abrir web'
                                        : 'Confirmar y finalizar'}
                                </span>
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default CostosModal;
