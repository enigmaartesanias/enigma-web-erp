import React from 'react';
import { FaTimes } from 'react-icons/fa';

const DetalleModal = ({
    isOpen,
    item: selectedItem,
    onClose
}) => {
    if (!isOpen || !selectedItem) return null;

    const cantDetalle = parseInt(selectedItem.cantidad, 10) || 1;
    const precioUnit = parseFloat(selectedItem.precio_venta_unitario) || 0;
    const precioLote = precioUnit * cantDetalle;
    const utilidadLote = selectedItem.ganancia_estimada_pedido != null
        ? parseFloat(selectedItem.ganancia_estimada_pedido) || 0
        : null;
    const margenLote = precioLote > 0 && utilidadLote != null ? (utilidadLote / precioLote) * 100 : 0;

    return (
        <div
            className="fixed inset-0 flex items-center justify-center p-3 sm:p-4"
            style={{ zIndex: 60, backgroundColor: 'rgba(9, 9, 12, 0.78)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }}
        >
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[440px] max-h-[90vh] overflow-hidden flex flex-col border border-gray-100">
                <div className="px-4 py-3 flex justify-between items-start gap-3 border-b border-gray-100 bg-gray-50/80">
                    <div className="min-w-0">
                        <h3 className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Detalle de Producción</h3>
                        <p className="text-[10px] text-gray-500 font-mono">
                            {selectedItem.codigo_correlativo || `PR-${String(selectedItem.id_produccion || '').padStart(4, '0')}`}
                        </p>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1 shrink-0">
                        <FaTimes size={16} />
                    </button>
                </div>

                <div className="p-4 space-y-3 text-xs overflow-y-auto">
                    <div className="flex justify-between items-start gap-3">
                        <div className="min-w-0">
                            <h4 className="text-sm font-bold text-gray-900 uppercase break-words">
                                {selectedItem.nombre_producto || selectedItem.tipo_producto}
                            </h4>
                            <p className="text-gray-500 uppercase mt-0.5">
                                {selectedItem.metal} · {selectedItem.cantidad} unidad(es)
                            </p>
                            {selectedItem.nombre_cliente && (
                                <p className="text-gray-400 mt-0.5">Cliente: {selectedItem.nombre_cliente}</p>
                            )}
                        </div>
                        <span className={`shrink-0 px-2 py-1 rounded-full text-[10px] font-bold uppercase ${selectedItem.estado_produccion === 'terminado' ? 'bg-green-100 text-green-700' :
                            selectedItem.estado_produccion === 'anulado' ? 'bg-red-100 text-red-700' :
                                'bg-amber-100 text-amber-700'
                            }`}>
                            {(selectedItem.estado_produccion || '').replace('_', ' ')}
                        </span>
                    </div>

                    {selectedItem.imagen_url && (
                        <div className="rounded-xl overflow-hidden border border-gray-100 bg-gray-50">
                            {String(selectedItem.imagen_url).includes('firebasestorage') ? (
                                <div className="w-full h-28 flex flex-col items-center justify-center text-[10px] text-gray-400 uppercase tracking-wider gap-1">
                                    <span className="text-xl opacity-40">🖼️</span>
                                    Foto antigua no disponible
                                </div>
                            ) : (
                                <img
                                    src={selectedItem.imagen_url}
                                    alt={selectedItem.nombre_producto || 'Producto'}
                                    className="w-full h-40 object-contain"
                                    loading="lazy"
                                />
                            )}
                        </div>
                    )}

                    {selectedItem.estado_produccion === 'anulado' && selectedItem.motivo_anulacion && (
                        <div className="bg-red-50 p-3 rounded-xl border border-red-100">
                            <span className="font-bold text-red-700 block text-[10px] uppercase mb-0.5">Motivo de anulación</span>
                            <p className="text-red-900 italic text-xs uppercase">"{selectedItem.motivo_anulacion}"</p>
                        </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                        <div className="bg-gray-50 p-2.5 rounded-lg border border-gray-100">
                            <span className="text-[10px] text-gray-400 uppercase block">Fecha</span>
                            <span className="font-semibold text-gray-700">
                                {selectedItem.fecha_produccion ? new Date(selectedItem.fecha_produccion).toLocaleDateString('es-PE') : '-'}
                            </span>
                        </div>
                        <div className="bg-gray-50 p-2.5 rounded-lg border border-gray-100">
                            <span className="text-[10px] text-gray-400 uppercase block">Complejidad</span>
                            <span className="font-semibold text-gray-700">{selectedItem.complejidad || 'Normal'}</span>
                        </div>
                        <div className="bg-gray-50 p-2.5 rounded-lg border border-gray-100">
                            <span className="text-[10px] text-gray-400 uppercase block">Peso</span>
                            <span className="font-semibold text-gray-700">{parseFloat(selectedItem.peso_material_gramos || 0).toFixed(2)} g</span>
                        </div>
                        <div className="bg-gray-50 p-2.5 rounded-lg border border-gray-100">
                            <span className="text-[10px] text-gray-400 uppercase block">Horas lote</span>
                            <span className="font-semibold text-gray-700">{parseFloat(selectedItem.horas_trabajo_real || 0).toFixed(2)} h</span>
                        </div>
                        <div className="bg-amber-50 p-2.5 rounded-lg border border-amber-100">
                            <span className="text-[10px] text-amber-600 uppercase block">Merma</span>
                            <span className="font-semibold text-amber-800">
                                {parseFloat(selectedItem.merma_porcentaje || 0).toFixed(0)}% · {((parseFloat(selectedItem.peso_material_gramos || 0)) * (parseFloat(selectedItem.merma_porcentaje || 0) / 100)).toFixed(2)} g
                            </span>
                        </div>
                    </div>

                    <div className="bg-gray-50 p-3 rounded-xl border border-gray-100 space-y-1.5">
                        <div className="flex justify-between items-center text-[11px]">
                            <span className="text-gray-500">Material (incl. merma)</span>
                            <span className="font-semibold text-gray-700">S/ {parseFloat(selectedItem.costo_materiales || 0).toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between items-center text-[11px]">
                            <span className="text-amber-600">Costo de merma</span>
                            <span className="font-semibold text-amber-700">S/ {parseFloat(selectedItem.costo_merma || 0).toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between items-center text-[11px]">
                            <span className="text-gray-500">Mano de obra</span>
                            <span className="font-semibold text-gray-700">S/ {parseFloat(selectedItem.mano_de_obra || 0).toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between items-center text-[11px]">
                            <span className="text-gray-500">Herramientas / desgaste</span>
                            <span className="font-semibold text-gray-700">S/ {parseFloat(selectedItem.costo_herramientas || 0).toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between items-center text-[11px]">
                            <span className="text-gray-500">Otros gastos</span>
                            <span className="font-semibold text-gray-700">S/ {parseFloat(selectedItem.otros_gastos || 0).toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between items-center text-[11px]">
                            <span className="text-gray-500">Insumos</span>
                            <span className="font-semibold text-gray-700">S/ {parseFloat(selectedItem.costo_insumos_extra || 0).toFixed(2)}</span>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <div className="bg-blue-50 p-3 rounded-xl border border-blue-100 text-center">
                            <span className="text-[10px] text-blue-600 font-bold uppercase block">Costo total lote</span>
                            <span className="text-lg font-extrabold text-blue-700 block mt-0.5">
                                S/ {parseFloat(selectedItem.costo_total_produccion || 0).toFixed(2)}
                            </span>
                        </div>
                        <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-100 text-center">
                            <span className="text-[10px] text-emerald-600 font-bold uppercase block">Costo unitario</span>
                            <span className="text-lg font-extrabold text-emerald-700 block mt-0.5">
                                S/ {parseFloat(selectedItem.costo_total_unitario || 0).toFixed(2)}
                            </span>
                        </div>
                    </div>

                    {precioUnit > 0 && (
                        <div
                            className="p-3 rounded-xl border flex items-center justify-between gap-3"
                            style={{
                                backgroundColor: utilidadLote != null && utilidadLote < 0 ? '#fef2f2' : '#eff6ff',
                                borderColor: utilidadLote != null && utilidadLote < 0 ? '#fecaca' : '#bfdbfe'
                            }}
                        >
                            <div>
                                <span className="text-[10px] font-bold uppercase block" style={{ color: utilidadLote != null && utilidadLote < 0 ? '#b91c1c' : '#1d4ed8' }}>
                                    Precio venta
                                </span>
                                <span className="text-xs font-bold text-gray-900">
                                    S/ {precioUnit.toFixed(2)} c/u{cantDetalle > 1 ? ` · S/ ${precioLote.toFixed(2)} lote` : ''}
                                </span>
                            </div>
                            {utilidadLote != null && (
                                <div className="text-right">
                                    <span className="text-[10px] font-bold uppercase block" style={{ color: utilidadLote < 0 ? '#b91c1c' : '#047857' }}>
                                        {utilidadLote < 0 ? 'Precio bajo costo' : utilidadLote === 0 ? 'Sin utilidad' : 'Utilidad lote'}
                                    </span>
                                    <span className={`text-sm font-extrabold ${utilidadLote < 0 ? 'text-red-700' : utilidadLote === 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                                        S/ {utilidadLote.toFixed(2)}
                                        {utilidadLote > 0 && cantDetalle > 1 ? ` · ${margenLote.toFixed(0)}%` : ''}
                                    </span>
                                </div>
                            )}
                        </div>
                    )}

                    {parseFloat(selectedItem.precio_sugerido || 0) > 0 && (
                        <div className="text-center text-[11px] text-gray-500">
                            Precio sugerido: <span className="font-semibold text-gray-700">S/ {parseFloat(selectedItem.precio_sugerido || 0).toFixed(2)}</span>
                        </div>
                    )}
                </div>

                <div className="p-3 bg-gray-50 border-t flex justify-end">
                    <button onClick={onClose} className="w-full sm:w-auto px-4 py-2 bg-gray-800 hover:bg-gray-900 text-white font-bold rounded-lg text-xs uppercase">
                        Cerrar
                    </button>
                </div>
            </div>
        </div>
    );
};

export default DetalleModal;
