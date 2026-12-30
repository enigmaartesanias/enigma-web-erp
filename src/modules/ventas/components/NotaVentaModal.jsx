import React, { useRef, useState } from 'react';
import { FaShareAlt, FaTimesCircle } from 'react-icons/fa';
import html2canvas from 'html2canvas';
import toast from 'react-hot-toast';
import NotaVentaTemplate from './NotaVentaTemplate';
import { normalizarClienteNota } from '../utils/notaVentaUtils';

const NotaVentaModal = ({ isOpen, onClose, ventaData }) => {
    const notaRef = useRef(null);
    const [exportando, setExportando] = useState(false);

    if (!isOpen || !ventaData) return null;

    const cliente = normalizarClienteNota(ventaData.cliente);
    const totalFormateado = (Number(ventaData.total) || 0).toFixed(2);
    const saldoPendiente = Math.max(0, Number(ventaData.saldoPendiente) || 0);

    const descargarBlob = (blob, fileName) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        toast.success('Imagen descargada');
    };

    const handleCompartir = async () => {
        if (!notaRef.current) return;
        setExportando(true);

        try {
            const canvas = await html2canvas(notaRef.current, {
                backgroundColor: '#ffffff',
                scale: 3,
                useCORS: true,
                logging: false
            });

            canvas.toBlob(async (blob) => {
                if (!blob) {
                    toast.error('Error al generar la imagen');
                    setExportando(false);
                    return;
                }

                const identificador = ventaData.esPreview
                    ? 'vista-previa'
                    : (ventaData.numeroVenta || 'venta');
                const fileName = `nota-venta-${identificador}.jpg`;
                const file = new File([blob], fileName, { type: 'image/jpeg' });

                const partesTexto = [
                    ventaData.esPreview
                        ? 'Nota de Venta (vista previa)'
                        : `Nota de Venta #${ventaData.numeroVenta || ''}`,
                    `Total: S/ ${totalFormateado}`
                ];
                if (cliente.nombre && cliente.nombre !== 'Cliente General') {
                    partesTexto.push(`Cliente: ${cliente.nombre}`);
                }
                if (saldoPendiente > 0) {
                    partesTexto.push(`Saldo pendiente: S/ ${saldoPendiente.toFixed(2)}`);
                }
                const texto = partesTexto.join(' · ');

                if (navigator.canShare && navigator.canShare({ files: [file] })) {
                    try {
                        await navigator.share({
                            files: [file],
                            title: 'Nota de Venta',
                            text: texto
                        });
                        toast.success('Compartido con éxito');
                    } catch (error) {
                        if (error.name !== 'AbortError') {
                            descargarBlob(blob, fileName);
                        }
                    }
                } else {
                    descargarBlob(blob, fileName);
                }

                setExportando(false);
            }, 'image/jpeg', 1.0);
        } catch (error) {
            console.error('Error al compartir la nota de venta:', error);
            toast.error('Error al generar la imagen');
            setExportando(false);
        }
    };

    return (
        <div
            className="fixed inset-0 overflow-y-auto"
            style={{
                zIndex: 100,
                backgroundColor: 'rgba(9, 9, 12, 0.78)',
                backdropFilter: 'blur(6px)',
                WebkitBackdropFilter: 'blur(6px)'
            }}
        >
            <div
                className="w-full flex items-center justify-center p-4"
                style={{ minHeight: '100%' }}
            >
            <div
                className="bg-white rounded-2xl shadow-2xl w-full flex flex-col relative overflow-hidden"
                style={{ maxWidth: '420px' }}
            >
                {/* Barra superior de acciones */}
                <div className="px-5 py-3.5 flex justify-between items-center bg-gray-50 border-b border-gray-100">
                    <span
                        className="font-bold text-gray-500 uppercase tracking-widest"
                        style={{ fontSize: '11px' }}
                    >
                        Nota de Venta
                    </span>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={handleCompartir}
                            disabled={exportando}
                            className="h-8 px-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors shadow-sm disabled:opacity-50"
                            title="Compartir o descargar JPG"
                        >
                            <FaShareAlt size={11} />
                            <span>{exportando ? 'Generando...' : 'Compartir'}</span>
                        </button>
                        <button
                            onClick={onClose}
                            className="h-8 w-8 bg-gray-200 text-gray-600 rounded-full flex items-center justify-center hover:bg-gray-300 transition-colors"
                            title="Cerrar"
                        >
                            <FaTimesCircle size={15} />
                        </button>
                    </div>
                </div>

                {/* Contenido exportable */}
                <div className="bg-white select-none" ref={notaRef}>
                    <NotaVentaTemplate ventaData={ventaData} />
                </div>
            </div>
            </div>
        </div>
    );
};

export default NotaVentaModal;
