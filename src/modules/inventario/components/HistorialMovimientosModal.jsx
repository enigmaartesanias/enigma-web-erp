import React, { useEffect, useState } from 'react';
import { FaTimes, FaHistory } from 'react-icons/fa';
import { productosExternosDB } from '../../../utils/productosExternosNeonClient';

const TIPOS = {
    INICIAL: { label: 'Inventario inicial', color: 'bg-sky-50 text-sky-700' },
    ENTRADA_PRODUCCION: { label: 'Producción', color: 'bg-emerald-50 text-emerald-700' },
    ENTRADA_COMPRA: { label: 'Compra', color: 'bg-indigo-50 text-indigo-700' },
    SALIDA_VENTA: { label: 'Venta', color: 'bg-red-50 text-red-600' },
    DEVOLUCION: { label: 'Devolución', color: 'bg-amber-50 text-amber-700' },
    AJUSTE: { label: 'Ajuste', color: 'bg-gray-100 text-gray-600' },
};

const fmtFecha = (value) => {
    if (!value) return '—';
    const d = new Date(value);
    if (isNaN(d)) return '—';
    return d.toLocaleString('es-PE', {
        day: '2-digit', month: '2-digit', year: '2-digit',
        hour: '2-digit', minute: '2-digit',
    });
};

export default function HistorialMovimientosModal({ producto, onClose }) {
    const [movimientos, setMovimientos] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!producto) return;
        let activo = true;
        setLoading(true);
        productosExternosDB
            .getMovimientos(producto.id, 100)
            .then((data) => { if (activo) setMovimientos(data || []); })
            .catch((error) => console.error(error))
            .finally(() => { if (activo) setLoading(false); });
        return () => { activo = false; };
    }, [producto]);

    if (!producto) return null;

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden">
                <div className="px-4 py-3 border-b flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0">
                        <FaHistory className="text-gray-400" size={13} />
                        <div className="min-w-0">
                            <h3 className="text-sm font-bold text-gray-800 truncate">{producto.nombre}</h3>
                            <p className="text-[10px] text-gray-400 font-mono">{producto.codigo_usuario}</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1">
                        <FaTimes size={15} />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto">
                    {loading ? (
                        <div className="py-10 text-center text-xs text-gray-400">Cargando...</div>
                    ) : movimientos.length === 0 ? (
                        <div className="py-10 text-center text-xs text-gray-400">Sin movimientos.</div>
                    ) : (
                        <table className="w-full text-left text-[11px]">
                            <thead className="bg-gray-50 sticky top-0">
                                <tr>
                                    <th className="px-3 py-2 font-bold text-gray-500 uppercase text-[9px]">Fecha</th>
                                    <th className="px-3 py-2 font-bold text-gray-500 uppercase text-[9px]">Tipo</th>
                                    <th className="px-3 py-2 font-bold text-gray-500 uppercase text-[9px] text-center">Cant.</th>
                                    <th className="px-3 py-2 font-bold text-gray-500 uppercase text-[9px] text-center">Saldo</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                                {movimientos.map((m) => {
                                    const meta = TIPOS[m.tipo] || { label: m.tipo, color: 'bg-gray-100 text-gray-600' };
                                    const cantidad = Number(m.cantidad);
                                    return (
                                        <tr key={m.id}>
                                            <td className="px-3 py-2 text-gray-500 whitespace-nowrap">{fmtFecha(m.fecha)}</td>
                                            <td className="px-3 py-2">
                                                <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold ${meta.color}`}>
                                                    {meta.label}
                                                </span>
                                                {m.notas && (
                                                    <p className="text-[9px] text-gray-400 mt-0.5 leading-tight">{m.notas}</p>
                                                )}
                                            </td>
                                            <td className={`px-3 py-2 text-center font-bold whitespace-nowrap ${cantidad < 0 ? 'text-red-500' : 'text-emerald-600'}`}>
                                                {cantidad > 0 ? `+${cantidad}` : cantidad}
                                            </td>
                                            <td className="px-3 py-2 text-center font-semibold text-gray-700">{m.saldo}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>

                <div className="px-4 py-2.5 border-t bg-gray-50 text-[10px] text-gray-400">
                    {movimientos.length} movimientos · el stock se calcula desde aquí
                </div>
            </div>
        </div>
    );
}
