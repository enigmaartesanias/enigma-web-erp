import React, { useState } from 'react';
import { FaTimes, FaGlobe, FaCopy, FaBoxOpen, FaSpinner, FaCheck } from 'react-icons/fa';
import toast from 'react-hot-toast';
import { enviarProductoAWeb, crearFichaPortafolioDesdeErp } from '../../../utils/webSyncClient';

// Modal que aparece al pulsar "Enviar a la web" en Inventario.
// No pide foto: la foto y el precio se completan en el panel web.
export default function EnviarWebModal({ producto, onClose, onEnviado }) {
    const [stockWeb, setStockWeb] = useState(true);
    const [portafolio, setPortafolio] = useState(false);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState(null);

    if (!producto) return null;

    const enviar = async () => {
        setError(null);
        if (!stockWeb && !portafolio) {
            setError('Elige al menos un destino: Stock web o Portafolio web.');
            return;
        }

        setSending(true);
        try {
            const resumen = [];
            const fallos = [];

            if (stockWeb) {
                try {
                    await enviarProductoAWeb(producto, { estado: 'borrador' });
                    resumen.push('Stock web');
                } catch (err) {
                    console.error(err);
                    fallos.push(`Stock web: ${err.message || 'error'}`);
                }
            }

            if (portafolio) {
                try {
                    const ficha = await crearFichaPortafolioDesdeErp(producto);
                    resumen.push(ficha?.yaExistia ? 'Portafolio (ya existía)' : 'Portafolio web');
                } catch (err) {
                    console.error(err);
                    fallos.push(`Portafolio: ${err.message || 'error'}`);
                }
            }

            if (resumen.length > 0) {
                onEnviado?.();
                toast.success(
                    `Enviado: ${resumen.join(' + ')}. Completa foto y precio en el panel web.`,
                    { duration: 5500 }
                );
            }

            if (fallos.length > 0) {
                setError(fallos.join(' · '));
                return;
            }

            onClose?.();
        } finally {
            setSending(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden">
                <div className="px-4 py-3 border-b flex items-start justify-between gap-3 bg-stone-50">
                    <div className="min-w-0">
                        <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                            <FaGlobe className="text-sky-600" /> Enviar a la web
                        </h3>
                        <p className="text-[10px] text-stone-500 font-mono mt-0.5 truncate">
                            {producto.codigo_usuario} · {producto.nombre}
                        </p>
                    </div>
                    <button onClick={onClose} className="text-stone-400 hover:text-stone-600 p-1">
                        <FaTimes size={15} />
                    </button>
                </div>

                <div className="p-4 space-y-3">
                    <p className="text-[11px] text-stone-500 leading-relaxed">
                        Se crearán borradores en la web. La <strong>foto, el precio y la publicación</strong>
                        {' '}se completan después en el panel de administración.
                    </p>

                    <label className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${stockWeb ? 'border-emerald-300 bg-emerald-50/60' : 'border-stone-200 bg-white'}`}>
                        <input
                            type="checkbox"
                            checked={stockWeb}
                            onChange={(e) => setStockWeb(e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-stone-300 text-emerald-600 focus:ring-0"
                        />
                        <span>
                            <span className="flex items-center gap-1.5 text-xs font-bold text-stone-800">
                                <FaBoxOpen size={11} className="text-emerald-600" /> Stock web
                            </span>
                            <span className="block text-[10px] text-stone-500 mt-0.5">
                                Aparece en la web como pieza en stock, con su cantidad.
                            </span>
                        </span>
                    </label>

                    <label className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${portafolio ? 'border-amber-300 bg-amber-50/60' : 'border-stone-200 bg-white'}`}>
                        <input
                            type="checkbox"
                            checked={portafolio}
                            onChange={(e) => setPortafolio(e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-stone-300 text-amber-600 focus:ring-0"
                        />
                        <span>
                            <span className="flex items-center gap-1.5 text-xs font-bold text-stone-800">
                                <FaCopy size={11} className="text-amber-600" /> Crear también ficha de Portafolio
                            </span>
                            <span className="block text-[10px] text-stone-500 mt-0.5">
                                Modelo de referencia, sin cantidad ni código. Ideal si la foto está retocada.
                            </span>
                        </span>
                    </label>

                    {error && (
                        <p className="text-[11px] text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                            {error}
                        </p>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={sending}
                            className="px-3 py-2 text-xs font-semibold text-stone-600 rounded-lg hover:bg-stone-100 disabled:opacity-50"
                        >
                            Ahora no
                        </button>
                        <button
                            type="button"
                            onClick={enviar}
                            disabled={sending}
                            className="px-4 py-2 bg-stone-900 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                        >
                            {sending ? <FaSpinner className="animate-spin" size={10} /> : <FaCheck size={10} />}
                            {sending ? 'Enviando...' : 'Enviar'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
