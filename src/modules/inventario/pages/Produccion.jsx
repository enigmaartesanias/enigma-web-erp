import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { produccionDB } from '../../../utils/produccionNeonClient';
import { materialesDB } from '../../../utils/materialesNeonClient';
import { productosExternosDB } from '../../../utils/productosExternosNeonClient';
import { enviarProductoAWeb } from '../../../utils/webSyncClient';
import { getLocalDate } from '../../../utils/dateUtils';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FaArrowLeft, FaTrash } from 'react-icons/fa';
import toast, { Toaster } from 'react-hot-toast';
import ConfirmModal from '../../../components/ui/ConfirmModal';
import { calcularCostos } from './produccion/calcularCostos.js';
import { SUELDO_HORA_DEFECTO } from './produccion/constantes.js';
import AnularModal from './produccion/components/AnularModal';
import CostosModal from './produccion/components/CostosModal';
import DetalleModal from './produccion/components/DetalleModal';
import ProduccionForm from './produccion/components/ProduccionForm';
import ProduccionTable from './produccion/components/ProduccionTable';
import { useProduccionData } from './produccion/hooks/useProduccionData';

const isActiveProduccion = (p) =>
    p.estado_produccion !== 'anulado'
    && (p.estado_produccion !== 'terminado' || p.pendiente_inventario);

const Produccion = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);
    const {
        produccion,
        pedidosPendientes,
        pedidosPendientesLoaded,
        tiposProducto,
        metalesDisponibles,
        refrescar
    } = useProduccionData();
    const [editingId, setEditingId] = useState(null);
    const [filterType, setFilterType] = useState('pedidos');
    const [searchTerm, setSearchTerm] = useState('');
    const [showDetailModal, setShowDetailModal] = useState(false);
    const [selectedItem, setSelectedItem] = useState(null);

    // Modal Anulación con Motivo
    const [showAnularModal, setShowAnularModal] = useState(false);
    const [itemToAnular, setItemToAnular] = useState(null);
    const [motivoAnulacion, setMotivoAnulacion] = useState('');

    // Modal Enviar a Stock
    const [currentPage, setCurrentPage] = useState(1);

    // Modal Registrar Costos al Finalizar
    const [showCostosModal, setShowCostosModal] = useState(false);
    const [itemToFinish, setItemToFinish] = useState(null);
    // Destino de una producción STOCK: 'stock_web' (recomendado) o 'solo_stock'.
    const [destinoWeb, setDestinoWeb] = useState('stock_web');
    const [costosFormData, setCostosFormData] = useState({
        costo_insumos_extra: '',
        peso_material_gramos: '',
        horas_trabajo_real: '',
        precio_venta: '',
        sueldo_hora_objetivo: SUELDO_HORA_DEFECTO.toFixed(2),
        merma_porcentaje: '3'
    });

    useEffect(() => {
        if (showCostosModal || showDetailModal || showAnularModal) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [showCostosModal, showDetailModal, showAnularModal]);

    const autoSelectedRef = useRef(null);

    const [confirmModal, setConfirmModal] = useState({
        isOpen: false,
        title: '',
        message: '',
        icon: null,
        confirmText: '',
        confirmColor: 'blue',
        onConfirm: () => { }
    });

    const initialFormState = {
        tipo_produccion: 'STOCK',
        pedido_id: null,
        detalle_pedido_id: null,
        precio_venta_unitario: '',
        metal: '',
        tipo_producto: '',
        nombre_producto: '',
        cantidad: '',
        costo_materiales: '',
        mano_de_obra: '',
        costo_herramientas: '',
        otros_gastos: '',
        costo_insumos_extra: '',
        estado_produccion: 'en_proceso',
        observaciones: '',
        codigo_producto: '',
        fecha_produccion: getLocalDate(),
        complejidad: 'Normal',
        peso_material_gramos: '',
        horas_trabajo_real: '',
        sueldo_hora_objetivo: SUELDO_HORA_DEFECTO.toFixed(2),
        es_bisuteria: false,
        costo_empaque: '',
        costo_envio_asumido: ''
    };

    const [formData, setFormData] = useState(initialFormState);
    const [showDatePicker, setShowDatePicker] = useState(false);

    const urlPedidoId = useMemo(() => {
        const params = new URLSearchParams(location.search);
        return params.get('pedido');
    }, [location.search]);

    const urlDetalleId = useMemo(() => {
        const params = new URLSearchParams(location.search);
        return params.get('detalle');
    }, [location.search]);

    const pedidosFiltradosDropdown = useMemo(() => {
        return pedidosPendientes.filter(prod => {
            if (urlPedidoId) {
                return String(prod.id_pedido) === String(urlPedidoId);
            }
            return true;
        });
    }, [pedidosPendientes, urlPedidoId]);

    useEffect(() => {
        if (urlPedidoId) {
            setFormData(prev => ({ ...prev, tipo_produccion: 'PEDIDO' }));
        }
    }, [urlPedidoId]);

    const urlEditProdId = useMemo(() => {
        const params = new URLSearchParams(location.search);
        return params.get('edit_prod');
    }, [location.search]);

    useEffect(() => {
        if (urlEditProdId && produccion.length > 0) {
            const itemToEdit = produccion.find(p => String(p.id_produccion) === String(urlEditProdId));
            if (itemToEdit) {
                setTimeout(() => { handleEdit(itemToEdit); }, 100);
                const newSearchParams = new URLSearchParams(location.search);
                newSearchParams.delete('edit_prod');
                const newSearch = newSearchParams.toString();
                navigate({ search: newSearch ? `?${newSearch}` : '' }, { replace: true });
            }
        }
    }, [urlEditProdId, produccion, location.search, navigate]);

    useEffect(() => {
        if (!urlPedidoId || !pedidosPendientesLoaded) return;

        const hasPendingItems = pedidosPendientes.some(
            p => String(p.id_pedido) === String(urlPedidoId)
        );

        if (!hasPendingItems) {
            toast.success('🎉 Todos los productos de este pedido ya están en producción.');
            const newSearchParams = new URLSearchParams(location.search);
            newSearchParams.delete('pedido');
            newSearchParams.delete('detalle');
            const newSearch = newSearchParams.toString();
            navigate({ search: newSearch ? `?${newSearch}` : '' }, { replace: true });
            autoSelectedRef.current = null;
            setFormData(prev => ({
                ...prev,
                tipo_produccion: 'STOCK',
                pedido_id: null,
                detalle_pedido_id: null,
                precio_venta_unitario: ''
            }));
        }
    }, [pedidosPendientes, pedidosPendientesLoaded, urlPedidoId, navigate, location.search]);

    // El título del producto y las observaciones conservan la capitalización
    // escrita por el usuario. Solo el código interno se normaliza a mayúsculas.
    const handleChange = (e) => {
        const { name, value } = e.target;
        const valFinal = name === 'codigo_producto' ? value.toUpperCase() : value;

        setFormData(prev => ({
            ...prev,
            [name]: valFinal
        }));
    };

    const applyPedidoSelection = useCallback((value) => {
        if (!value) {
            setFormData(prev => ({
                ...prev,
                pedido_id: '',
                detalle_pedido_id: null,
                precio_venta_unitario: '',
                nombre_producto: '',
                cantidad: '',
                metal: '',
                tipo_producto: ''
            }));
            return;
        }

        const partes = String(value).split('-');
        const detalleId = partes.pop();
        const pedidoId = partes.join('-');
        const producto = pedidosPendientes.find(
            p => String(p.id_pedido) === String(pedidoId)
                && String(p.id_detalle) === String(detalleId)
        );

        if (!producto) return;

        const detalleBase = producto.nombre_producto
            || `${producto.tipo_producto} ${producto.metal || ''}`;
        const detalleEnriquecido =
            `${detalleBase} (Pedido #${producto.id_pedido})`;

        setFormData(prev => ({
            ...prev,
            pedido_id: value,
            detalle_pedido_id: producto.id_detalle,
            precio_venta_unitario: producto.precio_unitario || '',
            metal: producto.metal || '',
            tipo_producto: producto.tipo_producto || '',
            nombre_producto: detalleEnriquecido,
            cantidad: producto.cantidad
        }));
    }, [pedidosPendientes]);

    const handlePedidoSelect = (e) => applyPedidoSelection(e.target.value);

    // Autoselecciona el producto exacto cuando se llega desde un pedido.
    // Se ejecuta una sola vez por combinación pedido-detalle para no pisar
    // la selección manual del usuario en cada recarga de pendientes.
    useEffect(() => {
        if (!urlPedidoId || pedidosPendientes.length === 0) return;

        const key = `${urlPedidoId}-${urlDetalleId || ''}`;
        if (autoSelectedRef.current === key) return;

        const delPedido = pedidosPendientes.filter(
            p => String(p.id_pedido) === String(urlPedidoId)
        );
        if (delPedido.length === 0) return;

        let target = null;
        if (urlDetalleId) {
            target = delPedido.find(
                p => String(p.id_detalle) === String(urlDetalleId)
            );
        }
        const exactMatch = !!target;
        if (!target) target = delPedido[0];

        applyPedidoSelection(`${target.id_pedido}-${target.id_detalle}`);
        autoSelectedRef.current = key;

        if (urlDetalleId && !exactMatch) {
            toast('Ese producto ya está en producción. Se seleccionó otro pendiente del pedido.', { icon: 'ℹ️' });
        }
    }, [urlPedidoId, urlDetalleId, pedidosPendientes, applyPedidoSelection]);

    const handleEdit = (item) => {
        setEditingId(item.id_produccion);
        setFormData({
            tipo_produccion: item.tipo_produccion || (item.pedido_id ? 'PEDIDO' : 'STOCK'),
            pedido_id: item.pedido_id || '',
            detalle_pedido_id: item.detalle_pedido_id || null,
            precio_venta_unitario: item.precio_venta_unitario || '',
            metal: item.metal || 'Plata',
            tipo_producto: item.tipo_producto || 'Anillo',
            nombre_producto: item.nombre_producto || '',
            cantidad: item.cantidad || '',
            costo_materiales: item.costo_materiales || 0,
            mano_de_obra: item.mano_de_obra || 0,
            costo_herramientas: item.costo_herramientas || 0,
            otros_gastos: item.otros_gastos || 0,
            costo_insumos_extra: item.costo_insumos_extra || 0,
            estado_produccion: item.estado_produccion || 'en_proceso',
            observaciones: item.observaciones || '',
            codigo_producto: item.codigo_producto || '',
            fecha_produccion: item.fecha_produccion || getLocalDate(),
            complejidad: (item.complejidad === 'Alta' || item.complejidad === 'Compleja') ? 'Alta' : 'Normal',
            peso_material_gramos: item.peso_material_gramos || '',
            horas_trabajo_real: item.horas_trabajo_real || '',
            sueldo_hora_objetivo: item.sueldo_hora_objetivo || SUELDO_HORA_DEFECTO.toFixed(2),
            es_bisuteria: item.es_bisuteria || false,
            costo_empaque: item.costo_empaque || '',
            costo_envio_asumido: item.costo_envio_asumido || ''
        });
        setShowDatePicker(!!item.fecha_produccion);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleSalirDelPedido = () => {
        autoSelectedRef.current = null;
        navigate('/produccion', { replace: true });
        setFormData({ ...initialFormState, tipo_produccion: 'STOCK' });
        setEditingId(null);
        setShowDatePicker(false);
    };

    const handleOpenAnularModal = (item) => {
        setItemToAnular(item);
        setMotivoAnulacion('');
        setShowAnularModal(true);
    };

    const handleConfirmAnular = async () => {
        if (!motivoAnulacion.trim()) {
            toast.error('El motivo de anulación es obligatorio');
            return;
        }

        let consumoRevertido = false;
        try {
            setLoading(true);
            await materialesDB.revertirConsumoProduccion(itemToAnular.id_produccion);
            consumoRevertido = true;
            await produccionDB.anular(itemToAnular.id_produccion, motivoAnulacion.trim().toUpperCase());
            toast.success('Producción anulada y stock devuelto');
            setShowAnularModal(false);
            setItemToAnular(null);
            refrescar();
        } catch (error) {
            // Si se devolvió el stock pero falló la anulación, restauramos el consumo
            // para no dejar el inventario descuadrado.
            if (consumoRevertido) {
                try {
                    await materialesDB.registrarConsumoProduccion({
                        produccionId: itemToAnular.id_produccion,
                        materialNombre: itemToAnular.metal,
                        pesoGramos: Number(itemToAnular.peso_material_gramos) || 0,
                        mermaPorcentaje: Number(itemToAnular.merma_porcentaje) || 0
                    });
                } catch (restoreError) {
                    console.error('No se pudo restaurar el consumo tras fallar la anulación:', restoreError);
                }
            }
            toast.error('Error al anular: ' + error.message);
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = (item) => {
        if (item.estado_produccion === 'terminado') {
            toast.error('No se puede eliminar un registro terminado. Usa "Anular".');
            return;
        }

        setConfirmModal({
            isOpen: true,
            title: '¿Eliminar Producción en Proceso?',
            message: `¿Estás seguro de eliminar "${item.nombre_producto || item.tipo_producto}"? Esta acción no se puede deshacer.`,
            icon: <FaTrash className="text-red-500" />,
            confirmText: 'Sí, eliminar',
            confirmColor: 'red',
            onConfirm: async () => {
                try {
                    await materialesDB.revertirConsumoProduccion(item.id_produccion);
                    await produccionDB.delete(item.id_produccion);
                    toast.success('Producción eliminada correctamente');
                    refrescar();
                } catch (error) {
                    toast.error('Error al eliminar: ' + error.message);
                } finally {
                    setConfirmModal(prev => ({ ...prev, isOpen: false }));
                }
            }
        });
    };

    const handleMarkAsComplete = (item) => {
        // En BD los costos/horas se guardan como totales del lote; el modal los muestra por pieza.
        const cant = parseInt(item.cantidad, 10) || 1;
        const insumosPorPieza = (parseFloat(item.costo_insumos_extra) || 0) / cant;
        const horasPorPieza = (parseFloat(item.horas_trabajo_real) || 0) / cant;
        const esPedido = item.tipo_produccion === 'PEDIDO';
        const precioPedido = parseFloat(item.precio_venta_unitario) || 0;
        setItemToFinish(item);
        setDestinoWeb('stock_web');
        setCostosFormData({
            costo_insumos_extra: insumosPorPieza > 0 ? String(Number(insumosPorPieza.toFixed(2))) : '',
            peso_material_gramos: item.peso_material_gramos ? String(item.peso_material_gramos) : '',
            horas_trabajo_real: horasPorPieza > 0 ? String(Number(horasPorPieza.toFixed(2))) : '',
            // PEDIDO: precio real de la línea del pedido. STOCK: se simula en el modal.
            precio_venta: esPedido && precioPedido > 0 ? String(precioPedido) : '',
            sueldo_hora_objetivo: SUELDO_HORA_DEFECTO.toFixed(2),
            merma_porcentaje: item.merma_porcentaje ? String(item.merma_porcentaje) : '3'
        });
        setShowCostosModal(true);
    };

    const handleConfirmTerminarWithCostos = async () => {
        if (!itemToFinish) return;

        const {
            costoManoObra,
            costoDesgaste,
            insumosExtra,
            horasTotales,
            precioSugeridoUnitario,
            isValid,
            materialEncontrado,
            stockSuficiente
        } = calculoAvanzadoLive;

        if (!materialEncontrado) {
            toast.error(`El metal "${itemToFinish.metal}" no existe en el catálogo de materiales.`);
            return;
        }
        if (!stockSuficiente) {
            toast.error('Stock insuficiente. Registra inventario inicial o una compra en Materiales.');
            return;
        }
        if (!isValid) {
            toast.error('Ingresa las horas de trabajo real. El costo resultante debe ser mayor a 0 S/.');
            return;
        }

        const precioVentaManual = parseFloat(costosFormData.precio_venta) || 0;
        if (itemToFinish.tipo_produccion === 'STOCK' && !(precioVentaManual > 0)) {
            toast.error('Ingresa el precio de venta antes de finalizar.');
            return;
        }

        let consumo = null;
        try {
            setLoading(true);

            consumo = await materialesDB.registrarConsumoProduccion({
                produccionId: itemToFinish.id_produccion,
                materialNombre: itemToFinish.metal,
                pesoGramos: parseFloat(costosFormData.peso_material_gramos) || 0,
                mermaPorcentaje: parseFloat(costosFormData.merma_porcentaje) || 0
            });

            if (!consumo) {
                throw new Error('Debes ingresar el peso del material usado.');
            }

            await produccionDB.updateCostosReales(itemToFinish.id_produccion, {
                peso_material_gramos: parseFloat(costosFormData.peso_material_gramos) || 0,
                horas_trabajo_real: horasTotales,
                costo_insumos_extra: insumosExtra,
                costo_materiales: consumo.costo_total,
                mano_de_obra: costoManoObra,
                costo_herramientas: costoDesgaste,
                precio_sugerido: precioSugeridoUnitario,
                precio_venta_unitario: itemToFinish.tipo_produccion === 'PEDIDO' && (Number(itemToFinish.precio_venta_unitario) > 0)
                    ? null
                    : precioVentaManual,
                merma_porcentaje: consumo.merma_porcentaje,
                costo_merma: consumo.costo_merma
            });

            await produccionDB.updateEstado(itemToFinish.id_produccion, 'terminado');

            let webDestino = null;
            let avisoWeb = null;

            if (itemToFinish.tipo_produccion === 'STOCK') {
                await produccionDB.marcarPendienteInventario(itemToFinish.id_produccion);

                // La producción de STOCK entra al inventario automáticamente.
                // Si el destino es "Stock + Web", también se crea la ficha web
                // pendiente (fila oculta) y se abre directo el formulario de fotos.
                try {
                    const categoria = itemToFinish.tipo_producto || 'Otros';
                    const material = itemToFinish.metal || '';
                    const cantidad = parseInt(itemToFinish.cantidad, 10) || 1;
                    const tituloPieza = String(itemToFinish.nombre_producto || '').trim()
                        || `${categoria} de ${material}`;

                    // Un modelo = un código. Si ya existe una pieza con el mismo
                    // nombre/categoría/material, sumamos cantidad a ese código.
                    const normalizaNombre = (v) => String(v || '').trim().toUpperCase();
                    const existentes = await productosExternosDB.buscarPorCategoriaMaterial(categoria, material, 50);
                    const mismoModelo = existentes.find(
                        (p) => normalizaNombre(p.nombre) === normalizaNombre(tituloPieza)
                    );
                    const codigo = mismoModelo?.codigo_usuario
                        || (await productosExternosDB.getNextCodigo(categoria, material)).codigo;

                    const creado = await productosExternosDB.enviarAStock({
                        codigo,
                        cantidad,
                        precio: precioVentaManual,
                        costo: calculoAvanzadoLive.costoUnitarioCalculado || 0,
                        nombre: tituloPieza,
                        categoria,
                        material,
                        lote: itemToFinish.codigo_correlativo || `PR-${String(itemToFinish.id_produccion).padStart(4, '0')}`,
                        produccionId: itemToFinish.id_produccion,
                        notas: 'Ingreso automático al terminar producción',
                    });

                    if (creado) {
                        await produccionDB.markAsTransferred(itemToFinish.id_produccion, creado.id);
                        await produccionDB.marcarIngresadoInventario(itemToFinish.id_produccion);

                        if (destinoWeb === 'stock_web') {
                            try {
                                const web = await enviarProductoAWeb(creado, { estado: 'borrador' });
                                webDestino = { id: web.id, codigo };
                                toast.success(
                                    `✅ Terminado e ingresado al stock (${codigo}). Abriendo la ficha web para fotos y publicación...`,
                                    { duration: 4500 }
                                );
                            } catch (webError) {
                                console.error('No se pudo crear la ficha web:', webError);
                                avisoWeb = `Producción terminada e ingresada al stock (${codigo}), pero no se pudo crear la ficha web: ${webError.message || 'error'}. Puedes enviarla desde Inventario.`;
                            }
                        } else {
                            toast.success(
                                `✅ Terminado e ingresado al stock (${codigo} · +${cantidad} · S/ ${precioVentaManual.toFixed(2)}). Solo stock, sin envío a web.`,
                                { duration: 5500 }
                            );
                        }
                    }
                } catch (stockError) {
                    console.error('No se pudo ingresar automáticamente al stock:', stockError);
                    toast(
                        '⚠️ Producción terminada, pero no se pudo ingresar al stock: ' + (stockError.message || 'error'),
                        { duration: 6000 }
                    );
                }
            } else {
                toast.success('✅ Producción de pedido terminada. Material descontado del stock.');
            }

            refrescar();
            setShowCostosModal(false);
            setItemToFinish(null);

            if (avisoWeb) {
                toast(avisoWeb, { icon: '⚠️', duration: 7000 });
            }
            if (webDestino) {
                navigate(`/admin/productos?flujo=1&web=${encodeURIComponent(webDestino.id)}&codigo=${encodeURIComponent(webDestino.codigo)}`);
            }
        } catch (error) {
            if (consumo) {
                try {
                    await materialesDB.revertirConsumoProduccion(itemToFinish.id_produccion);
                } catch (revertError) {
                    console.error('No se pudo revertir el consumo:', revertError);
                }
            }
            toast.error('Error al terminar producción: ' + error.message);
        } finally {
            setLoading(false);
        }
    };

    const handleView = (item) => {
        setSelectedItem(item);
        setShowDetailModal(true);
    };

    const resetForm = () => {
        setFormData({ ...initialFormState, tipo_produccion: urlPedidoId ? 'PEDIDO' : 'STOCK' });
        setEditingId(null);
        setShowDatePicker(false);
    };

    // 🛠️ SUBMIT CORREGIDO
    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);

        try {
            if (editingId) {
                const itemOriginal = produccion.find(p => String(p.id_produccion) === String(editingId));
                const estabaTerminado = itemOriginal?.estado_produccion === 'terminado';

                const payload = {
                    metal: formData.metal,
                    tipo_producto: formData.tipo_producto,
                    nombre_producto: (formData.nombre_producto || '').trim(),
                    cantidad: parseInt(formData.cantidad),
                    costo_materiales: parseFloat(formData.costo_materiales) || 0,
                    mano_de_obra: parseFloat(formData.mano_de_obra) || 0,
                    costo_herramientas: parseFloat(formData.costo_herramientas) || 0,
                    otros_gastos: parseFloat(formData.otros_gastos) || 0,
                    costo_insumos_extra: parseFloat(formData.costo_insumos_extra) || 0,
                    estado_produccion: formData.estado_produccion,
                    observaciones: (formData.observaciones || '').trim(),
                    codigo_producto: formData.codigo_producto,
                    fecha_produccion: formData.fecha_produccion,
                    complejidad: formData.complejidad,
                    precio_sugerido: parseFloat(formData.precio_sugerido) || 0,
                    peso_material_gramos: parseFloat(formData.peso_material_gramos) || 0,
                    horas_trabajo_real: parseFloat(formData.horas_trabajo_real) || 0,
                    sueldo_hora_objetivo: parseFloat(formData.sueldo_hora_objetivo) || SUELDO_HORA_DEFECTO
                };

                if (estabaTerminado) {
                    await materialesDB.revertirConsumoProduccion(editingId);
                }

                try {
                    await produccionDB.update(editingId, payload);

                    if (estabaTerminado && formData.estado_produccion === 'terminado') {
                        const peso = parseFloat(formData.peso_material_gramos) || 0;
                        if (peso > 0) {
                            const consumo = await materialesDB.registrarConsumoProduccion({
                                produccionId: editingId,
                                materialNombre: formData.metal,
                                pesoGramos: peso,
                                mermaPorcentaje: Number(itemOriginal?.merma_porcentaje) || 3
                            });
                            if (consumo) {
                                await produccionDB.updateMermaCostos(editingId, {
                                    costo_materiales: consumo.costo_total,
                                    costo_merma: consumo.costo_merma,
                                    merma_porcentaje: consumo.merma_porcentaje
                                });
                            }
                        }
                    }

                    toast.success('Producción actualizada correctamente');
                } catch (errorEdicion) {
                    if (estabaTerminado) {
                        try {
                            await materialesDB.registrarConsumoProduccion({
                                produccionId: editingId,
                                materialNombre: itemOriginal.metal,
                                pesoGramos: itemOriginal.peso_material_gramos,
                                mermaPorcentaje: Number(itemOriginal.merma_porcentaje) || 0
                            });
                        } catch (revertError) {
                            console.error('No se pudo restaurar el consumo anterior:', revertError);
                        }
                    }
                    throw errorEdicion;
                }
            } else {
                const rawPedidoId = String(formData.pedido_id || '').split('-')[0];
                const parsedPedidoId = parseInt(rawPedidoId, 10);
                const pedidoIdToSave = Number.isNaN(parsedPedidoId) ? null : parsedPedidoId;

                const payload = {
                    pedido_id: pedidoIdToSave,
                    detalle_pedido_id: formData.tipo_produccion === 'PEDIDO' ? (formData.detalle_pedido_id || null) : null,
                    precio_venta_unitario: formData.tipo_produccion === 'PEDIDO' ? (parseFloat(formData.precio_venta_unitario) || 0) : 0,
                    tipo_produccion: formData.tipo_produccion,
                    metal: formData.metal,
                    tipo_producto: formData.tipo_producto,
                    nombre_producto: (formData.nombre_producto || '').trim(),
                    cantidad: parseInt(formData.cantidad),
                    costo_materiales: 0,
                    mano_de_obra: 0,
                    costo_herramientas: 0,
                    otros_gastos: 0,
                    costo_insumos_extra: 0,
                    // Toda producción nueva nace "en proceso". Solo se termina
                    // desde el modal de costos, que dispara el ingreso a stock.
                    estado_produccion: 'en_proceso',
                    observaciones: (formData.observaciones || '').trim(),
                    codigo_producto: formData.codigo_producto,
                    fecha_produccion: formData.fecha_produccion,
                    complejidad: formData.complejidad,
                    precio_sugerido: 0,
                    peso_material_gramos: 0,
                    horas_trabajo_real: 0,
                    sueldo_hora_objetivo: SUELDO_HORA_DEFECTO
                };

                await produccionDB.create(payload);
                toast.success('Producción guardada correctamente');
            }

            resetForm();
            refrescar();

        } catch (error) {
            toast.error('Error al guardar: ' + error.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        setCurrentPage(1);
    }, [filterType, searchTerm]);

    const activeProduccion = produccion.filter(isActiveProduccion);

    const tabCounts = useMemo(() => {
        const active = produccion.filter(isActiveProduccion);
        return {
            pedidos: active.filter(p => p.tipo_produccion === 'PEDIDO').length,
            stock: active.filter(p => p.tipo_produccion === 'STOCK').length,
            todos: active.length
        };
    }, [produccion]);

    const filteredProduccion = activeProduccion.filter(p => {
        let matchesType = true;
        if (filterType === 'stock') matchesType = p.tipo_produccion === 'STOCK';
        if (filterType === 'pedidos') matchesType = p.tipo_produccion === 'PEDIDO';

        let matchesSearch = true;
        if (searchTerm) {
            const term = searchTerm.toLowerCase();
            matchesSearch =
                p.nombre_producto?.toLowerCase().includes(term) ||
                p.metal?.toLowerCase().includes(term) ||
                p.tipo_producto?.toLowerCase().includes(term) ||
                p.nombre_cliente?.toLowerCase().includes(term);
        }
        return matchesType && matchesSearch;
    }).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    const itemsPerPage = 10;
    const totalPages = Math.ceil(filteredProduccion.length / itemsPerPage);
    const paginatedProduccion = filteredProduccion.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

    // Si se elimina el último registro de la última página, vuelve a una página válida.
    useEffect(() => {
        if (totalPages > 0 && currentPage > totalPages) {
            setCurrentPage(totalPages);
        }
    }, [currentPage, totalPages]);

    const calculoAvanzadoLive = useMemo(
        () => calcularCostos(itemToFinish, costosFormData, metalesDisponibles),
        [itemToFinish, costosFormData, metalesDisponibles]
    );

    return (
        <div className="container mx-auto p-4 md:p-6 bg-gray-50 min-h-screen">
            <div className="mb-6">
                <Link to="/inventario-home" className="flex items-center text-gray-600 hover:text-blue-600 transition-colors w-fit">
                    <FaArrowLeft className="mr-2" />
                    <span className="font-medium">Enigma Sistema ERP</span>
                </Link>
            </div>

            {/* Formulario */}
            <ProduccionForm
                editingId={editingId}
                urlPedidoId={urlPedidoId}
                formData={formData}
                pedidosFiltradosDropdown={pedidosFiltradosDropdown}
                tiposProducto={tiposProducto}
                metalesDisponibles={metalesDisponibles}
                showDatePicker={showDatePicker}
                loading={loading}
                handleSubmit={handleSubmit}
                handleChange={handleChange}
                handlePedidoSelect={handlePedidoSelect}
                handleSalirDelPedido={handleSalirDelPedido}
                resetForm={resetForm}
                onToggleDatePicker={() => setShowDatePicker(!showDatePicker)}
            />

            {/* Tabla de Registros */}
            <ProduccionTable
                filterType={filterType}
                setFilterType={setFilterType}
                tabCounts={tabCounts}
                searchTerm={searchTerm}
                setSearchTerm={setSearchTerm}
                produccion={paginatedProduccion}
                currentPage={currentPage}
                totalPages={totalPages}
                totalItems={filteredProduccion.length}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
                onMarkAsComplete={handleMarkAsComplete}
                onEdit={handleEdit}
                onDelete={handleDelete}
                onView={handleView}
                onAnular={handleOpenAnularModal}
            />

            {/* Modal Anular */}
            <AnularModal
                isOpen={showAnularModal}
                item={itemToAnular}
                motivoAnulacion={motivoAnulacion}
                setMotivoAnulacion={setMotivoAnulacion}
                onClose={() => setShowAnularModal(false)}
                onConfirm={handleConfirmAnular}
                loading={loading}
            />

            {/* Modal Registrar Costos al Finalizar */}
            <CostosModal
                isOpen={showCostosModal}
                itemToFinish={itemToFinish}
                costosFormData={costosFormData}
                setCostosFormData={setCostosFormData}
                calculoAvanzadoLive={calculoAvanzadoLive}
                destino={destinoWeb}
                onCambiarDestino={setDestinoWeb}
                loading={loading}
                onClose={() => { setShowCostosModal(false); setItemToFinish(null); }}
                onConfirm={handleConfirmTerminarWithCostos}
            />

            {/* Modal Detalle Histórico */}
            <DetalleModal
                isOpen={showDetailModal}
                item={selectedItem}
                onClose={() => setShowDetailModal(false)}
            />

            <ConfirmModal
                isOpen={confirmModal.isOpen}
                onClose={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                onConfirm={confirmModal.onConfirm}
                title={confirmModal.title}
                message={confirmModal.message}
                confirmText={confirmModal.confirmText}
                confirmColor={confirmModal.confirmColor}
                icon={confirmModal.icon}
            />

            <Toaster position="top-right" />
        </div>
    );
};

export default Produccion;