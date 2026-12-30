import React from 'react';
import { FaCheckCircle } from 'react-icons/fa';
import { normalizarClienteNota, formatFormaPago } from '../utils/notaVentaUtils';

const money = (value) => `S/ ${(Number(value) || 0).toFixed(2)}`;

const NotaVentaTemplate = ({ ventaData }) => {
    if (!ventaData) return null;

    const {
        numeroVenta,
        fecha,
        cliente,
        productos = [],
        subtotal = 0,
        igv = 0,
        descuento = 0,
        total = 0,
        formaPago,
        esCredito = false,
        pagado = 0,
        saldoPendiente = 0,
        fechaVencimiento = '',
        esPreview = false,
        esAnulada = false
    } = ventaData;

    const clienteNota = normalizarClienteNota(cliente);
    const totalNum = Number(total) || 0;
    const subtotalNum = Number(subtotal) || 0;
    const igvNum = Number(igv) || 0;
    const descuentoNum = Number(descuento) || 0;
    const pagadoNum = Math.max(0, Number(pagado) || 0);
    const saldoNum = Math.max(0, Number(saldoPendiente) || 0);
    const mostrarCredito = Boolean(esCredito) || saldoNum > 0;

    const etiquetaEstado = esAnulada
        ? { texto: 'Anulada', clase: 'bg-red-50 text-red-700 border-red-200' }
        : esPreview
            ? { texto: 'Vista previa', clase: 'bg-gray-50 text-gray-600 border-gray-200' }
            : mostrarCredito && saldoNum > 0
                ? { texto: 'Crédito', clase: 'bg-amber-50 text-amber-800 border-amber-200' }
                : { texto: 'Pagado', clase: 'bg-emerald-50 text-emerald-800 border-emerald-200' };

    return (
        <div
            className="bg-white p-6 w-full font-sans text-gray-800"
            style={{ maxWidth: '420px', margin: '0 auto' }}
        >
            {/* Encabezado de marca */}
            <div className="text-center pb-3 border-b border-gray-200">
                <h2 className="text-xl font-black tracking-widest text-gray-900 font-serif leading-tight">ENIGMA</h2>
                <p
                    className="uppercase tracking-widest text-gray-500 font-medium mt-0.5"
                    style={{ fontSize: '10px' }}
                >
                    artesanías y accesorios
                </p>
            </div>

            {/* Estado, número y fecha */}
            <div className="flex justify-between items-start pt-4 gap-3">
                <div className="min-w-0">
                    <div
                        className={`inline-block font-bold px-2 py-0.5 rounded border uppercase tracking-wider mb-1 ${etiquetaEstado.clase}`}
                        style={{ fontSize: '9px' }}
                    >
                        {etiquetaEstado.texto}
                    </div>
                    <h3 className="text-xs font-bold font-mono tracking-wide text-gray-900 uppercase">
                        Nota de Venta{!esPreview && numeroVenta ? ` · N° ${numeroVenta}` : ''}
                    </h3>
                </div>
                <span
                    className="font-mono font-bold text-gray-500 whitespace-nowrap"
                    style={{ fontSize: '11px' }}
                >
                    {fecha}
                </span>
            </div>

            {/* Cliente */}
            <div className="border-b border-gray-100 py-3 space-y-1 mt-3">
                <span
                    className="font-bold text-gray-400 uppercase tracking-wider block"
                    style={{ fontSize: '10px' }}
                >
                    Cliente
                </span>
                <p className="text-sm font-semibold text-gray-900 capitalize break-words">
                    {clienteNota.nombre}
                </p>
                {(clienteNota.documento || clienteNota.telefono) && (
                    <p className="text-gray-500 break-words" style={{ fontSize: '10px' }}>
                        {clienteNota.documento && <span>Doc. {clienteNota.documento}</span>}
                        {clienteNota.documento && clienteNota.telefono && <span> · </span>}
                        {clienteNota.telefono && <span>{clienteNota.telefono}</span>}
                    </p>
                )}
            </div>

            {/* Productos */}
            <div className="border-b border-gray-100 py-3">
                <span
                    className="font-bold text-gray-400 uppercase tracking-wider block mb-2"
                    style={{ fontSize: '10px' }}
                >
                    Producto(s)
                </span>
                {productos.length === 0 ? (
                    <p className="text-xs text-gray-400">Sin productos</p>
                ) : (
                    <div className="space-y-2.5">
                        {productos.map((p, i) => {
                            const cantidad = Number(p.cantidad) || 0;
                            const precioUnitario = Number(p.precioUnitario) || 0;
                            const detalleCodigo = p.codigo || '';
                            const mostrarCodigo = detalleCodigo || cantidad > 1;

                            return (
                                <div key={i} className="flex justify-between items-start gap-3 text-xs">
                                    <div className="min-w-0 pr-1">
                                        <p className="text-gray-800 leading-snug break-words">
                                            <span className="font-bold text-gray-900">{cantidad}x </span>
                                            <span className="uppercase">{p.nombre || 'Producto'}</span>
                                        </p>
                                        {mostrarCodigo && (
                                            <p
                                                className="font-mono text-gray-400 uppercase tracking-tight mt-0.5"
                                                style={{ fontSize: '9px' }}
                                            >
                                                {detalleCodigo}
                                                {detalleCodigo && cantidad > 1 ? ' · ' : ''}
                                                {cantidad > 1 ? `${money(precioUnitario)} c/u` : ''}
                                            </p>
                                        )}
                                    </div>
                                    <span className="font-bold text-gray-900 whitespace-nowrap">
                                        {money(cantidad * precioUnitario)}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Totales */}
            <div className="py-3 space-y-1.5">
                <div className="flex justify-between text-xs text-gray-600">
                    <span>Subtotal</span>
                    <span className="font-medium text-gray-800">{money(subtotalNum)}</span>
                </div>

                {igvNum > 0 && (
                    <div className="flex justify-between text-xs text-gray-600">
                        <span>IGV</span>
                        <span className="font-medium text-gray-800">{money(igvNum)}</span>
                    </div>
                )}

                {descuentoNum > 0 && (
                    <div className="flex justify-between text-xs text-rose-600">
                        <span>Descuento</span>
                        <span className="font-semibold">- {money(descuentoNum)}</span>
                    </div>
                )}

                <div className="flex justify-between items-baseline border-t border-gray-200 pt-2 mt-2">
                    <span className="text-xs font-bold text-gray-900 uppercase tracking-wide">Total</span>
                    <span className="text-base font-black text-gray-900">{money(totalNum)}</span>
                </div>

                {formaPago && (
                    <p
                        className="text-gray-400 font-medium uppercase tracking-wide italic pt-0.5"
                        style={{ fontSize: '10px' }}
                    >
                        Método de pago: {formatFormaPago(formaPago)}
                    </p>
                )}
            </div>

            {/* Crédito / saldo */}
            {mostrarCredito && (
                <div className="border-t border-gray-100 pt-3 space-y-2">
                    {pagadoNum > 0 && (
                        <div className="flex justify-between text-xs text-gray-600">
                            <span>{saldoNum > 0 ? 'Pagado a cuenta' : 'Pagado'}</span>
                            <span className="font-semibold text-gray-800">- {money(pagadoNum)}</span>
                        </div>
                    )}

                    {saldoNum > 0 ? (
                        <>
                            <div className="flex justify-between items-center bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                                <span
                                    className="font-bold uppercase tracking-wide text-amber-800"
                                    style={{ fontSize: '10px' }}
                                >
                                    Saldo pendiente
                                </span>
                                <span className="text-sm font-black text-amber-900">{money(saldoNum)}</span>
                            </div>
                            {fechaVencimiento && (
                                <p
                                    className="text-gray-400 font-medium text-center"
                                    style={{ fontSize: '10px' }}
                                >
                                    Vence: {fechaVencimiento}
                                </p>
                            )}
                        </>
                    ) : (
                        <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center justify-center gap-1.5 text-emerald-800">
                            <FaCheckCircle className="text-emerald-600" size={14} />
                            <span
                                className="font-black uppercase tracking-widest"
                                style={{ fontSize: '10px' }}
                            >
                                Totalmente pagado
                            </span>
                        </div>
                    )}
                </div>
            )}

            {esAnulada && (
                <div className="mt-3 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-center">
                    <span
                        className="font-bold uppercase tracking-widest text-red-700"
                        style={{ fontSize: '10px' }}
                    >
                        Venta anulada
                    </span>
                </div>
            )}

            {/* Pie */}
            <div className="pt-3 mt-2 text-center border-t border-gray-100">
                <p className="text-gray-400 font-medium" style={{ fontSize: '10px' }}>
                    {esPreview ? 'Vista previa · No válida como comprobante' : '¡Gracias por tu preferencia!'}
                </p>
            </div>
        </div>
    );
};

export default NotaVentaTemplate;
