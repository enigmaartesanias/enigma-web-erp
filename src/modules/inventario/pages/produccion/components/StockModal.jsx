import React from 'react';
import { FaBox, FaQrcode } from 'react-icons/fa';
import QRCode from 'react-qr-code';

const StockModal = ({
    isOpen,
    stockFormData,
    setStockFormData,
    loading,
    onClose,
    onSubmit,
    onAutoLote
}) => {
    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ backgroundColor: 'rgba(9, 9, 12, 0.78)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }}
        >
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
                <div className="bg-gradient-to-r from-blue-600 to-indigo-700 p-6 text-white">
                    <h3 className="text-xl font-bold flex items-center gap-2">
                        <FaBox /> Enviar a Stock
                    </h3>
                    <p className="text-blue-100 text-sm mt-1">
                        Incrementa el stock de un producto existente en el inventario.
                    </p>
                </div>

                <div className="bg-blue-50 px-6 py-2 border-b border-blue-100 flex items-center justify-between">
                    <span className="text-xs font-bold text-blue-700 uppercase tracking-wider">Producto:</span>
                    <span className="text-sm font-semibold text-blue-900">{stockFormData.tipo_producto}</span>
                </div>

                <form onSubmit={onSubmit} className="p-6 space-y-4">
                    <div className="flex gap-4 items-start">
                        <div className="flex-1 space-y-3">
                            <div>
                                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Código QR / Único *</label>
                                <div className="flex gap-2">
                                    <div className="relative flex-1">
                                        <FaQrcode className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                        <input
                                            type="text"
                                            required
                                            className="w-full pl-10 p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none font-mono text-sm"
                                            placeholder="Ej: AN-ALP-L001"
                                            value={stockFormData.codigo}
                                            onChange={(e) => setStockFormData({ ...stockFormData, codigo: e.target.value.toUpperCase() })}
                                        />
                                    </div>
                                    <button
                                        type="button"
                                        onClick={onAutoLote}
                                        className="px-3 py-3 bg-gray-900 hover:bg-gray-800 text-white rounded-xl text-xs font-bold transition-colors whitespace-nowrap flex items-center justify-center gap-1"
                                    >
                                        Auto Lote
                                    </button>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Lote (Manual / Auto)</label>
                                <input
                                    type="text"
                                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none font-mono text-sm uppercase"
                                    placeholder="Ej: L001"
                                    value={stockFormData.lote || ''}
                                    onChange={(e) => setStockFormData({ ...stockFormData, lote: e.target.value.toUpperCase() })}
                                />
                            </div>
                        </div>
                        <div className="w-24 h-24 bg-white p-2 border border-gray-200 rounded-xl flex items-center justify-center flex-shrink-0 shadow-sm">
                            {stockFormData.codigo ? (
                                <QRCode value={stockFormData.codigo} size={80} className="w-full h-full" />
                            ) : (
                                <div className="text-[10px] text-gray-400 text-center">Sin código</div>
                            )}
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Cantidad *</label>
                        <input
                            type="number"
                            required
                            min="1"
                            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none font-bold"
                            value={stockFormData.cantidad}
                            onChange={(e) => setStockFormData({ ...stockFormData, cantidad: e.target.value })}
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Precio de Venta</label>
                            <input
                                type="number"
                                step="0.01"
                                className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none font-bold"
                                placeholder="0.00"
                                value={stockFormData.precio}
                                onChange={(e) => setStockFormData({ ...stockFormData, precio: e.target.value })}
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Precio Opcional</label>
                            <input
                                type="number"
                                step="0.01"
                                className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                                placeholder="0.00"
                                value={stockFormData.precioReferencial}
                                onChange={(e) => setStockFormData({ ...stockFormData, precioReferencial: e.target.value })}
                            />
                        </div>
                    </div>

                    <div className="pt-4 flex gap-3">
                        <button
                            type="button"
                            onClick={onClose}
                            className="flex-1 py-3 px-4 border border-gray-200 text-gray-600 font-bold rounded-xl hover:bg-gray-50"
                        >
                            CANCELAR
                        </button>
                        <button
                            type="submit"
                            disabled={loading}
                            className="flex-1 py-3 px-4 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 shadow-lg shadow-blue-200 flex items-center justify-center gap-2"
                        >
                            {loading ? 'PROCESANDO...' : 'CONFIRMAR'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default StockModal;
