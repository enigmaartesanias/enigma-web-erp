import React from 'react';
import { FaTimes, FaHammer, FaSpinner, FaCheck, FaExclamationTriangle } from 'react-icons/fa';
import { MERMAS_DISPONIBLES, MARGEN_PRECIO, REPARTO_UTILIDAD } from '../constantes.js';

// Número corto para ayudas: 20.00 -> "20", 5.50 -> "5.5", 39.98 -> "39.98"
const fmtCorto = (n) => String(Number(Number(n || 0).toFixed(2)));

const CostosModal = ({
    isOpen,
    itemToFinish,
    costosFormData,
    setCostosFormData,
    calculoAvanzadoLive,
    loading,
    onClose,
    onConfirm
}) => {
    if (!isOpen || !itemToFinish) return null;

    const cantidad = parseInt(itemToFinish.cantidad, 10) || 1;
    const variasPiezas = cantidad > 1;
    const nombreProducto = (itemToFinish.nombre_producto || `${itemToFinish.tipo_producto} · ${itemToFinish.metal}`).toUpperCase();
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
        horasTotales,
        precioVenta,
        precioTotal,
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
    const mostrarBarra = precioVenta > 0 && estadoUtilidad !== 'bajo_costo';
    const repartoFilas = [
        { label: 'Reinversión', pct: REPARTO_UTILIDAD.reinversion, lote: repartoUtilidad.reinversion },
        { label: 'Ahorro', pct: REPARTO_UTILIDAD.ahorro, lote: repartoUtilidad.ahorro },
        { label: 'Retiro', pct: REPARTO_UTILIDAD.retiro, lote: repartoUtilidad.retiro }
    ];

    const inputClass = 'w-full py-1.5 rounded-lg border border-gray-300 font-bold text-sm focus:ring-2 focus:ring-emerald-500 outline-none';
    const inputStyle = { backgroundColor: '#ffffff', color: '#0f172a' };

    return (
        <div
            className="fixed inset-0 flex items-center justify-center p-2 sm:p-4 animate-in fade-in overflow-y-auto"
            style={{ zIndex: 70, backgroundColor: 'rgba(9, 9, 12, 0.78)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }}
        >
            <div className="bg-white rounded-2xl shadow-2xl w-full my-auto flex flex-col border border-gray-300 overflow-hidden" style={{ maxWidth: '500px', maxHeight: '90vh' }}>
                {/* Header compacto */}
                <div
                    style={{ backgroundColor: '#0f172a', color: '#ffffff' }}
                    className="px-3 py-2.5 flex justify-between items-start flex-shrink-0"
                >
                    <div className="min-w-0 pr-2">
                        <span style={{ color: '#34d399', fontSize: '10px' }} className="font-bold uppercase tracking-wider block">
                            Finalizar Fabricación
                        </span>
                        <h3 style={{ color: '#ffffff' }} className="text-sm font-bold tracking-wide uppercase leading-snug mt-0.5 break-words">
                            {nombreProducto}
                        </h3>
                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                            <span style={{ backgroundColor: '#1e293b', color: '#f1f5f9', borderColor: '#334155', fontSize: '11px' }} className="px-2 py-0.5 border rounded uppercase font-semibold">
                                {itemToFinish.metal}
                            </span>
                            <span style={{ backgroundColor: '#1e293b', color: '#f1f5f9', borderColor: '#334155', fontSize: '11px' }} className="px-2 py-0.5 border rounded font-semibold">
                                {cantidad} {cantidad === 1 ? 'pieza' : 'piezas'}
                            </span>
                            <span style={{ backgroundColor: '#78350f', color: '#fef3c7', borderColor: '#92400e', fontSize: '11px' }} className="px-2 py-0.5 border rounded font-semibold">
                                Comp: {itemToFinish.complejidad || 'Normal'}
                            </span>
                            {precioBloqueado && (
                                <span
                                    style={{ backgroundColor: '#064e3b', color: '#d1fae5', borderColor: '#065f46', fontSize: '11px' }}
                                    className="px-2 py-0.5 border rounded font-bold"
                                    title="Precio real de la línea del pedido (no editable)"
                                >
                                    Precio: S/ {fmtCorto(precioVenta)} c/u{variasPiezas ? ` · S/ ${fmtCorto(precioTotal)} lote` : ''}
                                </span>
                            )}
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        style={{ color: '#94a3b8' }}
                        className="hover:text-white p-1 flex-shrink-0"
                        aria-label="Cerrar"
                    >
                        <FaTimes size={16} />
                    </button>
                </div>

                {/* Scrollable Body */}
                <div className="p-3 space-y-2 overflow-y-auto flex-1">
                    {/* CAMPOS DE TRABAJO REAL */}
                    <div style={{ backgroundColor: '#f8fafc' }} className="p-2.5 rounded-xl border border-gray-200 space-y-2">
                        <h4 className="font-bold text-gray-800 uppercase tracking-tight flex items-center gap-1.5" style={{ fontSize: '11px' }}>
                            <FaHammer className="text-gray-600" size={12} /> Datos de trabajo real
                        </h4>

                        <div className="grid grid-cols-2 gap-2 items-start">
                            <div>
                                <label
                                    className="block font-semibold text-gray-700 uppercase mb-1"
                                    style={{ fontSize: '11px' }}
                                    title="Horas de trabajo por pieza"
                                >
                                    Horas c/u *
                                </label>
                                <div className="relative">
                                    <input
                                        type="number" inputMode="decimal" step="0.1" min="0.1" placeholder="Ej: 2" required
                                        value={costosFormData.horas_trabajo_real}
                                        onChange={(e) => setCostosFormData(prev => ({ ...prev, horas_trabajo_real: e.target.value }))}
                                        style={inputStyle}
                                        className={`${inputClass} pl-2.5 pr-7`}
                                    />
                                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 font-semibold" style={{ fontSize: '11px' }}>h</span>
                                </div>
                            </div>

                            <div>
                                <label
                                    className="block font-semibold text-gray-700 uppercase mb-1"
                                    style={{ fontSize: '11px' }}
                                    title="Piedras, cuero, resina, pigmentos, pátina… por pieza"
                                >
                                    Insumos c/u (S/)
                                </label>
                                <div className="relative">
                                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500 font-semibold" style={{ fontSize: '11px' }}>S/</span>
                                    <input
                                        type="number" inputMode="decimal" step="0.50" min="0" placeholder="Ej: 30"
                                        value={costosFormData.costo_insumos_extra}
                                        onChange={(e) => setCostosFormData(prev => ({ ...prev, costo_insumos_extra: e.target.value }))}
                                        style={inputStyle}
                                        className={`${inputClass} pl-8 pr-2.5`}
                                    />
                                </div>
                            </div>
                        </div>

                        {!precioBloqueado && (
                            <div>
                                <label
                                    className="block font-semibold text-gray-700 uppercase mb-1"
                                    style={{ fontSize: '11px' }}
                                    title={esPedido ? 'Precio real de venta por pieza' : 'Solo referencia visual: no se guarda'}
                                >
                                    {esPedido ? 'Precio real (S/)' : 'Precio ref. (S/)'}
                                </label>
                                <div className="relative">
                                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500 font-semibold" style={{ fontSize: '11px' }}>S/</span>
                                    <input
                                        type="number" inputMode="decimal" step="1" min="0" placeholder={esPedido ? 'Precio del pedido' : 'Ej: 70'}
                                        value={costosFormData.precio_venta}
                                        onChange={(e) => setCostosFormData(prev => ({ ...prev, precio_venta: e.target.value }))}
                                        style={inputStyle}
                                        className={`${inputClass} pl-8 pr-2.5`}
                                    />
                                </div>
                                {esPedido && (
                                    <p className="text-gray-500 mt-1 leading-tight" style={{ fontSize: '11px' }}>
                                        Pedido sin precio registrado · ingresa el precio real
                                    </p>
                                )}
                                {!esPedido && precioVenta > 0 && variasPiezas && (
                                    <p className="text-gray-500 mt-1 leading-tight" style={{ fontSize: '11px' }}>
                                        S/ {fmtCorto(precioVenta)} c/u · S/ {fmtCorto(precioTotal)} lote · referencia
                                    </p>
                                )}
                            </div>
                        )}

                        {/* Decisión única para piezas de stock */}
                        {itemToFinish.tipo_produccion === 'STOCK' && (
                            <label className="flex items-start gap-2 p-2 rounded-lg border border-emerald-200 bg-emerald-50/60 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={Boolean(costosFormData.mostrar_en_web)}
                                    onChange={(e) => setCostosFormData(prev => ({ ...prev, mostrar_en_web: e.target.checked }))}
                                    className="mt-0.5 h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-0"
                                />
                                <span>
                                    <span className="block text-xs font-bold text-gray-800">Mostrar en la web</span>
                                    <span className="block text-gray-500 leading-tight" style={{ fontSize: '11px' }}>
                                        Entra al inventario igual. Si lo marcas, se crea el borrador web para fotos y precio.
                                    </span>
                                </span>
                            </label>
                        )}

                        {/* Peso total del lote + Merma */}
                        <div className="grid grid-cols-2 gap-2 items-start">
                            <div>
                                <div className="flex items-baseline justify-between gap-1 mb-1">
                                    <label className="font-semibold text-gray-700 uppercase" style={{ fontSize: '11px' }}>
                                        Peso lote (g)
                                    </label>
                                    <span className="text-gray-500 font-normal" style={{ fontSize: '10px' }}>
                                        S/ {precio100g.toFixed(2)}/100g
                                    </span>
                                </div>
                                <input
                                    type="number" inputMode="decimal" step="0.01" min="0" placeholder="0.00"
                                    value={costosFormData.peso_material_gramos}
                                    onChange={(e) => setCostosFormData(prev => ({ ...prev, peso_material_gramos: e.target.value }))}
                                    style={inputStyle}
                                    className={`${inputClass} px-2.5`}
                                />
                                {pesoConMerma > 0 && (
                                    <p className="text-gray-500 mt-1 leading-tight" style={{ fontSize: '11px' }}>
                                        Consumo: <span className="font-semibold text-gray-700">{pesoConMerma.toFixed(2)} g</span>
                                        {variasPiezas ? ' (lote, incl. merma)' : ' (incl. merma)'}
                                    </p>
                                )}
                            </div>

                            <div>
                                <label className="block font-semibold text-gray-700 uppercase mb-1" style={{ fontSize: '11px' }}>
                                    Merma
                                </label>
                                <div className="flex gap-1.5">
                                    {MERMAS_DISPONIBLES.map((pct) => (
                                        <button
                                            key={pct}
                                            type="button"
                                            onClick={() => setCostosFormData(prev => ({ ...prev, merma_porcentaje: String(pct) }))}
                                            style={{
                                                fontSize: '12px',
                                                backgroundColor: mermaActual === pct ? '#065f46' : '#ffffff',
                                                color: mermaActual === pct ? '#ffffff' : '#334155',
                                                borderColor: mermaActual === pct ? '#065f46' : '#cbd5e1'
                                            }}
                                            className="flex-1 py-1.5 border rounded-lg font-bold"
                                        >
                                            {pct}%
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {variasPiezas && (
                            <p className="text-gray-500 leading-tight" style={{ fontSize: '11px' }}>
                                Lote ({cantidad}):
                                {horasTotales > 0 ? ` ${fmtCorto(horasTotales)} h` : ''}
                                {insumosExtra > 0 ? ` · insumos S/ ${fmtCorto(insumosExtra)}` : ''}
                                {pesoConMerma > 0 ? ` · consumo ${pesoConMerma.toFixed(2)} g` : ''}
                            </p>
                        )}

                        {!stockOk && (
                            <div className="flex items-start gap-1 text-red-600" style={{ fontSize: '11px' }}>
                                <FaExclamationTriangle size={11} className="mt-0.5 flex-shrink-0" />
                                <span>
                                    Stock insuficiente: hay {calculoAvanzadoLive.stockDisponible.toFixed(2)} g y se necesitan {pesoConMerma.toFixed(2)} g. Registra un ingreso en Materiales.
                                </span>
                            </div>
                        )}
                    </div>

                    {/* TARJETA DE CÁLCULO Y DISTRIBUCIÓN */}
                    <div style={{ backgroundColor: '#ffffff' }} className="rounded-xl p-2.5 border border-gray-200 shadow-sm space-y-2">
                        <div className="font-bold text-gray-800 uppercase tracking-wider border-b border-gray-100 pb-1 flex justify-between items-center" style={{ fontSize: '11px' }}>
                            <span>Cálculo en vivo</span>
                            <span className="text-gray-500 font-semibold normal-case">{cantidad} {cantidad === 1 ? 'pieza' : 'piezas'}</span>
                        </div>

                        {/* Tabla de costos */}
                        <table className="w-full" style={{ fontSize: '12px' }}>
                            <thead>
                                <tr className="text-gray-500 uppercase" style={{ fontSize: '10px' }}>
                                    <th className="text-left font-semibold pb-1">Detalle</th>
                                    <th className="text-right font-semibold pb-1">Por pieza</th>
                                    {variasPiezas && (
                                        <th className="text-right font-semibold pb-1">Lote ({cantidad})</th>
                                    )}
                                </tr>
                            </thead>
                            <tbody className="text-gray-700">
                                {filas.map((fila) => (
                                    <tr key={fila.label} className="border-t border-gray-100">
                                        <td className="py-1">{fila.label}</td>
                                        <td className="py-1 text-right font-medium text-gray-700">
                                            S/ {(fila.lote / cantidad).toFixed(2)}
                                        </td>
                                        {variasPiezas && (
                                            <td className="py-1 text-right font-medium text-gray-700">
                                                S/ {fila.lote.toFixed(2)}
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>

                        {/* Costo por pieza vs costo total del lote */}
                        {variasPiezas ? (
                            <div className="grid grid-cols-2 gap-2">
                                <div style={{ backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' }} className="p-2 rounded-lg border px-2.5">
                                    <span style={{ color: '#065f46', fontSize: '10px' }} className="font-bold uppercase tracking-tight block">Costo por pieza</span>
                                    <span style={{ color: '#047857' }} className="text-lg font-extrabold leading-tight block">S/ {costoUnitarioCalculado.toFixed(2)}</span>
                                </div>
                                <div style={{ backgroundColor: '#eff6ff', borderColor: '#bfdbfe' }} className="p-2 rounded-lg border px-2.5">
                                    <span style={{ color: '#1d4ed8', fontSize: '10px' }} className="font-bold uppercase tracking-tight block">Costo lote ({cantidad})</span>
                                    <span style={{ color: '#1e40af' }} className="text-lg font-extrabold leading-tight block">S/ {costoTotalLote.toFixed(2)}</span>
                                </div>
                            </div>
                        ) : (
                            <div style={{ backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' }} className="p-2 rounded-lg border flex items-center justify-between px-2.5">
                                <span style={{ color: '#065f46', fontSize: '11px' }} className="font-bold uppercase tracking-tight">Costo por pieza</span>
                                <span style={{ color: '#047857' }} className="text-lg font-extrabold">S/ {costoUnitarioCalculado.toFixed(2)}</span>
                            </div>
                        )}

                        {/* Precio sugerido compacto */}
                        <div className="flex items-center justify-between gap-2 border-t border-gray-100 pt-1.5" style={{ fontSize: '11px' }}>
                            <span className="text-gray-500">
                                Precio sugerido (+{Math.round((MARGEN_PRECIO - 1) * 100)}% costo)
                            </span>
                            <span className="font-semibold text-gray-700 text-right">
                                S/ {precioSugeridoUnitario.toFixed(2)} c/u
                                {variasPiezas ? ` · S/ ${precioSugeridoLote.toFixed(2)} lote` : ''}
                            </span>
                        </div>

                        {precioVenta > 0 && (
                            <div className="space-y-1.5 border-t border-gray-100 pt-2">
                                <div className="flex items-center justify-between">
                                    <span className="font-bold text-gray-800 uppercase tracking-wider" style={{ fontSize: '11px' }}>Distribución del precio</span>
                                    <span className="font-bold text-gray-700" style={{ fontSize: '11px' }}>S/ {precioVenta.toFixed(2)} c/u</span>
                                </div>

                                {mostrarBarra && (
                                    <div className="flex h-1.5 w-full rounded-full overflow-hidden bg-gray-100">
                                        {pozos.filter(p => p.unit > 0.0001).map(p => {
                                            const ancho = Math.max(0, Math.min(100, pctDelPrecio(p.unit)));
                                            return (
                                                <div
                                                    key={p.key}
                                                    title={`${p.label}: ${ancho.toFixed(1)}%`}
                                                    style={{ width: `${ancho}%`, backgroundColor: p.color }}
                                                />
                                            );
                                        })}
                                    </div>
                                )}

                                <table className="w-full" style={{ fontSize: '12px' }}>
                                    <thead>
                                        <tr className="text-gray-500 uppercase" style={{ fontSize: '10px' }}>
                                            <th className="text-left font-semibold pb-0.5">Se reparte en</th>
                                            <th className="text-right font-semibold pb-0.5">Por pieza</th>
                                            {variasPiezas && (
                                                <th className="text-right font-semibold pb-0.5">Lote ({cantidad})</th>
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
                                            const detallePct = esUtilidad
                                                ? (estadoUtilidad === 'bajo_costo'
                                                    ? 'insuficiente'
                                                    : `${pctDelPrecio(p.unit).toFixed(1)}% · margen ${margenPct.toFixed(0)}%`)
                                                : `${pctDelPrecio(p.unit).toFixed(1)}%`;
                                            return (
                                                <tr key={p.key} className="border-t border-gray-100">
                                                    <td className="py-1">
                                                        <div className="flex items-center gap-1.5 min-w-0">
                                                            <span className="inline-block w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: p.color }} />
                                                            <span className={`truncate ${esUtilidad ? 'font-bold' : ''}`}>{p.label}</span>
                                                            <span className="text-gray-400 flex-shrink-0" style={{ fontSize: '10px' }}>{detallePct}</span>
                                                        </div>
                                                    </td>
                                                    <td className={`py-1 text-right align-middle ${claseValor} ${esUtilidad ? 'text-sm' : ''}`}>
                                                        S/ {valorUnit.toFixed(2)}
                                                    </td>
                                                    {variasPiezas && (
                                                        <td className={`py-1 text-right align-middle ${claseValor} ${esUtilidad ? 'text-sm' : ''}`}>
                                                            S/ {valorLote.toFixed(2)}
                                                        </td>
                                                    )}
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                    <tfoot>
                                        <tr className="border-t-2 border-gray-200">
                                            <td className="pt-1.5 font-bold text-gray-800 uppercase" style={{ fontSize: '11px' }}>Precio total</td>
                                            <td className="pt-1.5 text-right font-extrabold text-gray-900 text-base">S/ {precioVenta.toFixed(2)}</td>
                                            {variasPiezas && (
                                                <td className="pt-1.5 text-right font-extrabold text-gray-900 text-base">S/ {precioTotal.toFixed(2)}</td>
                                            )}
                                        </tr>
                                    </tfoot>
                                </table>

                                {estadoUtilidad === 'bajo_costo' && (
                                    <div style={{ backgroundColor: '#fef2f2', borderColor: '#fecaca' }} className="rounded-lg border p-2 text-red-700 leading-snug">
                                        <span style={{ fontSize: '11px' }}>
                                            <strong>Precio por debajo del costo.</strong> Faltan S/ {Math.abs(utilidadUnit).toFixed(2)} c/u
                                            {variasPiezas ? ` (S/ ${Math.abs(utilidadLote).toFixed(2)} lote)` : ''}. No hay utilidad.
                                        </span>
                                    </div>
                                )}

                                {estadoUtilidad === 'sin_utilidad' && (
                                    <div style={{ backgroundColor: '#fffbeb', borderColor: '#fde68a' }} className="rounded-lg border p-2 text-amber-800 leading-snug">
                                        <span style={{ fontSize: '11px' }}>
                                            <strong>Sin utilidad.</strong> El precio solo cubre costos y tu sueldo. No queda para ahorro ni reinversión.
                                        </span>
                                    </div>
                                )}

                                {estadoUtilidad === 'ok' && (
                                    <div
                                        style={{ backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' }}
                                        className="rounded-lg border p-1.5 grid grid-cols-3 gap-1"
                                        title="Solo referencia visual: el dinero real se reparte cuando el pedido esté cobrado."
                                    >
                                        {repartoFilas.map(fila => (
                                            <div key={fila.label} className="text-center min-w-0">
                                                <div className="font-bold uppercase text-emerald-800 truncate" style={{ fontSize: '10px' }}>
                                                    {fila.label} {fila.pct}%
                                                </div>
                                                <div className="font-bold text-emerald-900" style={{ fontSize: '11px' }}>
                                                    S/ {(fila.lote / cantidad).toFixed(2)}
                                                </div>
                                                {variasPiezas && (
                                                    <div className="text-emerald-700 leading-tight" style={{ fontSize: '10px' }}>
                                                        S/ {fila.lote.toFixed(2)} lote
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <div className="flex items-center justify-between text-gray-600 pt-1 border-t border-gray-100" style={{ fontSize: '11px' }}>
                                    <span>Tu hora real</span>
                                    <span className="font-bold text-gray-800">
                                        {horasPorPieza > 0 ? `S/ ${tarifaHoraReal.toFixed(2)} / h` : '—'}
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* FOOTER fijo */}
                <div style={{ backgroundColor: '#f8fafc' }} className="border-t border-gray-200 flex-shrink-0 p-2.5 flex gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        style={{ backgroundColor: '#ffffff', color: '#334155', borderColor: '#cbd5e1', fontSize: '12px' }}
                        className="flex-1 py-2 border hover:bg-gray-100 rounded-xl font-semibold uppercase"
                    >
                        Cancelar
                    </button>

                    <button
                        type="button"
                        onClick={onConfirm}
                        disabled={loading || !isValid}
                        style={{
                            fontSize: '12px',
                            ...(isValid
                                ? { backgroundColor: '#059669', color: '#ffffff', borderColor: '#047857' }
                                : { backgroundColor: '#334155', color: '#ffffff', borderColor: '#1e293b' })
                        }}
                        className={`flex-[2] py-2 px-3 rounded-xl font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 shadow-sm ${
                            isValid ? 'cursor-pointer active:scale-95' : 'cursor-not-allowed opacity-90'
                        }`}
                    >
                        {loading ? (
                            <>
                                <FaSpinner className="animate-spin text-white" size={14} />
                                <span style={{ color: '#ffffff' }} className="font-bold">Procesando...</span>
                            </>
                        ) : (
                            <>
                                <FaCheck style={{ color: '#ffffff' }} size={14} />
                                <span style={{ color: '#ffffff' }} className="font-bold">
                                    Confirmar y Finalizar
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
