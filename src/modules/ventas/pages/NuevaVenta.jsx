import React, { useState, useEffect } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { useVentas } from '../hooks/useVentas';
import { ventasDB } from '../../../utils/ventasClient';
import BuscadorProducto from '../components/BuscadorProducto';
import ItemVenta from '../components/ItemVenta';
import ResumenVenta from '../components/ResumenVenta';
import { Toaster, toast } from 'react-hot-toast';
import { FaArrowLeft, FaShoppingCart } from 'react-icons/fa';
import QRScanner from '../components/QRScanner';
import ClienteSelector from '../components/ClienteSelector';
import ModalCredito from '../components/ModalCredito';
import NotaVentaModal from '../components/NotaVentaModal';
import { getLocalDate } from '../../../utils/dateUtils';
import { buildNotaVentaData, getClienteVentaPayload } from '../utils/notaVentaUtils';
import { obtenerPrecioVenta } from '../../../utils/precioVenta';


const NuevaVenta = () => {
    const {
        cart, config, setConfig, totals,
        scanProduct, addProductToCart,
        updateItem, removeFromCart, clearCart
    } = useVentas();

    const [searchParams, setSearchParams] = useSearchParams();
    const navigate = useNavigate();

    // Auto-scan si viene un código por URL (desde inventario)
    useEffect(() => {
        const codigoUrl = searchParams.get('codigo');
        if (codigoUrl) {
            handleScan(codigoUrl);
            // Limpiar parámetro de la URL
            searchParams.delete('codigo');
            setSearchParams(searchParams);
        }
    }, [searchParams]);

    const [formaPago, setFormaPago] = useState('Efectivo');
    const [fechaVenta, setFechaVenta] = useState(getLocalDate());

    const [processing, setProcessing] = useState(false);
    const [showQRScanner, setShowQRScanner] = useState(false);
    const [showClienteSelector, setShowClienteSelector] = useState(false);
    const [showModalCredito, setShowModalCredito] = useState(false);

    // Estado para el modal de nota de venta
    const [showNotaVenta, setShowNotaVenta] = useState(false);
    const [ventaRegistrada, setVentaRegistrada] = useState(null);

    // Producto sin precio: bloquea la venta y ofrece ir a Inventario
    const [productoSinPrecio, setProductoSinPrecio] = useState(null);

    // Manejo de escaneo (Input manual o búsqueda exacta)
    const handleScan = async (codigo) => {
        const res = await scanProduct(codigo);
        const status = res?.status;
        if (status === 'added') {
            toast.success('Producto agregado', { position: 'bottom-center', duration: 1500 });
            return true;
        }
        if (status === 'no_price') {
            setProductoSinPrecio(res.producto);
            return false;
        }
        if (status === 'no_stock') {
            return false; // scanProduct ya muestra el aviso de stock
        }
        if (status === 'not_found') {
            toast.error('Producto no encontrado', { position: 'bottom-center' });
        }
        return false;
    };

    // Agregar desde selección manual (Dropdown)
    const handleSelectProduct = (product) => {
        const stock = parseInt(product.stock_actual) || 0;
        if (stock <= 0) {
            toast.error(`"${product.nombre}" no tiene stock disponible`, { position: 'bottom-center' });
            return;
        }
        if (!(obtenerPrecioVenta(product) > 0)) {
            setProductoSinPrecio(product);
            return;
        }
        const agregado = addProductToCart(product);
        if (agregado) {
            toast.success(`Agregado: ${product.nombre}`, { position: 'bottom-center' });
        }
    };

    // Validación previa a registrar la venta
    const validarCarrito = () => {
        if (cart.length === 0) return false;
        const sinPrecio = cart.filter(item => !(Number(item.precio_venta) > 0));
        if (sinPrecio.length > 0) {
            toast.error(`Corrige el precio de: ${sinPrecio.map(i => i.nombre).join(', ')}`, { duration: 4000, position: 'bottom-center' });
            return false;
        }
        if (!(Number(totals.total) > 0)) {
            toast.error('El total de la venta debe ser mayor a 0.', { duration: 4000, position: 'bottom-center' });
            return false;
        }
        return true;
    };

    // Seleccionar cliente
    const handleSelectCliente = (cliente) => {
        setConfig({ ...config, cliente });
        setShowClienteSelector(false);
        toast.success(`Cliente: ${cliente.nombre}`, { position: 'bottom-center', duration: 1500 });
    };

    // Procesar Venta
    const handleProcessVenta = async () => {
        if (!validarCarrito()) return;

        if (!window.confirm(`¿Confirmar venta por S/ ${totals.total.toFixed(2)}?`)) return;

        setProcessing(true);
        try {
            // Calcular costo de reposición de materiales sumando (costo × cantidad) de cada item
            const costoReposicion = cart.reduce((sum, item) => sum + ((item.costo || 0) * item.cantidad), 0);
            const clienteVenta = getClienteVentaPayload(config.cliente);

            const ventaData = {
                cliente_nombre: clienteVenta.nombre,
                cliente_documento: clienteVenta.documento,
                subtotal: totals.subtotal,
                descuento_monto: totals.descuento,
                impuesto_monto: totals.impuesto,
                total: totals.total,
                forma_pago: formaPago, // Usar forma de pago del estado
                fecha_venta: fechaVenta,
                observaciones: '',
                costo_material_reposicion: costoReposicion,
                detalles: cart.map(item => ({
                    producto_id: item.id,
                    cantidad: item.cantidad,
                    precio_unitario: item.precio_venta,
                    producto_nombre: item.nombre,
                    producto_codigo: item.codigo
                }))
            };

            const venta = await ventasDB.createVenta(ventaData);

            toast.success('¡Venta registrada con éxito!', {
                duration: 3000,
                icon: '🎉'
            });


            // Abrir modal automáticamente con los datos de la venta
            const totalVenta = Number(venta.total) || 0;
            setVentaRegistrada(buildNotaVentaData({
                numeroVenta: venta.codigo_venta,
                fecha: fechaVenta || venta.fecha_venta,
                cliente: {
                    nombre: venta.cliente_nombre || clienteVenta.nombre,
                    documento: venta.cliente_documento || clienteVenta.documento,
                    telefono: config.cliente?.telefono || ''
                },
                productos: cart,
                subtotal: venta.subtotal,
                igv: venta.impuesto_monto || 0,
                descuento: venta.descuento_monto || 0,
                total: totalVenta,
                formaPago: venta.forma_pago || formaPago,
                esCredito: false,
                pagado: totalVenta,
                saldoPendiente: 0
            }));
            setShowNotaVenta(true);

            clearCart();
        } catch (error) {
            console.error(error);
            const errorMsg = error?.message || 'Error desconocido';
            toast.error(`Error: ${errorMsg}`, { duration: 4000 });
        } finally {
            setProcessing(false);
        }
    };

    // Procesar Venta a Crédito
    const handleProcessVentaCredito = async (datosCredito) => {
        if (!validarCarrito()) return;

        setProcessing(true);
        try {
            // Calcular saldo pendiente inicial antes del pago
            const adelanto = Number(datosCredito.a_cuenta) || 0;
            const saldoPendienteInicial = totals.total;

            // Calcular costo de reposición de materiales
            const costoReposicion = cart.reduce((sum, item) => sum + ((item.costo || 0) * item.cantidad), 0);
            const clienteVenta = getClienteVentaPayload(config.cliente);

            // 1. Crear venta con campos de crédito
            const ventaData = {
                cliente_nombre: clienteVenta.nombre || 'Cliente General',
                cliente_documento: clienteVenta.documento,
                subtotal: totals.subtotal,
                descuento_monto: totals.descuento,
                impuesto_monto: totals.impuesto,
                total: totals.total,
                forma_pago: 'Crédito',
                fecha_venta: fechaVenta,
                observaciones: datosCredito.observaciones || '',
                costo_material_reposicion: costoReposicion,
                // Campos de crédito
                es_credito: true,
                saldo_pendiente: saldoPendienteInicial,
                fecha_vencimiento: datosCredito.fecha_vencimiento,
                detalles: cart.map(item => ({
                    producto_id: item.id,
                    cantidad: item.cantidad,
                    precio_unitario: item.precio_venta,
                    producto_nombre: item.nombre,
                    producto_codigo: item.codigo
                }))
            };

            const venta = await ventasDB.createVenta(ventaData);

            // 2. Si hubo adelanto, registrar pago inicial
            if (adelanto > 0) {
                await ventasDB.registrarPago(
                    venta.id,
                    adelanto,
                    'Efectivo',
                    'Pago inicial / Adelanto'
                );
            }

            toast.success('¡Venta a crédito registrada!', {
                duration: 3000,
                icon: '💳'
            });

            // Abrir modal automáticamente con los datos de la venta a crédito
            const totalVenta = Number(venta.total) || 0;
            const saldoPendiente = Math.max(0, totalVenta - adelanto);
            setVentaRegistrada(buildNotaVentaData({
                numeroVenta: venta.codigo_venta,
                fecha: fechaVenta || venta.fecha_venta,
                cliente: {
                    nombre: venta.cliente_nombre || clienteVenta.nombre,
                    documento: venta.cliente_documento || clienteVenta.documento,
                    telefono: config.cliente?.telefono || ''
                },
                productos: cart,
                subtotal: venta.subtotal,
                igv: venta.impuesto_monto || 0,
                descuento: venta.descuento_monto || 0,
                total: totalVenta,
                formaPago: venta.forma_pago || 'Crédito',
                esCredito: true,
                pagado: Math.min(adelanto, totalVenta),
                saldoPendiente,
                fechaVencimiento: datosCredito.fecha_vencimiento || venta.fecha_vencimiento || ''
            }));
            setShowNotaVenta(true);

            clearCart();
        } catch (error) {
            console.error(error);
            toast.error('Error al registrar venta a crédito');
        } finally {
            setProcessing(false);
        }
    };

    const handlePreview = () => {
        if (cart.length === 0) {
            alert("Agregue al menos un producto");
            return;
        }
        setVentaRegistrada(buildNotaVentaData({
            fecha: fechaVenta,
            cliente: config.cliente,
            productos: cart,
            subtotal: totals.subtotal,
            igv: totals.impuesto,
            descuento: totals.descuento,
            total: totals.total,
            formaPago,
            esCredito: formaPago === 'CREDITO',
            pagado: 0,
            saldoPendiente: formaPago === 'CREDITO' ? totals.total : 0,
            esPreview: true
        }));
        setShowNotaVenta(true);
    };

    return (
        <div className="h-screen flex flex-col overflow-hidden bg-gray-100">
            <Toaster />

            {/* Header / Nav de Regreso */}
            <div className="bg-white px-4 py-3 border-b border-gray-100 flex-shrink-0">
                <Link to="/inventario-home" className="flex items-center text-gray-600 hover:text-blue-600 transition-colors w-fit">
                    <FaArrowLeft className="mr-2" size={14} />
                    <span className="font-semibold text-sm">Enigma Sistema ERP</span>
                </Link>
            </div>

            {/* QR Scanner Modal */}
            <QRScanner
                isOpen={showQRScanner}
                onClose={() => setShowQRScanner(false)}
                onScan={handleScan}
            />

            {/* Cliente Selector Modal */}
            <ClienteSelector
                isOpen={showClienteSelector}
                onClose={() => setShowClienteSelector(false)}
                onSelect={handleSelectCliente}
            />

            {/* Modal Crédito */}
            <ModalCredito
                isOpen={showModalCredito}
                onClose={() => setShowModalCredito(false)}
                total={totals.total}
                cliente={config.cliente}
                detallesProductos={cart}
                onConfirmar={handleProcessVentaCredito}
            />

            {/* Modal Nota de Venta - Se abre automáticamente al registrar */}
            <NotaVentaModal
                isOpen={showNotaVenta}
                onClose={() => setShowNotaVenta(false)}
                ventaData={ventaRegistrada}
            />

            {/* Modal: producto sin precio de venta */}
            {productoSinPrecio && (
                <div
                    className="fixed inset-0 z-[120] bg-black/50 flex items-center justify-center p-4"
                    onClick={() => setProductoSinPrecio(null)}
                >
                    <div
                        className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="px-5 pt-5 pb-2 text-center">
                            <div className="mx-auto w-12 h-12 rounded-full bg-red-50 border border-red-100 flex items-center justify-center text-red-500 text-xl font-black mb-3">
                                !
                            </div>
                            <h3 className="text-base font-bold text-gray-900">Producto sin precio de venta</h3>
                            <p className="mt-2 text-xs text-gray-600 leading-relaxed">
                                <span className="font-semibold text-gray-800">{productoSinPrecio.nombre?.trim()}</span>
                                {' '}({productoSinPrecio.codigo_usuario}) no tiene precio asignado.
                                Debes ponerle un precio en Inventario antes de venderlo.
                            </p>
                        </div>
                        <div className="p-4 pt-3 flex flex-col gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    const id = productoSinPrecio.id;
                                    setProductoSinPrecio(null);
                                    navigate(`/inventario/editar/${id}`);
                                }}
                                className="w-full py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition"
                            >
                                Poner precio en Inventario
                            </button>
                            <button
                                type="button"
                                onClick={() => setProductoSinPrecio(null)}
                                className="w-full py-2.5 rounded-xl border border-gray-200 text-gray-600 text-xs font-bold hover:bg-gray-50 transition"
                            >
                                Cancelar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Main Content - Grid Layout */}
            <main className="flex-1 overflow-hidden flex flex-col md:flex-row">

                {/* Columna Izquierda (Desktop): Buscador y Lista de Items */}
                <section className="hidden md:flex flex-1 flex-col h-full bg-gray-50 relative overflow-hidden order-2 md:order-1 border-r border-gray-200">
                    <div className="p-4 bg-gray-50 border-b border-gray-200 z-20 flex-shrink-0 shadow-sm">
                        <BuscadorProducto
                            onScan={handleScan}
                            onSelect={handleSelectProduct}
                            onQRClick={() => setShowQRScanner(true)}
                        />
                    </div>

                    <div className="flex-1 overflow-y-auto bg-gray-50">
                        {cart.length === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center text-gray-300">
                                <FaShoppingCart size={48} className="mb-4 opacity-20" />
                                <p className="text-[11px] uppercase tracking-[0.2em] font-medium text-gray-400 italic">Esperando productos...</p>
                            </div>
                        ) : (
                            <div className="divide-y divide-gray-200">
                                {cart.map(item => (
                                    <ItemVenta
                                        key={item.id}
                                        item={item}
                                        onUpdateItem={updateItem}
                                        onRemove={removeFromCart}
                                    />
                                ))}
                            </div>
                        )}
                    </div>
                </section>

                {/* Columna Derecha (Mobile & Desktop): Resumen y Totales */}
                {/* En Mobile ocupa 100%. En Desktop ocupa 320px (w-80) */}
                <section className="w-full md:w-80 bg-white shadow-xl z-30 flex-shrink-0 flex flex-col h-full order-1 md:order-2">
                    <ResumenVenta
                        totals={totals}
                        config={config}
                        setConfig={setConfig}
                        onProcess={handleProcessVenta}
                        processing={processing}
                        onClienteClick={() => setShowClienteSelector(true)}
                        onScan={handleScan}
                        onSelect={handleSelectProduct}
                        onQRClick={() => setShowQRScanner(true)}
                        cart={cart}
                        onUpdateItem={updateItem}
                        onRemove={removeFromCart}
                        formaPago={formaPago}
                        setFormaPago={setFormaPago}
                        onCreditoClick={() => setShowModalCredito(true)}
                        onCancel={clearCart}
                        fechaVenta={fechaVenta}
                        setFechaVenta={setFechaVenta}
                        onPreview={handlePreview}
                        // En desktop pasamos false implícitamente si quisiéramos controlar, pero aquí pasamos true.
                        // El truco es que ResumenVenta oculte la lista en MD.
                        showCartList={true}
                    />
                </section>

            </main>
        </div>
    );
};

export default NuevaVenta;
