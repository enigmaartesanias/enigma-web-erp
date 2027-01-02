import React, { useState } from 'react';
import { FaTimes, FaGlobe, FaBoxOpen, FaSpinner, FaCheck } from 'react-icons/fa';
import toast from 'react-hot-toast';
import { enviarProductoAWeb } from '../../../utils/webSyncClient';

// Modal que aparece al pulsar "Enviar a la web" en Inventario.
// Solo crea/actualiza el borrador de stock; la foto, el precio y la publicación
// se completan en el panel web. La ficha de portafolio se crea aparte si hace falta.
export default function EnviarWebModal({ producto, onClose, onEnviado }) {
    const [sending, setSending] = useState(false);
    const [error, setError] = useState(null);

    if (!producto) return null;

    const enviar = async () => {
        setError(null);
        setSending(true);
        try {
            await enviarProductoAWeb(producto, { estado: 'borrador' });
            onEnviado?.();
            toast.success('Enviado a la web. Completa foto y precio en el panel.', { duration: 5000 });
            onClose?.();
        } catch (err) {
            console.error(err);
            setError(err.message || 'No se pudo enviar a la web.');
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
                    <div className="flex items-start gap-2.5 p-3 rounded-xl border border-emerald-300 bg-emerald-50/60">
                        <FaBoxOpen size={12} className="text-emerald-600 mt-0.5" />
                        <span>
                            <span className="block text-xs font-bold text-stone-800">Stock web</span>
                            <span className="block text-[10px] text-stone-500 mt-0.5">
                                Queda pendiente de publicar con su cantidad. La foto, el precio y la publicación se completan en la web.
                            </span>
                        </span>
                    </div>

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
