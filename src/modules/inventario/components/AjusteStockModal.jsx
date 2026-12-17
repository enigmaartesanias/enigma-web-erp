import React, { useState } from 'react';
import { FaTimes, FaSave, FaPlus, FaMinus } from 'react-icons/fa';
import toast from 'react-hot-toast';
import { productosExternosDB } from '../../../utils/productosExternosNeonClient';
import { sincronizarProductoPorId } from '../../../utils/webSyncClient';

export default function AjusteStockModal({ producto, onClose, onDone }) {
    const [tipo, setTipo] = useState('entrada');
    const [cantidad, setCantidad] = useState(1);
    const [motivo, setMotivo] = useState('');
    const [saving, setSaving] = useState(false);

    if (!producto) return null;

    const qty = parseInt(cantidad, 10) || 0;
    const delta = tipo === 'entrada' ? qty : -qty;
    const resultado = Number(producto.stock_actual) + delta;

    const guardar = async (e) => {
        e.preventDefault();
        if (qty <= 0) return toast.error('La cantidad debe ser mayor a 0.');
        if (resultado < 0) return toast.error('El stock no puede quedar en negativo.');
        if (!motivo.trim()) return toast.error('Escribe el motivo del ajuste.');

        setSaving(true);
        try {
            await productosExternosDB.ajustarStock(producto.id, delta, motivo.trim());
            // Actualiza la cantidad publicada; nunca bloquea el ajuste.
            sincronizarProductoPorId(producto.id).catch(() => {});
            toast.success('Stock ajustado.');
            onDone();
            onClose();
        } catch (error) {
            console.error(error);
            toast.error('Error: ' + (error.message || 'desconocido'));
        } finally {
            setSaving(false);
        }
    };

    const input = 'w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-300';

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-sm overflow-hidden">
                <div className="px-4 py-3 border-b flex items-center justify-between">
                    <div>
                        <h3 className="text-sm font-bold text-gray-800">Ajustar stock</h3>
                        <p className="text-[10px] text-gray-400 font-mono">{producto.codigo_usuario}</p>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1">
                        <FaTimes size={15} />
                    </button>
                </div>

                <form onSubmit={guardar} className="p-4 space-y-3">
                    <div className="flex items-center justify-between bg-gray-50 rounded-lg px-3 py-2 text-xs">
                        <span className="text-gray-500">Stock actual</span>
                        <span className="font-bold text-gray-800">{producto.stock_actual}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            onClick={() => setTipo('entrada')}
                            className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 border ${
                                tipo === 'entrada' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-gray-500 border-gray-200'
                            }`}
                        >
                            <FaPlus size={10} /> Entrada
                        </button>
                        <button
                            type="button"
                            onClick={() => setTipo('salida')}
                            className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 border ${
                                tipo === 'salida' ? 'bg-red-500 text-white border-red-500' : 'bg-white text-gray-500 border-gray-200'
                            }`}
                        >
                            <FaMinus size={10} /> Salida
                        </button>
                    </div>

                    <div>
                        <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Cantidad</label>
                        <input type="number" min="1" value={cantidad} onChange={(e) => setCantidad(e.target.value)} className={input} />
                    </div>

                    <div>
                        <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Motivo *</label>
                        <input
                            type="text"
                            value={motivo}
                            onChange={(e) => setMotivo(e.target.value)}
                            placeholder="Conteo físico, pérdida, regalo..."
                            className={input}
                        />
                    </div>

                    <div className="flex items-center justify-between bg-gray-50 rounded-lg px-3 py-2 text-xs">
                        <span className="text-gray-500">Stock resultante</span>
                        <span className={`font-bold ${resultado < 0 ? 'text-red-500' : 'text-gray-800'}`}>{resultado}</span>
                    </div>

                    <button
                        type="submit"
                        disabled={saving}
                        className="w-full py-2.5 bg-gray-900 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                        <FaSave size={11} /> {saving ? 'Guardando...' : 'Guardar ajuste'}
                    </button>
                </form>
            </div>
        </div>
    );
}
