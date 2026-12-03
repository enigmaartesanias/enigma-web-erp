import React, { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  FaArrowLeft,
  FaPlus,
  FaTrash,
  FaMoneyBillWave,
  FaBroom,
  FaImage,
  FaShareAlt,
  FaTimesCircle,
} from 'react-icons/fa';
import html2canvas from 'html2canvas';
import toast, { Toaster } from 'react-hot-toast';
import SelectorMoneda from './SelectorMoneda';
import { MONEDAS, aMostrar, aSoles, formatear, tipoCambioValido } from '../utils/moneda';

const obtenerFechaHoy = () => {
  const hoy = new Date();
  const dd = String(hoy.getDate()).padStart(2, '0');
  const mm = String(hoy.getMonth() + 1).padStart(2, '0');
  const yy = String(hoy.getFullYear()).slice(-2);
  return `${dd}/${mm}/${yy}`;
};

const Cotizacion = () => {
  const [clienteNombre, setClienteNombre] = useState('');
  const [clienteTelefono, setClienteTelefono] = useState('');

  const [moneda, setMoneda] = useState('PEN');
  const [tipoCambio, setTipoCambio] = useState('3.75');

  const [productoActual, setProductoActual] = useState({
    descripcion: '',
    cantidad: '1',
    precio: '',
  });
  const [productos, setProductos] = useState([]);

  const [envioInput, setEnvioInput] = useState('');
  const [envioSoles, setEnvioSoles] = useState(0);
  const [incluyeIgv, setIncluyeIgv] = useState(false);

  const [mostrarVistaJpg, setMostrarVistaJpg] = useState(false);
  const [exportando, setExportando] = useState(false);
  const voucherRef = useRef(null);

  const simboloActivo = (MONEDAS[moneda] || MONEDAS.PEN).simbolo;
  const tcValido = moneda === 'PEN' || tipoCambioValido(tipoCambio);

  const subtotalSoles = productos.reduce(
    (acc, item) => acc + item.cantidad * item.precioUnitarioSoles,
    0
  );
  const igvSoles = incluyeIgv ? subtotalSoles * 0.18 : 0;
  const totalSoles = subtotalSoles + envioSoles + igvSoles;

  const handleMonedaChange = (nuevaMoneda) => {
    if (nuevaMoneda === moneda) return;
    setMoneda(nuevaMoneda);
    if (envioSoles > 0) {
      const valido = nuevaMoneda === 'PEN' || tipoCambioValido(tipoCambio);
      setEnvioInput(valido ? aMostrar(envioSoles, nuevaMoneda, tipoCambio).toFixed(2) : '');
    } else {
      setEnvioInput('');
    }
  };

  const handleTipoCambioChange = (nuevoTc) => {
    setTipoCambio(nuevoTc);
    if (moneda === 'USD' && envioSoles > 0 && tipoCambioValido(nuevoTc)) {
      setEnvioInput(aMostrar(envioSoles, 'USD', nuevoTc).toFixed(2));
    }
  };

  const handleEnvioChange = (e) => {
    const val = e.target.value;
    setEnvioInput(val);
    if (val === '' || Number(val) < 0) {
      setEnvioSoles(0);
      return;
    }
    if (moneda === 'USD' && !tipoCambioValido(tipoCambio)) {
      return;
    }
    setEnvioSoles(aSoles(val, moneda, tipoCambio));
  };

  const handleAgregarProducto = () => {
    const desc = productoActual.descripcion.trim();
    const cant = parseFloat(productoActual.cantidad);
    const precioIngresado = parseFloat(productoActual.precio);

    if (!desc || Number.isNaN(cant) || cant <= 0 || Number.isNaN(precioIngresado) || precioIngresado < 0) {
      toast.error('Completa descripción, cantidad y precio válidos');
      return;
    }
    if (moneda === 'USD' && !tipoCambioValido(tipoCambio)) {
      toast.error('Ingresa un tipo de cambio válido mayor a 0');
      return;
    }

    const precioUnitarioSoles = aSoles(precioIngresado, moneda, tipoCambio);

    setProductos((prev) => [
      ...prev,
      {
        id: Date.now() + Math.random(),
        descripcion: desc,
        cantidad: cant,
        precioUnitarioSoles,
      },
    ]);
    setProductoActual({ descripcion: '', cantidad: '1', precio: '' });
  };

  const handleEliminarProducto = (id) => {
    setProductos((prev) => prev.filter((item) => item.id !== id));
  };

  const handleLimpiar = () => {
    setClienteNombre('');
    setClienteTelefono('');
    setProductoActual({ descripcion: '', cantidad: '1', precio: '' });
    setProductos([]);
    setEnvioInput('');
    setEnvioSoles(0);
    setIncluyeIgv(false);
    setMostrarVistaJpg(false);
    toast.success('Cotización limpia');
  };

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

      const fileName = `Cotizacion_Enigma_${moneda}_${Date.now()}.jpg`;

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

  const puedeGenerarJpg = productos.length > 0 && tcValido;
  const fechaHoy = obtenerFechaHoy();

  return (
    <div className="container mx-auto p-3 md:p-6 bg-gray-50 min-h-screen pb-20 font-sans">
      <Toaster position="top-right" />

      <div className="mb-4 max-w-2xl mx-auto">
        <Link
          to="/admin"
          className="flex items-center text-gray-500 hover:text-gray-800 transition-colors w-fit text-sm font-medium"
        >
          <FaArrowLeft className="mr-2" />
          <span>Volver</span>
        </Link>
      </div>

      <div className="bg-white shadow-sm md:shadow-lg rounded-2xl p-4 md:p-6 mb-8 max-w-2xl mx-auto border border-gray-100">
        <div className="flex justify-between items-center border-b border-gray-100 pb-4 mb-5">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-gray-800 tracking-tight">
              Nueva Cotización
            </h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Cotizador rápido en memoria (sin guardar en base de datos)
            </p>
          </div>
          <button
            type="button"
            onClick={handleLimpiar}
            className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-800 font-semibold bg-gray-100 hover:bg-gray-200 px-3 py-1.5 rounded-full transition-colors"
          >
            <FaBroom size={11} />
            <span>Limpiar</span>
          </button>
        </div>

        <div className="space-y-5">
          {/* SECCIÓN MONEDA */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-gray-700 uppercase tracking-widest block">
              Moneda
            </label>
            <SelectorMoneda
              moneda={moneda}
              onMonedaChange={handleMonedaChange}
              tipoCambio={tipoCambio}
              onTipoCambioChange={handleTipoCambioChange}
            />
          </div>

          <hr className="border-gray-100" />

          {/* SECCIÓN CLIENTE (OPCIONAL) */}
          <div className="space-y-3">
            <label className="text-xs font-bold text-gray-700 uppercase tracking-widest block">
              Cliente (Opcional)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={clienteNombre}
                onChange={(e) => setClienteNombre(e.target.value)}
                placeholder="Nombre del cliente..."
                className="w-full h-11 bg-gray-50 rounded-xl px-4 text-sm font-medium text-gray-900 border-none ring-1 ring-gray-200 focus:ring-2 focus:ring-blue-500 outline-none placeholder-gray-400"
              />
              <input
                type="tel"
                inputMode="tel"
                value={clienteTelefono}
                onChange={(e) => setClienteTelefono(e.target.value)}
                placeholder="Teléfono (opcional)..."
                className="w-full h-11 bg-gray-50 rounded-xl px-4 text-sm font-medium text-gray-900 border-none ring-1 ring-gray-200 focus:ring-2 focus:ring-blue-500 outline-none placeholder-gray-400"
              />
            </div>
          </div>

          <hr className="border-gray-100" />

          {/* SECCIÓN PRODUCTOS */}
          <div className="space-y-3">
            <label className="text-xs font-bold text-gray-700 uppercase tracking-widest block">
              Añadir Producto
            </label>
            <div className="bg-gray-50 rounded-2xl p-3 ring-1 ring-gray-200 space-y-2">
              <input
                type="text"
                value={productoActual.descripcion}
                onChange={(e) =>
                  setProductoActual((prev) => ({ ...prev, descripcion: e.target.value }))
                }
                placeholder="Descripción (Ej. Pulsera artesanal)"
                className="w-full h-11 bg-white rounded-lg px-3 text-xs sm:text-sm font-medium border-none ring-1 ring-gray-200 focus:ring-2 focus:ring-blue-500 text-gray-800 outline-none"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  inputMode="decimal"
                  min="1"
                  step="1"
                  value={productoActual.cantidad}
                  onChange={(e) =>
                    setProductoActual((prev) => ({ ...prev, cantidad: e.target.value }))
                  }
                  placeholder="Cant."
                  className="w-20 sm:w-24 h-11 bg-white rounded-lg px-3 text-center text-sm font-medium border-none ring-1 ring-gray-200 text-gray-900 flex-shrink-0 outline-none"
                />
                <div className="relative flex-1 min-w-0">
                  <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 text-sm font-semibold">
                    {simboloActivo}
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={productoActual.precio}
                    onChange={(e) =>
                      setProductoActual((prev) => ({ ...prev, precio: e.target.value }))
                    }
                    placeholder="Precio"
                    className="w-full h-11 bg-white rounded-lg pl-8 pr-3 text-sm font-bold text-gray-800 border-none ring-1 ring-gray-200 focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAgregarProducto}
                  title="Agregar producto"
                  className="h-11 w-11 bg-blue-600 text-white rounded-lg flex items-center justify-center hover:bg-blue-700 active:scale-95 transition-transform shadow-sm flex-shrink-0"
                >
                  <FaPlus size={14} />
                </button>
              </div>
            </div>

            {productos.length > 0 && (
              <div className="space-y-2 mt-3">
                {productos.map((p) => (
                  <div
                    key={p.id}
                    className="flex justify-between items-center bg-white p-3 rounded-xl border border-gray-200 shadow-sm"
                  >
                    <div className="flex-1 min-w-0 pr-3">
                      <p className="text-xs sm:text-sm font-bold text-gray-800 truncate">
                        {p.cantidad}x {p.descripcion}
                      </p>
                      <p className="text-xs text-gray-500">
                        {formatear(p.precioUnitarioSoles, moneda, tipoCambio)} c/u
                      </p>
                    </div>
                    <div className="flex items-center gap-3 flex-shrink-0">
                      <span className="text-sm font-black text-blue-700">
                        {formatear(p.cantidad * p.precioUnitarioSoles, moneda, tipoCambio)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleEliminarProducto(p.id)}
                        className="text-red-400 hover:text-red-600 p-1"
                        title="Quitar"
                      >
                        <FaTrash size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <hr className="border-gray-100" />

          {/* SECCIÓN ENVÍO E IGV */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-gray-700 uppercase tracking-widest block mb-1.5">
                Envío (Opcional)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 text-sm font-semibold">
                  {simboloActivo}
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={envioInput}
                  onChange={handleEnvioChange}
                  placeholder="0.00"
                  className="w-full h-11 bg-gray-50 rounded-xl pl-8 pr-3 text-sm font-bold text-gray-800 border-none ring-1 ring-gray-200 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
            </div>

            <div className="flex items-end">
              <label className="w-full h-11 flex items-center justify-between px-3.5 bg-gray-50 rounded-xl ring-1 ring-gray-200 cursor-pointer hover:bg-gray-100 transition-colors">
                <span className="text-xs font-bold text-gray-700 uppercase tracking-wide">
                  Aplicar IGV (18%)
                </span>
                <input
                  type="checkbox"
                  checked={incluyeIgv}
                  onChange={(e) => setIncluyeIgv(e.target.checked)}
                  className="h-4 w-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500 cursor-pointer"
                />
              </label>
            </div>
          </div>

          <hr className="border-gray-100" />

          {/* RESUMEN */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-gray-200 space-y-3">
            <div className="border-b border-gray-100 pb-2.5">
              <span className="text-xs font-bold text-blue-800 uppercase tracking-widest flex items-center gap-2">
                <FaMoneyBillWave className="text-blue-500" /> Resumen de Cotización
              </span>
            </div>

            {productos.length === 0 ? (
              <p className="text-xs text-gray-400 italic py-2 text-center">
                Agrega al menos un producto para ver el resumen.
              </p>
            ) : (
              <div className="space-y-2 text-xs text-gray-600 font-medium">
                {productos.map((p) => (
                  <div key={p.id} className="flex justify-between gap-2 text-gray-700">
                    <span className="truncate">
                      {p.cantidad}x {p.descripcion}
                    </span>
                    <span className="font-semibold text-gray-900 whitespace-nowrap">
                      {formatear(p.cantidad * p.precioUnitarioSoles, moneda, tipoCambio)}
                    </span>
                  </div>
                ))}

                <div className="border-t border-gray-100 pt-2 space-y-1.5">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span className="font-semibold text-gray-800">
                      {formatear(subtotalSoles, moneda, tipoCambio)}
                    </span>
                  </div>

                  {envioSoles > 0 && (
                    <div className="flex justify-between text-blue-600">
                      <span>Envío</span>
                      <span className="font-semibold">
                        {formatear(envioSoles, moneda, tipoCambio)}
                      </span>
                    </div>
                  )}

                  {incluyeIgv && igvSoles > 0 && (
                    <div className="flex justify-between text-gray-600">
                      <span>IGV (18%)</span>
                      <span className="font-semibold">
                        {formatear(igvSoles, moneda, tipoCambio)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex justify-between items-end pt-3 border-t border-dashed border-gray-200">
                  <span className="text-xs font-bold uppercase tracking-widest text-gray-500">
                    TOTAL
                  </span>
                  <span className="text-xl font-black text-blue-700">
                    {formatear(totalSoles, moneda, tipoCambio)}
                  </span>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!puedeGenerarJpg}
            onClick={() => setMostrarVistaJpg(true)}
            className={`w-full h-12 rounded-xl shadow-lg text-sm font-bold uppercase tracking-widest text-white transition-all flex justify-center items-center gap-2 ${
              puedeGenerarJpg
                ? 'bg-blue-600 hover:bg-blue-700 cursor-pointer'
                : 'bg-gray-400 cursor-not-allowed shadow-none'
            }`}
          >
            <FaImage size={15} />
            <span>Generar JPG</span>
          </button>
        </div>
      </div>

      {/* MODAL DE VISTA PREVIA Y EXPORTACIÓN JPG */}
      {mostrarVistaJpg && (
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
              <span className="text-xs font-bold text-gray-500 uppercase tracking-widest">
                Vista Previa Cotización
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportarJPG}
                  disabled={exportando}
                  className="h-8 px-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors shadow-sm disabled:opacity-50"
                  title="Compartir o Descargar JPG"
                >
                  <FaShareAlt size={11} />
                  <span>{exportando ? 'Generando...' : 'Compartir'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMostrarVistaJpg(false)}
                  className="h-8 w-8 bg-gray-200 text-gray-600 rounded-full flex items-center justify-center hover:bg-gray-300 transition-colors"
                >
                  <FaTimesCircle size={15} />
                </button>
              </div>
            </div>

            {/* CONTENIDO EXPORTABLE EN JPG */}
            <div className="p-6 bg-white select-none" ref={voucherRef}>
              {/* ENCABEZADO DE MARCA */}
              <div className="text-center pb-3 border-b border-gray-200">
                <h2 className="text-xl font-black tracking-widest text-gray-900 font-serif leading-tight">
                  ENIGMA
                </h2>
                <p
                  className="uppercase tracking-widest text-gray-500 font-medium mt-0.5"
                  style={{ fontSize: '10px' }}
                >
                  artesanías y accesorios
                </p>
              </div>

              <div className="pt-4 space-y-4">
                {/* Etiqueta y Fecha */}
                <div className="flex justify-between items-start">
                  <div>
                    <div
                      className="inline-block bg-blue-50 text-blue-800 font-bold px-2 py-0.5 rounded border border-blue-200 uppercase tracking-wider mb-1"
                      style={{ fontSize: '9px' }}
                    >
                      Cotización
                    </div>
                    <h3 className="text-xs font-bold font-mono tracking-wide text-gray-800 uppercase">
                      PRESUPUESTO ({moneda})
                    </h3>
                  </div>
                  <span className="text-xs font-mono font-bold text-gray-500">{fechaHoy}</span>
                </div>

                {/* Datos de Cliente (si hay) */}
                {(clienteNombre.trim() || clienteTelefono.trim()) && (
                  <div className="border-b border-gray-100 pb-3">
                    <span
                      className="font-bold text-gray-400 uppercase tracking-wider block"
                      style={{ fontSize: '10px' }}
                    >
                      Cliente
                    </span>
                    {clienteNombre.trim() && (
                      <p className="text-sm font-semibold text-gray-900">{clienteNombre.trim()}</p>
                    )}
                    {clienteTelefono.trim() && (
                      <p className="text-xs text-gray-500">{clienteTelefono.trim()}</p>
                    )}
                  </div>
                )}

                {/* Lista de Productos */}
                <div className="space-y-2.5 py-1">
                  {productos.map((p) => (
                    <div key={p.id} className="flex justify-between items-start text-xs">
                      <div className="pr-3 leading-snug">
                        <span className="font-bold text-gray-900">{p.cantidad}x </span>
                        <span className="text-gray-800">{p.descripcion}</span>
                      </div>
                      <span className="font-bold text-gray-900 whitespace-nowrap">
                        {formatear(p.cantidad * p.precioUnitarioSoles, moneda, tipoCambio)}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Desglose y Total */}
                <div className="border-t border-gray-200 pt-3 space-y-2">
                  <div className="flex justify-between text-xs text-gray-600">
                    <span>Subtotal</span>
                    <span className="font-semibold text-gray-800">
                      {formatear(subtotalSoles, moneda, tipoCambio)}
                    </span>
                  </div>

                  {envioSoles > 0 && (
                    <div className="flex justify-between text-xs text-blue-700">
                      <span>Envío</span>
                      <span className="font-semibold">
                        {formatear(envioSoles, moneda, tipoCambio)}
                      </span>
                    </div>
                  )}

                  {incluyeIgv && igvSoles > 0 && (
                    <div className="flex justify-between text-xs text-gray-600">
                      <span>IGV (18%)</span>
                      <span className="font-semibold">
                        {formatear(igvSoles, moneda, tipoCambio)}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between items-baseline pt-2 border-t border-dashed border-gray-200">
                    <span className="text-xs font-bold text-gray-900 uppercase tracking-wide">
                      TOTAL
                    </span>
                    <span className="text-base font-black text-gray-900">
                      {formatear(totalSoles, moneda, tipoCambio)}
                    </span>
                  </div>
                </div>

                {/* Pie */}
                <div className="pt-2 text-center border-t border-gray-100">
                  <p className="text-gray-400 font-medium" style={{ fontSize: '10px' }}>
                    Cotización referencial · Enigma Artesanías
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Cotizacion;
