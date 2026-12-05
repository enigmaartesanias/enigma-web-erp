import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { produccionDB } from '../../../utils/produccionNeonClient';
import { materialesDB } from '../../../utils/materialesNeonClient';
import { getLocalDate } from '../../../utils/dateUtils';
import { productosExternosDB } from '../../../utils/productosExternosNeonClient';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FaArrowLeft, FaTrash } from 'react-icons/fa';
import toast, { Toaster } from 'react-hot-toast';
import ConfirmModal from '../../../components/ui/ConfirmModal';
import { calcularCostos } from './produccion/calcularCostos.js';
import { SUELDO_HORA_DEFECTO } from './produccion/constantes.js';
import AnularModal from './produccion/components/AnularModal';
import StockModal from './produccion/components/StockModal';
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
    const [showStockModal, setShowStockModal] = useState(false);
    const [stockFormData, setStockFormData] = useState({
        codigo: '',
        lote: '',
        cantidad: '',
        precio: '',
        precioReferencial: '',
        tipo_producto: '',
        metal: ''
    });
    const [sendingToStockItem] = useState(null);
    const [currentPage, setCurrentPage] = useState(1);

    // Modal Registrar Costos al Finalizar
    const [showCostosModal, setShowCostosModal] = useState(false);
    const [itemToFinish, setItemToFinish] = useState(null);
    const [costosFormData, setCostosFormData] = useState({
        costo_insumos_extra: '',
        peso_material_gramos: '',
        horas_trabajo_real: '',
        sueldo_hora_objetivo: SUELDO_HORA_DEFECTO.toFixed(2),
        merma_porcentaje: '3'
    });

    useEffect(() => {
        if (showStockModal || showCostosModal || showDetailModal || showAnularModal) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [showStockModal, showCostosModal, showDetailModal, showAnularModal]);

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
        imagen_url: '',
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
                detalle_pedido_id: null
            }));
        }
    }, [pedidosPendientes, pedidosPendientesLoaded, urlPedidoId, navigate, location.search]);

    // 🔠 AUTOMATIZACIÓN: FORZAR MAYÚSCULAS EN ENTRADA
    const handleChange = (e) => {
        const { name, value } = e.target;
        const camposMayusculas = ['nombre_producto', 'observaciones', 'codigo_producto'];
        const valFinal = camposMayusculas.includes(name) ? value.toUpperCase() : value;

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
                nombre_producto: '',
                cantidad: '',
                metal: '',
                tipo_producto: ''
            }));
            return;
        }

        const [pedidoId, detalleId] = String(value).split('-');
        const producto = pedidosPendientes.find(
            p => String(p.id_pedido) === String(pedidoId)
                && String(p.id_detalle) === String(detalleId)
        );

        if (!producto) return;

        const detalleBase = producto.nombre_producto
            || `${producto.tipo_producto} ${producto.metal || ''}`;
        const detalleEnriquecido =
            `${detalleBase} (Pedido #${producto.id_pedido})`.toUpperCase();

        setFormData(prev => ({
            ...prev,
            pedido_id: value,
            detalle_pedido_id: producto.id_detalle,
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
            tipo_produccion: item.tipo_produccion || 'STOCK',
            pedido_id: item.pedido_id || '',
            detalle_pedido_id: item.detalle_pedido_id || null,
            metal: item.metal || 'Plata',
            tipo_producto: item.tipo_producto || 'Anillo',
            nombre_producto: (item.nombre_producto || '').toUpperCase(),
            cantidad: item.cantidad || '',
            costo_materiales: item.costo_materiales || 0,
            mano_de_obra: item.mano_de_obra || 0,
            costo_herramientas: item.costo_herramientas || 0,
            otros_gastos: item.otros_gastos || 0,
            costo_insumos_extra: item.costo_insumos_extra || 0,
            estado_produccion: item.estado_produccion || 'en_proceso',
            observaciones: (item.observaciones || '').toUpperCase(),
            imagen_url: item.imagen_url || '',
            codigo_producto: item.codigo_producto || '',
            fecha_produccion: item.fecha_produccion || getLocalDate(),
            complejidad: item.complejidad || 'Media',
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
        setItemToFinish(item);
        setCostosFormData({
            costo_insumos_extra: item.costo_insumos_extra ? String(item.costo_insumos_extra) : '',
            peso_material_gramos: item.peso_material_gramos ? String(item.peso_material_gramos) : '',
            horas_trabajo_real: item.horas_trabajo_real ? String(item.horas_trabajo_real) : '',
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
                horas_trabajo_real: parseFloat(costosFormData.horas_trabajo_real) || 0,
                costo_insumos_extra: insumosExtra,
                costo_materiales: consumo.costo_total,
                mano_de_obra: costoManoObra,
                costo_herramientas: costoDesgaste,
                precio_sugerido: precioSugeridoUnitario,
                merma_porcentaje: consumo.merma_porcentaje,
                costo_merma: consumo.costo_merma
            });

            await produccionDB.updateEstado(itemToFinish.id_produccion, 'terminado');

            if (itemToFinish.tipo_produccion === 'STOCK') {
                await produccionDB.marcarPendienteInventario(itemToFinish.id_produccion);
                toast.success('✅ Producción terminada. Material descontado del stock.');
            } else {
                toast.success('✅ Producción de pedido terminada. Material descontado del stock.');
            }

            refrescar();
            setShowCostosModal(false);
            setItemToFinish(null);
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
                    nombre_producto: formData.nombre_producto.toUpperCase(),
                    cantidad: parseInt(formData.cantidad),
                    costo_materiales: parseFloat(formData.costo_materiales) || 0,
                    mano_de_obra: parseFloat(formData.mano_de_obra) || 0,
                    costo_herramientas: parseFloat(formData.costo_herramientas) || 0,
                    otros_gastos: parseFloat(formData.otros_gastos) || 0,
                    costo_insumos_extra: parseFloat(formData.costo_insumos_extra) || 0,
                    estado_produccion: formData.estado_produccion,
                    observaciones: (formData.observaciones || '').toUpperCase(),
                    imagen_url: formData.imagen_url,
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
                    tipo_produccion: formData.tipo_produccion,
                    metal: formData.metal,
                    tipo_producto: formData.tipo_producto,
                    nombre_producto: formData.nombre_producto.toUpperCase(),
                    cantidad: parseInt(formData.cantidad),
                    costo_materiales: 0,
                    mano_de_obra: 0,
                    costo_herramientas: 0,
                    otros_gastos: 0,
                    costo_insumos_extra: 0,
                    estado_produccion: formData.estado_produccion,
                    observaciones: (formData.observaciones || '').toUpperCase(),
                    imagen_url: formData.imagen_url,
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

    const handleAutoLoteStock = async () => {
        if (!stockFormData.tipo_producto || !stockFormData.metal) {
            toast.error("Falta Tipo de Producto o Metal");
            return;
        }
        try {
            const data = await productosExternosDB.getNextLote(stockFormData.tipo_producto, stockFormData.metal);
            setStockFormData(prev => ({ ...prev, codigo: data.codigoUnico, lote: data.nextLote }));
        } catch {
            toast.error("Error generando Auto Lote");
        }
    };

    const handleConfirmSendToStock = async (e) => {
        e.preventDefault();
        if (!stockFormData.codigo || !stockFormData.cantidad) {
            toast.error('Código y Cantidad obligatorios');
            return;
        }

        setLoading(true);
        try {
            const result = await productosExternosDB.enviarAStock({
                codigo: stockFormData.codigo,
                cantidad: parseInt(stockFormData.cantidad),
                precio: stockFormData.precio ? parseFloat(stockFormData.precio) : null,
                precioReferencial: stockFormData.precioReferencial ? parseFloat(stockFormData.precioReferencial) : null,
                produccionId: sendingToStockItem.id_produccion,
                codigo_produccion: sendingToStockItem.codigo_correlativo || `PR-${String(sendingToStockItem.id_produccion).padStart(4, '0')}`,
                tipo_producto: stockFormData.tipo_producto,
                costo: parseFloat(sendingToStockItem.costo_total_unitario) || 0,
                nombre: (sendingToStockItem.nombre_producto || `${stockFormData.tipo_producto} - ${stockFormData.codigo}`).toUpperCase(),
                material: sendingToStockItem.metal || '',
                lote: stockFormData.lote || null,
                imagen_url: sendingToStockItem.imagen_url || null
            });

            if (result) {
                await produccionDB.markAsTransferred(sendingToStockItem.id_produccion, result.id);
            }

            toast.success('Producto enviado a stock correctamente');
            setShowStockModal(false);
            refrescar();
        } catch (error) {
            toast.error('Error al ingresar stock: ' + error.message);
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

            {/* Resumen compacto de materiales */}
            {metalesDisponibles.length > 0 && (
                <div className="max-w-4xl mx-auto mb-4 bg-white border border-gray-200 rounded-xl p-3">
                    <div className="flex items-center justify-between gap-2 mb-2">
                        <h3 className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Materiales en stock</h3>
                        <Link to="/materiales" className="text-[10px] font-bold text-blue-600 hover:text-blue-700 uppercase">
                            Gestionar
                        </Link>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {metalesDisponibles.map((m) => {
                            const tieneStock = Number(m.stock_actual) > 0;
                            return (
                                <span
                                    key={m.id}
                                    className={`px-2 py-1 rounded-lg border text-[10px] font-semibold uppercase ${
                                        tieneStock
                                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                            : 'bg-gray-50 border-gray-200 text-gray-500'
                                    }`}
                                >
                                    {m.nombre}: {Number(m.stock_actual || 0).toFixed(2)} {m.unidad}
                                </span>
                            );
                        })}
                    </div>
                </div>
            )}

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

            {/* Modal Enviar a Stock */}
            <StockModal
                isOpen={showStockModal}
                stockFormData={stockFormData}
                setStockFormData={setStockFormData}
                loading={loading}
                onClose={() => setShowStockModal(false)}
                onSubmit={handleConfirmSendToStock}
                onAutoLote={handleAutoLoteStock}
            />

            {/* Modal Registrar Costos al Finalizar */}
            <CostosModal
                isOpen={showCostosModal}
                itemToFinish={itemToFinish}
                costosFormData={costosFormData}
                setCostosFormData={setCostosFormData}
                calculoAvanzadoLive={calculoAvanzadoLive}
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