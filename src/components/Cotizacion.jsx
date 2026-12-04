import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  FaArrowLeft,
  FaPlus,
  FaTrash,
  FaMoneyBillWave,
  FaBroom,
  FaImage,
} from 'react-icons/fa';
import toast, { Toaster } from 'react-hot-toast';
import SelectorMoneda from './SelectorMoneda';
import NotaCotizacion from './pedidos/NotaCotizacion';
import { materialesDB } from '../utils/materialesNeonClient';
import { tiposProductoDB } from '../utils/tiposProductoDB';
import { MONEDAS, aMostrar, aSoles, formatear, tipoCambioValido } from '../utils/moneda';

const obtenerFechaHoy = () => {
  const hoy = new Date();
  const dd = String(hoy.getDate()).padStart(2, '0');
  const mm = String(hoy.getMonth() + 1).padStart(2, '0');
  const yyyy = hoy.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

const productoVacio = {
  metal: '',
  tipo_producto: '',
  descripcion: '',
  cantidad: '1',
  precio: '',
};

const Cotizacion = () => {
  const [clienteNombre, setClienteNombre] = useState('');

  const [moneda, setMoneda] = useState('PEN');
  const [tipoCambio, setTipoCambio] = useState('3.75');

  const [metales, setMetales] = useState([]);
  const [tipos, setTipos] = useState([]);
  const [productoActual, setProductoActual] = useState(productoVacio);
  const [productos, setProductos] = useState([]);

  const [envioInput, setEnvioInput] = useState('');
  const [envioSoles, setEnvioSoles] = useState(0);
  const [incluyeIgv, setIncluyeIgv] = useState(false);

  const [mostrarVistaJpg, setMostrarVistaJpg] = useState(false);

  useEffect(() => {
    let activo = true;

    materialesDB
      .getMetales()
      .then((rows) => {
        if (activo) setMetales((rows || []).map((r) => r.nombre));
      })
      .catch((error) => {
        console.error('Error al cargar metales:', error);
        toast.error('No se pudieron cargar los metales');
      });

    tiposProductoDB
      .getAll()
      .then((data) => {
        if (activo) setTipos(data || []);
      })
      .catch((error) => {
        console.error('Error al cargar tipos de producto:', error);
        toast.error('No se pudieron cargar los tipos de producto');
      });

    return () => {
      activo = false;
    };
  }, []);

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

  const handleProductoActualChange = (e) => {
    const { name, value } = e.target;
    setProductoActual((prev) => ({ ...prev, [name]: value }));
  };

  const handleAgregarProducto = () => {
    const desc = productoActual.descripcion.trim();
    const cant = parseFloat(productoActual.cantidad);
    const precioIngresado = parseFloat(productoActual.precio);

    if (!productoActual.metal || !productoActual.tipo_producto) {
      toast.error('Selecciona metal y tipo de producto');
      return;
    }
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
        metal: productoActual.metal,
        tipo_producto: productoActual.tipo_producto,
        descripcion: desc,
        cantidad: cant,
        precioUnitarioSoles,
      },
    ]);
    setProductoActual(productoVacio);
  };

  const handleEliminarProducto = (id) => {
    setProductos((prev) => prev.filter((item) => item.id !== id));
  };

  const handleLimpiar = () => {
    setClienteNombre('');
    setProductoActual(productoVacio);
    setProductos([]);
    setEnvioInput('');
    setEnvioSoles(0);
    setIncluyeIgv(false);
    setMostrarVistaJpg(false);
    toast.success('Cotización limpia');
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
            <input
              type="text"
              value={clienteNombre}
              onChange={(e) => setClienteNombre(e.target.value)}
              placeholder="Nombre del cliente..."
              className="w-full h-11 bg-gray-50 rounded-xl px-4 text-sm font-medium text-gray-900 border-none ring-1 ring-gray-200 focus:ring-2 focus:ring-blue-500 outline-none placeholder-gray-400"
            />
          </div>

          <hr className="border-gray-100" />

          {/* SECCIÓN PRODUCTOS */}
          <div className="space-y-3">
            <label className="text-xs font-bold text-gray-700 uppercase tracking-widest block">
              Añadir Producto
            </label>
            <div className="bg-gray-50 rounded-2xl p-3 ring-1 ring-gray-200 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  name="metal"
                  value={productoActual.metal}
                  onChange={handleProductoActualChange}
                  className="w-full h-11 bg-white rounded-lg px-3 text-xs font-medium border-none ring-1 ring-gray-200 text-gray-700 focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  <option value="">Metal...</option>
                  {metales.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <select
                  name="tipo_producto"
                  value={productoActual.tipo_producto}
                  onChange={handleProductoActualChange}
                  className="w-full h-11 bg-white rounded-lg px-3 text-xs font-medium border-none ring-1 ring-gray-200 text-gray-700 focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  <option value="">Tipo...</option>
                  {tipos.map((t) => (
                    <option key={t.id} value={t.nombre}>
                      {t.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <input
                type="text"
                name="descripcion"
                value={productoActual.descripcion}
                onChange={handleProductoActualChange}
                placeholder="Descripción (Ej. Anillo talla 7 con piedra ónix)"
                className="w-full h-11 bg-white rounded-lg px-3 text-xs sm:text-sm font-medium border-none ring-1 ring-gray-200 focus:ring-2 focus:ring-blue-500 text-gray-800 outline-none"
              />

              <div className="flex gap-2">
                <input
                  type="number"
                  inputMode="decimal"
                  min="1"
                  step="1"
                  name="cantidad"
                  value={productoActual.cantidad}
                  onChange={handleProductoActualChange}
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
                    name="precio"
                    value={productoActual.precio}
                    onChange={handleProductoActualChange}
                    placeholder="Precio"
                    className="w-full h-11 bg-white rounded-lg pl-8 pr-3 text-sm font-semibold text-gray-800 border-none ring-1 ring-gray-200 focus:ring-2 focus:ring-blue-500 outline-none"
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
                      <p className="text-xs sm:text-sm font-semibold text-gray-800 truncate">
                        {p.tipo_producto} - {p.descripcion}
                      </p>
                      <p className="text-xs text-gray-500">
                        {p.cantidad}x {p.metal} @ {formatear(p.precioUnitarioSoles, moneda, tipoCambio)} c/u
                      </p>
                    </div>
                    <div className="flex items-center gap-3 flex-shrink-0">
                      <span className="text-sm font-semibold text-blue-700">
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
                  className="w-full h-11 bg-gray-50 rounded-xl pl-8 pr-3 text-sm font-semibold text-gray-800 border-none ring-1 ring-gray-200 focus:ring-2 focus:ring-blue-500 outline-none"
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
              <div className="space-y-1.5 text-xs text-gray-600">
                {envioSoles > 0 && (
                  <div className="flex justify-between text-gray-600">
                    <span>Envío</span>
                    <span className="font-medium text-gray-800">
                      {formatear(envioSoles, moneda, tipoCambio)}
                    </span>
                  </div>
                )}

                {incluyeIgv && igvSoles > 0 && (
                  <div className="flex justify-between text-gray-600">
                    <span>IGV (18%)</span>
                    <span className="font-medium text-gray-800">
                      {formatear(igvSoles, moneda, tipoCambio)}
                    </span>
                  </div>
                )}

                <div className="flex justify-between items-end pt-3 border-t border-dashed border-gray-200">
                  <span className="text-xs font-bold uppercase tracking-widest text-gray-500">
                    TOTAL
                  </span>
                  <span className="text-xl font-semibold text-blue-700">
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

      <NotaCotizacion
        isOpen={mostrarVistaJpg}
        cotizacion={{
          clienteNombre,
          fecha: fechaHoy,
          productos,
          moneda,
          tipoCambio,
          envioSoles,
          igvSoles,
          totalSoles,
        }}
        onClose={() => setMostrarVistaJpg(false)}
      />
    </div>
  );
};

export default Cotizacion;
