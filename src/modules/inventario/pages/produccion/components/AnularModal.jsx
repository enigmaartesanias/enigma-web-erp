import React from 'react';
import { FaBan, FaTimes } from 'react-icons/fa';

const AnularModal = ({
    isOpen,
    item,
    motivoAnulacion,
    setMotivoAnulacion,
    onClose,
    onConfirm,
    loading
}) => {
    if (!isOpen || !item) return null;

    return (
        <div
            className="fixed inset-0 flex items-center justify-center p-4 animate-in fade-in"
            style={{ zIndex: 80, backgroundColor: 'rgba(9, 9, 12, 0.78)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }}
        >
            <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-gray-100">
                <div className="bg-amber-500 p-4 text-white flex justify-between items-center">
                    <h3 className="font-bold flex items-center gap-2 text-base"><FaBan /> Anular Producción</h3>
                    <button onClick={onClose} className="text-white/80 hover:text-white"><FaTimes size={18} /></button>
                </div>
                <div className="p-6 space-y-4">
                    <p className="text-xs text-gray-600">
                        Vas a marcar como <strong>ANULADO</strong> el registro: <br />
                        <span className="font-bold text-gray-800">{item.nombre_producto || item.tipo_producto}</span>.
                    </p>
                    <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Motivo de anulación *</label>
                        <textarea
                            rows="3" required
                            placeholder="EJ: CANCELADO POR CLIENTE / ERROR EN TALLER"
                            className="w-full p-3 bg-gray-50 border border-gray-300 rounded-xl text-xs uppercase focus:ring-2 focus:ring-amber-500 outline-none"
                            value={motivoAnulacion}
                            onChange={(e) => setMotivoAnulacion(e.target.value.toUpperCase())}
                        />
                    </div>
                    <div className="flex gap-3 pt-2">
                        <button type="button" onClick={onClose} className="flex-1 py-2.5 bg-gray-100 text-gray-700 rounded-xl font-bold text-xs">Cancelar</button>
                        <button type="button" onClick={onConfirm} disabled={loading} className="flex-1 py-2.5 bg-amber-600 text-white rounded-xl font-bold text-xs">{loading ? 'Procesando...' : 'Confirmar Anulación'}</button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AnularModal;
