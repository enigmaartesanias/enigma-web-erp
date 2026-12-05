import React from 'react';
import { FaTimes, FaHammer, FaSpinner, FaCheck, FaExclamationTriangle } from 'react-icons/fa';
import { MERMAS_DISPONIBLES } from '../constantes.js';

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

    const cantidad = parseInt(itemToFinish.cantidad) || 1;
    const nombreProducto = (itemToFinish.nombre_producto || `${itemToFinish.tipo_producto} · ${itemToFinish.metal}`).toUpperCase();
    const isValid = calculoAvanzadoLive.isValid;
    const stockOk = calculoAvanzadoLive.stockSuficiente;
    const mermaActual = Number(calculoAvanzadoLive.mermaPorcentaje) || 0;

    return (
        <div
            className="fixed inset-0 flex items-center justify-center p-2 sm:p-4 animate-in fade-in overflow-y-auto"
            style={{ zIndex: 70, backgroundColor: 'rgba(9, 9, 12, 0.78)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }}
        >
            <div className="bg-white rounded-2xl shadow-2xl w-full my-auto flex flex-col border border-gray-300 overflow-hidden" style={{ maxWidth: '410px', maxHeight: '92vh' }}>
                {/* Header compacto con inline-styles anti-override */}
                <div
                    style={{ backgroundColor: '#0f172a', color: '#ffffff' }}
                    className="px-3.5 py-2.5 flex justify-between items-start flex-shrink-0"
                >
                    <div className="min-w-0 pr-2">
                        <span style={{ color: '#34d399', fontSize: '9px' }} className="font-bold uppercase tracking-wider block">
                            Finalizar Fabricación
                        </span>
                        <h3 style={{ color: '#ffffff' }} className="text-xs sm:text-sm font-bold tracking-wide uppercase leading-snug mt-0.5 break-words">
                            {nombreProducto}
                        </h3>
                        <div className="flex flex-wrap gap-1 mt-1.5">
                            <span style={{ backgroundColor: '#1e293b', color: '#f1f5f9', borderColor: '#334155', fontSize: '9px' }} className="px-1.5 py-0.5 border rounded uppercase font-medium">
                                {itemToFinish.metal}
                            </span>
                            <span style={{ backgroundColor: '#1e293b', color: '#f1f5f9', borderColor: '#334155', fontSize: '9px' }} className="px-1.5 py-0.5 border rounded font-medium">
                                {cantidad} pieza(s)
                            </span>
                            <span style={{ backgroundColor: '#78350f', color: '#fef3c7', borderColor: '#92400e', fontSize: '9px' }} className="px-1.5 py-0.5 border rounded font-medium">
                                Comp: {itemToFinish.complejidad || 'Normal'}
                            </span>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        style={{ color: '#94a3b8' }}
                        className="hover:text-white p-1 flex-shrink-0"
                    >
                        <FaTimes size={14} />
                    </button>
                </div>

                {/* Scrollable Body compacto */}
                <div className="p-3 space-y-2.5 overflow-y-auto flex-1">
                    {/* CAMPOS DE TRABAJO REAL */}
                    <div style={{ backgroundColor: '#f8fafc' }} className="p-2.5 sm:p-3 rounded-xl border border-gray-200 space-y-2">
                        <h4 className="font-semibold text-gray-800 uppercase tracking-tight flex items-center gap-1.5" style={{ fontSize: '10px' }}>
                            <FaHammer className="text-gray-600" size={10} /> Datos de Trabajo Real
                        </h4>

                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label className="block font-semibold text-gray-700 uppercase mb-1" style={{ fontSize: '10px' }}>Horas trabajo *</label>
                                <div className="relative">
                                    <input
                                        type="number" step="0.1" min="0.1" placeholder="Ej: 1.5" required
                                        value={costosFormData.horas_trabajo_real}
                                        onChange={(e) => setCostosFormData(prev => ({ ...prev, horas_trabajo_real: e.target.value }))}
                                        style={{ backgroundColor: '#ffffff', color: '#0f172a' }}
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 font-bold text-xs sm:text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                                    />
                                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 font-medium" style={{ fontSize: '10px' }}>hrs</span>
                                </div>
                            </div>

                            <div>
                                <label className="block font-semibold text-gray-700 uppercase mb-1" style={{ fontSize: '10px' }}>Insumos extra (S/)</label>
                                <div className="relative">
                                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 font-semibold" style={{ fontSize: '10px' }}>S/</span>
                                    <input
                                        type="number" step="0.50" min="0" placeholder="0.00"
                                        value={costosFormData.costo_insumos_extra}
                                        onChange={(e) => setCostosFormData(prev => ({ ...prev, costo_insumos_extra: e.target.value }))}
                                        style={{ backgroundColor: '#ffffff', color: '#0f172a' }}
                                        className="w-full pl-7 pr-2.5 py-1.5 rounded-lg border border-gray-300 font-bold text-xs sm:text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Peso en Gramos + Merma */}
                        <div>
                            <div className="flex justify-between items-center mb-1">
                                <label className="font-semibold text-gray-600 uppercase" style={{ fontSize: '9px' }}>Peso Total Lote (g)</label>
                                <span className="text-gray-500 font-normal" style={{ fontSize: '9px' }}>Metal: S/ {calculoAvanzadoLive.precio100g.toFixed(4)} / 100 g</span>
                            </div>
                            <input
                                type="number" step="0.01" min="0" placeholder="0.00"
                                value={costosFormData.peso_material_gramos}
                                onChange={(e) => setCostosFormData(prev => ({ ...prev, peso_material_gramos: e.target.value }))}
                                style={{ backgroundColor: '#ffffff', color: '#0f172a' }}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs font-medium"
                            />
                            <div className="flex items-center justify-between mt-1.5 gap-2">
                                <span className="text-gray-500 font-semibold uppercase" style={{ fontSize: '9px' }}>Merma</span>
                                <div className="flex gap-1">
                                    {MERMAS_DISPONIBLES.map((pct) => (
                                        <button
                                            key={pct}
                                            type="button"
                                            onClick={() => setCostosFormData(prev => ({ ...prev, merma_porcentaje: String(pct) }))}
                                            style={{
                                                fontSize: '10px',
                                                backgroundColor: mermaActual === pct ? '#065f46' : '#ffffff',
                                                color: mermaActual === pct ? '#ffffff' : '#334155',
                                                borderColor: mermaActual === pct ? '#065f46' : '#cbd5e1'
                                            }}
                                            className="px-2 py-0.5 border rounded-lg font-bold"
                                        >
                                            {pct}%
                                        </button>
                                    ))}
                                </div>
                            </div>
                            {!stockOk && (
                                <div className="mt-1.5 flex items-start gap-1 text-red-600" style={{ fontSize: '9px' }}>
                                    <FaExclamationTriangle size={9} className="mt-0.5 flex-shrink-0" />
                                    <span>
                                        Stock insuficiente: hay {calculoAvanzadoLive.stockDisponible.toFixed(2)} g y se requieren {calculoAvanzadoLive.pesoConMerma.toFixed(2)} g. Registra un ingreso en Materiales.
                                    </span>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* TARJETA DE CÁLCULO EN VIVO */}
                    <div style={{ backgroundColor: '#ffffff' }} className="rounded-xl p-2.5 sm:p-3 border border-gray-200 shadow-sm space-y-2">
                        <div className="font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-100 pb-1 flex justify-between items-center" style={{ fontSize: '10px' }}>
                            <span>Cálculo en Vivo</span>
                            <span className="text-gray-500 font-normal">{cantidad} {cantidad === 1 ? 'unidad' : 'unidades'}</span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-gray-600">
                            <div style={{ backgroundColor: '#f8fafc' }} className="p-2 rounded-lg border border-gray-100">
                                <span className="text-gray-500 block uppercase font-normal" style={{ fontSize: '9px' }}>Costo base</span>
                                <span className="font-semibold text-gray-800 text-xs">S/ {calculoAvanzadoLive.costoBase.toFixed(2)}</span>
                            </div>
                            <div style={{ backgroundColor: '#fffbeb', borderColor: '#fde68a' }} className="p-2 rounded-lg border">
                                <span className="text-amber-700 block uppercase font-normal" style={{ fontSize: '9px' }}>Merma {mermaActual}%</span>
                                <span className="font-semibold text-amber-800 text-xs">S/ {calculoAvanzadoLive.costoMerma.toFixed(2)}</span>
                            </div>
                            <div style={{ backgroundColor: '#f8fafc' }} className="p-2 rounded-lg border border-gray-100">
                                <span className="text-gray-500 block uppercase font-normal" style={{ fontSize: '9px' }}>Material total</span>
                                <span className="font-semibold text-gray-800 text-xs">S/ {calculoAvanzadoLive.costoMetal.toFixed(2)}</span>
                            </div>
                            <div style={{ backgroundColor: '#f8fafc' }} className="p-2 rounded-lg border border-gray-100">
                                <span className="text-gray-500 block uppercase font-normal" style={{ fontSize: '9px' }}>Mano Obra + Desgaste</span>
                                <span className="font-semibold text-gray-800 text-xs">S/ {(calculoAvanzadoLive.costoManoObra + calculoAvanzadoLive.costoDesgaste).toFixed(2)}</span>
                            </div>
                        </div>
                        <div className="text-center text-gray-500" style={{ fontSize: '9px' }}>
                            Consumo real: <span className="font-semibold text-gray-700">{calculoAvanzadoLive.pesoConMerma.toFixed(2)} g</span> (incluye merma)
                        </div>

                        {/* Costo Unitario Resultante destacado */}
                        <div style={{ backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' }} className="p-2 rounded-xl border flex items-center justify-between px-3">
                            <span style={{ color: '#065f46', fontSize: '10px' }} className="font-bold uppercase tracking-tight">Costo Unitario</span>
                            <span style={{ color: '#047857' }} className="text-base sm:text-lg font-extrabold">S/ {calculoAvanzadoLive.costoUnitarioCalculado.toFixed(2)}</span>
                        </div>

                        {/* Precio de Venta Sugerido - Minimalista */}
                        <div className="text-center">
                            <span className="text-gray-500 font-normal" style={{ fontSize: '10px' }}>
                                Precio sugerido: <span className="font-semibold text-gray-700">S/ {calculoAvanzadoLive.precioSugeridoUnitario.toFixed(2)}</span>
                            </span>
                        </div>
                    </div>
                </div>

                {/* FOOTER */}
                <div style={{ backgroundColor: '#f8fafc' }} className="p-2.5 sm:p-3 border-t border-gray-200 flex gap-2.5 flex-shrink-0">
                    <button
                        type="button"
                        onClick={onClose}
                        style={{ backgroundColor: '#ffffff', color: '#334155', borderColor: '#cbd5e1', fontSize: '11px' }}
                        className="flex-1 py-2 border hover:bg-gray-100 rounded-xl font-semibold uppercase"
                    >
                        Cancelar
                    </button>

                    <button
                        type="button"
                        onClick={onConfirm}
                        disabled={loading || !isValid}
                        style={{
                            fontSize: '11px',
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
                                <FaSpinner className="animate-spin text-white" size={12} />
                                <span style={{ color: '#ffffff' }} className="font-bold">Procesando...</span>
                            </>
                        ) : (
                            <>
                                <FaCheck style={{ color: '#ffffff' }} size={13} />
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
