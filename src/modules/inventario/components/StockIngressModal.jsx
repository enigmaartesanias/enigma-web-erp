import React, { useEffect, useMemo, useState } from 'react';
import { productosExternosDB } from '../../../utils/productosExternosNeonClient';
import { produccionDB } from '../../../utils/produccionNeonClient';
import { CANAL_DEFAULT, esCanalWeb, canalDesdeWeb } from '../../../utils/canalesVenta';
import { sincronizarStockSeguro } from '../../../utils/webSyncClient';
import QRCode from 'react-qr-code';
import { FaTimes, FaBoxOpen, FaSpinner, FaSyncAlt, FaCheck } from 'react-icons/fa';
import toast from 'react-hot-toast';

/**
 * Ingreso a stock desde producción.
 * - Código automático para modelos nuevos.
 * - Puede reutilizar un código existente (mismo modelo) y solo sumar cantidad.
 * - El precio se define una vez; si el código existe, va bloqueado.
 */
const StockIngressModal = ({ item, onSuccess, onCancel }) => {
    const categoria = item?.tipo_producto || item?.categoria || 'Otros';
    const material = item?.metal || item?.material || '';

    const precioSugerido = parseFloat(item?.precio_sugerido) > 0
        ? String(parseFloat(item.precio_sugerido).toFixed(2))
        : '';
    const costoProduccion = parseFloat(item?.costo_total_unitario || item?.costo_materiales || 0);

    const [codigoNuevo, setCodigoNuevo] = useState('');
    const [existente, setExistente] = useState(null);
    const [sugerencias, setSugerencias] = useState([]);
    const [cantidad, setCantidad] = useState(item?.cantidad || 1);
    const [precio, setPrecio] = useState(precioSugerido);
    const [costo, setCosto] = useState(costoProduccion || '');
    const [canal, setCanal] = useState(CANAL_DEFAULT);
    const [notas, setNotas] = useState('');
    const [loading, setLoading] = useState(false);

    const codigo = existente?.codigo_usuario || codigoNuevo;
    const esExistente = Boolean(existente);

    const lote = useMemo(
        () => item?.codigo_correlativo || `PR-${String(item?.id_produccion || '').padStart(4, '0')}`,
        [item]
    );

    useEffect(() => {
        let activo = true;

        const iniciar = async () => {
            try {
                const [nuevo, lista] = await Promise.all([
                    productosExternosDB.getNextCodigo(categoria, material),
                    productosExternosDB.buscarPorCategoriaMaterial(categoria, material, 6),
                ]);
                if (!activo) return;
                setCodigoNuevo(nuevo.codigo);
                setSugerencias(lista);
            } catch (error) {
                console.error(error);
                toast.error('No se pudo generar el código.');
            }
        };

        iniciar();
        return () => { activo = false; };
    }, [categoria, material]);

    const elegirExistente = (producto) => {
        setExistente(producto);
        setPrecio(String(Number(producto.precio).toFixed(2)));
    };

    const usarNuevo = async () => {
        setExistente(null);
        setPrecio(precioSugerido);
        try {
            const nuevo = await productosExternosDB.getNextCodigo(categoria, material);
            setCodigoNuevo(nuevo.codigo);
        } catch (error) {
            console.error(error);
        }
    };

    const handleSubmit = async () => {
        if (!codigo) return toast.error('Falta el código.');
        const qty = parseInt(cantidad, 10) || 0;
        if (qty <= 0) return toast.error('La cantidad debe ser mayor a 0.');

        const precioFinal = esExistente ? Number(existente.precio) : (parseFloat(precio) || 0);
        if (precioFinal < 0) return toast.error('El precio no puede ser negativo.');

        setLoading(true);
        try {
            await produccionDB.updateEstado(item.id_produccion, 'terminado');

            const result = await productosExternosDB.enviarAStock({
                codigo,
                cantidad: qty,
                precio: precioFinal,
                costo: parseFloat(costo) || 0,
                nombre: item.nombre_producto || `${categoria} de ${material}`,
                categoria,
                material,
                lote,
                produccionId: item.id_produccion,
                referenciaTipo: 'PRODUCCION',
                referenciaId: String(item.id_produccion),
                canalVenta: canal,
                notas: notas.trim() || null,
            });

            if (result) {
                await produccionDB.markAsTransferred(item.id_produccion, result.id);
                await produccionDB.marcarIngresadoInventario(item.id_produccion);
                // Si el código ya existía en la web, actualiza su cantidad.
                sincronizarStockSeguro(codigo).catch(() => {});
            }

            toast.success(`${codigo} · +${qty} al stock`);
            onSuccess();
        } catch (error) {
            console.error('Error al ingresar al stock:', error);
            toast.error('Error al ingresar: ' + (error.message || 'desconocido'));
        } finally {
            setLoading(false);
        }
    };

    const handleTerminarSinStock = async () => {
        setLoading(true);
        try {
            await produccionDB.updateEstado(item.id_produccion, 'terminado');
            toast('Producción terminada. Puedes ingresarla al stock más tarde.', { icon: '📋' });
            onSuccess();
        } catch (error) {
            toast.error('Error: ' + error.message);
        } finally {
            setLoading(false);
        }
    };

    const inputBase =
        'w-full px-3 py-2.5 border rounded-xl text-sm outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent';

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden max-h-[92vh] overflow-y-auto">

                <div className="bg-gradient-to-r from-purple-600 to-indigo-600 px-5 py-4">
                    <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                            <FaBoxOpen className="text-white/80" size={15} />
                            <span className="text-sm font-semibold text-white tracking-wide">Ingresar al stock</span>
                        </div>
                        <button onClick={onCancel} className="text-white/70 hover:text-white p-1 rounded-full hover:bg-white/10">
                            <FaTimes size={15} />
                        </button>
                    </div>
                    <p className="text-white font-bold text-base leading-tight">
                        {item.nombre_producto || `${categoria} de ${material}`}
                    </p>
                    <div className="flex items-center gap-3 mt-1 text-white/70 text-xs">
                        <span>{item.cantidad} {item.cantidad === 1 ? 'unidad' : 'unidades'}</span>
                        <span className="text-white/30">·</span>
                        <span>Lote {lote}</span>
                    </div>
                </div>

                <div className="p-5 space-y-4">

                    {sugerencias.length > 0 && (
                        <div>
                            <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">
                                ¿Es un modelo que ya tienes?
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                                {sugerencias.map((p) => {
                                    const activo = existente?.id === p.id;
                                    return (
                                        <button
                                            key={p.id}
                                            type="button"
                                            onClick={() => elegirExistente(p)}
                                            className={`text-left px-2.5 py-1.5 rounded-lg border text-[10px] font-semibold transition ${
                                                activo
                                                    ? 'bg-purple-600 text-white border-purple-600'
                                                    : 'bg-white text-gray-600 border-gray-200 hover:border-purple-300'
                                            }`}
                                        >
                                            <span className="font-mono">{p.codigo_usuario}</span>
                                            <span className={activo ? 'text-white/80' : 'text-gray-400'}> · stock {p.stock_actual}</span>
                                        </button>
                                    );
                                })}
                                {existente && (
                                    <button
                                        type="button"
                                        onClick={usarNuevo}
                                        className="px-2.5 py-1.5 rounded-lg border border-dashed border-gray-300 text-[10px] font-semibold text-gray-500 hover:border-gray-400"
                                    >
                                        + Código nuevo
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    <div>
                        <label className="block text-[10px] font-bold text-gray-500 mb-1.5 uppercase tracking-wider">
                            Código
                        </label>
                        <div className="flex gap-2 items-center">
                            <div className="flex-1 px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-mono font-bold text-sm text-gray-700 tracking-widest">
                                {codigo || '...'}
                            </div>
                            <button
                                type="button"
                                onClick={usarNuevo}
                                className="p-2.5 bg-gray-900 text-white rounded-xl"
                                title="Generar código nuevo"
                            >
                                <FaSyncAlt size={12} />
                            </button>
                            <div className="w-12 h-12 bg-white border border-gray-200 rounded-xl flex items-center justify-center p-1 flex-shrink-0">
                                {codigo ? <QRCode value={codigo} size={36} /> : null}
                            </div>
                        </div>
                        {esExistente && (
                            <p className="mt-1.5 text-[10px] text-emerald-600 font-semibold flex items-center gap-1">
                                <FaCheck size={9} /> Se sumará al stock existente
                            </p>
                        )}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[10px] font-bold text-gray-500 mb-1.5 uppercase tracking-wider">
                                Cantidad
                            </label>
                            <input
                                type="number"
                                min="1"
                                value={cantidad}
                                onChange={(e) => setCantidad(e.target.value)}
                                className={`${inputBase} border-gray-300 font-bold`}
                            />
                        </div>
                        <div>
                            <label className="block text-[10px] font-bold text-gray-500 mb-1.5 uppercase tracking-wider">
                                Precio venta {!esExistente && <span className="text-gray-400 font-normal">(opcional)</span>}
                            </label>
                            <div className="relative">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">S/</span>
                                <input
                                    type="number"
                                    value={precio}
                                    onChange={(e) => setPrecio(e.target.value)}
                                    disabled={esExistente}
                                    placeholder="0.00"
                                    step="0.5"
                                    className={`${inputBase} pl-7 border-gray-300 font-bold ${
                                        esExistente ? 'bg-gray-50 text-gray-500 cursor-not-allowed' : ''
                                    }`}
                                />
                            </div>
                        </div>
                    </div>

                    <div>
                        <label className="flex items-start gap-2 px-3 py-2.5 border border-gray-300 rounded-xl cursor-pointer">
                            <input
                                type="checkbox"
                                checked={esCanalWeb(canal)}
                                onChange={(e) => setCanal(canalDesdeWeb(e.target.checked))}
                                className="mt-0.5 h-4 w-4 rounded border-gray-300 text-purple-600 focus:ring-0"
                            />
                            <span>
                                <span className="block text-xs font-bold text-gray-800">Mostrar en la web</span>
                                <span className="block text-[10px] text-gray-500 leading-tight">
                                    La pieza siempre entra al inventario. Márcalo si también va a la web.
                                </span>
                            </span>
                        </label>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[10px] font-bold text-gray-500 mb-1.5 uppercase tracking-wider">
                                Costo unitario
                            </label>
                            <div className="relative">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">S/</span>
                                <input
                                    type="number"
                                    value={costo}
                                    onChange={(e) => setCosto(e.target.value)}
                                    placeholder="0.00"
                                    step="0.5"
                                    className={`${inputBase} pl-7 border-gray-300`}
                                />
                            </div>
                        </div>
                        <div>
                            <label className="block text-[10px] font-bold text-gray-500 mb-1.5 uppercase tracking-wider">
                                Nota
                            </label>
                            <input
                                type="text"
                                value={notas}
                                onChange={(e) => setNotas(e.target.value)}
                                placeholder="Opcional"
                                className={`${inputBase} border-gray-300`}
                            />
                        </div>
                    </div>

                    {precio && Number(costo) > 0 && (
                        <div className="bg-gray-50 border border-gray-100 rounded-xl px-3 py-2 flex items-center justify-between">
                            <span className="text-[10px] text-gray-400 font-medium">Margen estimado</span>
                            <span className="text-[11px] font-bold text-gray-700">
                                S/ {(Number(precio) - Number(costo)).toFixed(2)}
                            </span>
                        </div>
                    )}

                    <div className="space-y-2 pt-1">
                        <button
                            onClick={handleSubmit}
                            disabled={loading || !codigo}
                            className="w-full py-3 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-xl text-sm font-semibold shadow-md shadow-purple-200 hover:opacity-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                        >
                            {loading
                                ? <><FaSpinner className="animate-spin" size={13} /> Ingresando...</>
                                : <><FaBoxOpen size={13} /> Ingresar al stock</>
                            }
                        </button>
                        <button
                            onClick={handleTerminarSinStock}
                            disabled={loading}
                            className="w-full py-2 text-[11px] text-gray-400 hover:text-gray-600 transition-colors"
                        >
                            Solo marcar como terminado · ingresar después
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default StockIngressModal;
