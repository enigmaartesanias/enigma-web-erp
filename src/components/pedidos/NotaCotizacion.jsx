// src/components/pedidos/NotaCotizacion.jsx
import React, { useRef, useState } from 'react';
import { FaShareAlt, FaTimesCircle } from 'react-icons/fa';
import html2canvas from 'html2canvas';
import toast from 'react-hot-toast';
import { formatear } from '../../utils/moneda';

const NotaCotizacion = ({ isOpen, cotizacion, onClose }) => {
  const voucherRef = useRef(null);
  const [exportando, setExportando] = useState(false);

  if (!isOpen || !cotizacion) return null;

  const {
    clienteNombre = '',
    fecha = '',
    productos = [],
    moneda = 'PEN',
    tipoCambio = '',
    envioSoles = 0,
    igvSoles = 0,
    totalSoles = 0,
  } = cotizacion;

  const descargarBlob = (blob, fileName) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportarJPG = async () => {
    if (!voucherRef.current) return;
    setExportando(true);

    try {
      const canvas = await html2canvas(voucherRef.current, {
        scale: 3,
        backgroundColor: '#ffffff',
        useCORS: true,
        logging: false,
      });

      const nombreLimpio = (clienteNombre.trim() || 'Cliente')
        .replace(/[^\w\s-]/g, '')
        .replace(/\s+/g, '_');
      const fileName = `Cotizacion_${nombreLimpio}_${fecha.replace(/\//g, '-')}.jpg`;

      canvas.toBlob(
        async (blob) => {
          if (!blob) {
            toast.error('Error al generar la imagen');
            setExportando(false);
            return;
          }

          const file = new File([blob], fileName, { type: 'image/jpeg' });

          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            try {
              await navigator.share({
                files: [file],
                title: 'Cotización Enigma Artesanías',
                text: clienteNombre.trim()
                  ? `Cotización para ${clienteNombre.trim()}`
                  : 'Cotización Enigma Artesanías',
              });
              toast.success('Compartido con éxito');
            } catch (e) {
              if (e.name !== 'AbortError') {
                descargarBlob(blob, fileName);
              }
            }
          } else {
            descargarBlob(blob, fileName);
            toast.success('Imagen descargada');
          }

          setExportando(false);
        },
        'image/jpeg',
        1.0
      );
    } catch (error) {
      console.error('Error exportando cotización:', error);
      toast.error('Error al exportar cotización');
      setExportando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 overflow-y-auto h-full w-full flex items-center justify-center p-4"
      style={{
        zIndex: 100,
        backgroundColor: 'rgba(9, 9, 12, 0.78)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
      }}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full flex flex-col relative overflow-hidden"
        style={{ maxWidth: '420px' }}
      >
        {/* BARRA SUPERIOR DE ACCIONES */}
        <div className="px-5 py-3.5 flex justify-between items-center bg-gray-50 border-b border-gray-100">
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
            Vista previa
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportarJPG}
              disabled={exportando}
              className="h-8 px-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors shadow-sm disabled:opacity-50"
              title="Compartir o descargar JPG"
            >
              <FaShareAlt size={11} />
              <span>{exportando ? 'Generando...' : 'Compartir'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-8 w-8 bg-gray-200 text-gray-600 rounded-full flex items-center justify-center hover:bg-gray-300 transition-colors"
              title="Cerrar"
            >
              <FaTimesCircle size={15} />
            </button>
          </div>
        </div>

        {/* CONTENIDO EXPORTABLE EN JPG */}
        <div className="px-6 py-5 bg-white select-none" ref={voucherRef}>
          {/* ENCABEZADO */}
          <div className="flex items-start justify-between border-b border-gray-200 pb-3">
            <div>
              <h2 className="text-lg font-semibold tracking-wide text-gray-900">ENIGMA</h2>
              <p className="text-xs text-gray-500 mt-0.5">Artesanías y accesorios</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-gray-600">{fecha}</p>
            </div>
          </div>

          {/* CLIENTE */}
          <div className="pt-4">
            <p className="text-xs text-gray-500">Cotización</p>
            <div className="mt-2">
              <p className="text-gray-400" style={{ fontSize: '10px' }}>
                Cliente
              </p>
              <p className="text-sm text-gray-800">
                {clienteNombre.trim() || 'Cliente no especificado'}
              </p>
            </div>
          </div>

          {/* PRODUCTOS */}
          <div className="mt-4 space-y-2.5">
            {productos.map((p) => (
              <div key={p.id} className="flex justify-between items-start gap-3 text-xs">
                <div className="pr-2 leading-snug">
                  <p className="text-gray-800">
                    {p.cantidad}x {p.descripcion}
                  </p>
                  <p className="text-gray-400 mt-0.5" style={{ fontSize: '10px' }}>
                    {p.tipo_producto} · {p.metal}
                  </p>
                </div>
                <p className="text-gray-700 whitespace-nowrap">
                  {formatear(p.cantidad * p.precioUnitarioSoles, moneda, tipoCambio)}
                </p>
              </div>
            ))}
          </div>

          {/* TOTALES */}
          <div className="mt-4 border-t border-gray-200 pt-3 space-y-1.5 text-xs">
            {envioSoles > 0 && (
              <div className="flex justify-between text-gray-600">
                <span>Envío</span>
                <span className="text-gray-800">{formatear(envioSoles, moneda, tipoCambio)}</span>
              </div>
            )}

            {igvSoles > 0 && (
              <div className="flex justify-between text-gray-600">
                <span>IGV (18%)</span>
                <span className="text-gray-800">{formatear(igvSoles, moneda, tipoCambio)}</span>
              </div>
            )}

            <div className="flex justify-between items-baseline pt-2 border-t border-gray-100">
              <span className="text-xs text-gray-500 uppercase tracking-wide">Total</span>
              <span className="text-base font-semibold text-gray-900">
                {formatear(totalSoles, moneda, tipoCambio)}
              </span>
            </div>
          </div>

          {/* PIE */}
          <div className="mt-5 pt-3 border-t border-gray-100 text-center">
            <p className="text-gray-400" style={{ fontSize: '10px' }}>
              Válida solo el {fecha} · No es comprobante de pago
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default NotaCotizacion;
