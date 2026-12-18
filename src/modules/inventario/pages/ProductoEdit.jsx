import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { productosExternosDB } from '../../../utils/productosExternosNeonClient';
import { produccionDB } from '../../../utils/produccionNeonClient';
import { tiposProductoDB } from '../../../utils/tiposProductoDB';
import { CANAL_DEFAULT, esCanalWeb, canalDesdeWeb } from '../../../utils/canalesVenta';
import { sincronizarProductoPorId } from '../../../utils/webSyncClient';
import QRCode from 'react-qr-code';
import { FaSave, FaTimes, FaQrcode } from 'react-icons/fa';

const ProductoEdit = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);
    const [fetching, setFetching] = useState(true);
    const [categorias, setCategorias] = useState([]);

    const [formData, setFormData] = useState({
        nombre: '',
        costo: '',
        precio: '',
        codigo_usuario: '',
        stock_actual: '',
        unidad: 'UND',
        categoria: '',
        material: '',
        descripcion: '',
        precio_adicional: '',
        lote: '',
        origen: 'COMPRA',
        canal_venta: CANAL_DEFAULT,
        produccion_id: null
    });

    useEffect(() => {
        loadData();
    }, [id]);

    const loadData = async () => {
        try {
            setFetching(true);
            const [productData, categoriasData] = await Promise.all([
                productosExternosDB.getById(id),
                tiposProductoDB.getAll()
            ]);

            setCategorias(categoriasData);

            if (productData) {
                let currentMaterial = productData.material || '';

                // Si es de producción y no tiene material, intentar recuperarlo del registro original
                if (productData.origen === 'PRODUCCION' && !currentMaterial && productData.produccion_id) {
                    try {
                        const originalProd = await produccionDB.getById(productData.produccion_id);
                        if (originalProd && originalProd.metal) {
                            currentMaterial = originalProd.metal;
                        }
                    } catch (err) {
                        console.error('Error recuperando metal de producción:', err);
                    }
                }

                setFormData({
                    nombre: productData.nombre || '',
                    costo: productData.costo || '',
                    precio: productData.precio || '',
                    codigo_usuario: productData.codigo_usuario || '',
                    stock_actual: productData.stock_actual || 0,
                    unidad: productData.unidad || 'UND',
                    categoria: productData.categoria || '',
                    material: currentMaterial,
                    descripcion: productData.descripcion || '',
                    precio_adicional: productData.precio_adicional || '',
                    lote: productData.lote || '',
                    origen: productData.origen || 'COMPRA',
                    canal_venta: productData.canal_venta || CANAL_DEFAULT,
                    produccion_id: productData.produccion_id || null
                });
            } else {
                alert('Producto no encontrado');
                navigate('/inventario');
            }
        } catch (error) {
            console.error('Error cargando datos:', error);
            alert('Error al cargar el producto');
        } finally {
            setFetching(false);
        }
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        let updateData = { [name]: value };

        if (name === 'codigo_usuario') {
            updateData[name] = value.toUpperCase();
            if (value.includes('-L')) {
                const parts = value.split('-L');
                if (parts.length > 1) {
                    updateData.lote = 'L' + parts[parts.length - 1].split('-')[0].toUpperCase();
                }
            }
        }
        
        if (name === 'lote') {
            updateData[name] = value.toUpperCase();
        }

        setFormData(prev => ({ ...prev, ...updateData }));
    };

    const generarCodigoUnico = async () => {
        if (!formData.categoria || !formData.material) {
            alert('Por favor selecciona Categoría y Material primero para calcular el código.');
            return;
        }

        try {
            const data = await productosExternosDB.getNextCodigo(formData.categoria, formData.material);
            setFormData(prev => ({
                ...prev,
                codigo_usuario: data.codigo,
            }));
        } catch (error) {
            console.error('Error obteniendo código:', error);
            alert('Error al generar el código.');
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        const costo = parseFloat(formData.costo);
        const precio = parseFloat(formData.precio);
        if (!formData.nombre || !formData.codigo_usuario) {
            alert('Por favor complete nombre y código.');
            return;
        }
        if (!Number.isFinite(costo) || costo < 0 || !Number.isFinite(precio) || precio < 0) {
            alert('Costo y precio deben ser números iguales o mayores a 0.');
            return;
        }

        try {
            setLoading(true);

            const productData = {
                ...formData,
                costo: parseFloat(formData.costo),
                precio: parseFloat(formData.precio),
                precio_adicional: formData.precio_adicional ? parseFloat(formData.precio_adicional) : null,
                imagen_url: null, // REGLA DE ORO: siempre null en inventario
                material: formData.material,
                lote: formData.lote || null
            };

            await productosExternosDB.update(id, productData);
            // Refleja la cantidad en la web si la pieza está publicada.
            sincronizarProductoPorId(id).catch(() => {});

            alert('Producto actualizado correctamente');
            navigate('/inventario');

        } catch (error) {
            console.error('Error al actualizar:', error);
            alert('Error al actualizar el producto: ' + error.message);
        } finally {
            setLoading(false);
        }
    };

    const handleDownloadQR = () => {
        const svgElement = document.getElementById('qr-svg-component');
        if (!svgElement) return;

        const canvas = document.createElement('canvas');
        // Usamos un lienzo cuadrado de 500x500px para forzar márgenes blancos
        const canvasSize = 500; 
        canvas.width = canvasSize;
        canvas.height = canvasSize;
        const ctx = canvas.getContext('2d');

        // Fondo blanco sólido (el margen)
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvasSize, canvasSize);

        // Convertir el SVG generado
        const xml = new XMLSerializer().serializeToString(svgElement);
        const svg64 = btoa(unescape(encodeURIComponent(xml)));
        const image64 = 'data:image/svg+xml;base64,' + svg64;

        const img = new Image();
        img.onload = () => {
            // El QR ocupa ahora el 40% del ancho (200px) para dar 2.5cm en papel de 5.7cm
            const qrSize = 200;
            const x = (canvasSize - qrSize) / 2;
            const y = (canvasSize - qrSize) / 2 - 30; // Un poco más arriba del centro

            ctx.drawImage(img, x, y, qrSize, qrSize);

            // Añadir texto SKU en el margen inferior
            ctx.fillStyle = '#000000';
            ctx.font = 'bold 28px monospace'; // Ajustado para el nuevo tamaño
            ctx.textAlign = 'center';
            // Dibujar el código SKU estrechamente debajo del QR
            ctx.fillText(formData.codigo_usuario, canvasSize / 2, y + qrSize + 40);

            // Ejecutar la descarga
            const pngUrl = canvas.toDataURL('image/png');
            const downloadLink = document.createElement('a');
            downloadLink.href = pngUrl;
            downloadLink.download = `QR_${formData.codigo_usuario}.png`;
            document.body.appendChild(downloadLink);
            downloadLink.click();
            document.body.removeChild(downloadLink);
        };
        img.src = image64;
    };


    if (fetching) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50">
                <div className="text-xl font-semibold text-gray-500 italic">Cargando información...</div>
            </div>
        );
    }

    const isFromProduction = formData.origen === 'PRODUCCION';

    return (
        <div className="min-h-screen bg-gray-50 pb-10">
            <div className="bg-white shadow-sm sticky top-0 z-20 px-4 py-3 flex justify-between items-center mb-4">
                <button
                    onClick={() => navigate('/inventario')}
                    className="p-2 text-gray-400 hover:bg-gray-100 rounded-full transition-colors"
                >
                    <FaTimes size={20} />
                </button>
                <h1 className="text-lg font-bold text-gray-800">
                    {isFromProduction ? 'Ficha de Producción' : 'Editar Producto'}
                </h1>
                <div className="w-10"></div>
            </div>

            <div className="max-w-xl mx-auto px-4 space-y-4">

                {/* QR centrado */}
                <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-col items-center justify-center">
                    <div className="w-32 h-32 bg-white p-2 border border-blue-50 rounded-lg flex items-center justify-center flex-col shadow-sm">
                        {formData.codigo_usuario ? (
                            <div id="qr-svg-wrapper">
                                <QRCode id="qr-svg-component" value={formData.codigo_usuario} size={100} />
                            </div>
                        ) : (
                            <FaQrcode className="text-gray-200 text-5xl" />
                        )}
                    </div>
                    <span className="text-[10px] text-gray-500 mt-2 font-mono font-bold uppercase tracking-widest">{formData.codigo_usuario}</span>
                    {formData.codigo_usuario && (
                        <div className="flex gap-2 mt-3">
                            <button
                                onClick={(e) => { e.preventDefault(); handleDownloadQR(); }}
                                className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 border border-gray-200 text-gray-700 text-[10px] font-bold rounded flex items-center transition"
                            >
                                Descargar QR
                            </button>
                        </div>
                    )}
                </div>

                <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="col-span-2">
                            <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Nombre del Producto</label>
                            <input
                                type="text"
                                name="nombre"
                                value={formData.nombre}
                                onChange={handleChange}
                                disabled={isFromProduction}
                                className={`w-full px-3 py-2 border rounded-lg text-sm transition-all outline-none ${isFromProduction ? 'bg-gray-50 text-gray-600 border-gray-100 font-medium' : 'border-gray-300 focus:ring-1 focus:ring-blue-500'}`}
                            />
                        </div>
                        
                        <div>
                            <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Tipo de Producto</label>
                            {isFromProduction ? (
                                <div className="w-full px-3 py-2 border border-gray-100 rounded-lg text-sm bg-gray-50 text-gray-600 font-medium uppercase">
                                    {formData.categoria}
                                </div>
                            ) : (
                                <select
                                    name="categoria"
                                    value={formData.categoria}
                                    onChange={handleChange}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-1 focus:ring-blue-500 outline-none"
                                >
                                    <option value="">-- Seleccionar --</option>
                                    {categorias.map(cat => <option key={cat.id} value={cat.nombre}>{cat.nombre}</option>)}
                                </select>
                            )}
                        </div>

                        <div>
                            <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Material / Metal</label>
                            <input
                                type="text"
                                name="material"
                                value={formData.material}
                                onChange={handleChange}
                                disabled={isFromProduction}
                                placeholder=""
                                className={`w-full px-3 py-2 border rounded-lg text-sm transition-all outline-none ${isFromProduction ? 'bg-gray-50 text-gray-600 border-gray-100 font-medium' : 'border-gray-300 focus:ring-1 focus:ring-blue-500'}`}
                            />
                        </div>

                        <div>
                            <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Código SKU</label>
                            <div className="flex gap-2">
                                <input
                                    type="text"
                                    name="codigo_usuario"
                                    value={formData.codigo_usuario}
                                    readOnly
                                    className={`flex-1 px-3 py-2 border rounded-lg text-sm font-mono transition-all outline-none border-gray-300 bg-gray-50 uppercase`}
                                    placeholder="Ej: ARE-ALP-001"
                                />
                                <button
                                    type="button"
                                    onClick={generarCodigoUnico}
                                    disabled={Boolean(formData.codigo_usuario)}
                                    className="px-3 py-2 bg-gray-900 hover:bg-gray-800 text-white rounded-lg text-xs font-bold transition-colors whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                                    title={formData.codigo_usuario ? 'El código ya está asignado' : 'Generar código'}
                                >
                                    Generar
                                </button>
                            </div>
                        </div>

                        <div className="col-span-2 pt-2 border-t border-gray-100/50 mt-2">
                            <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Lote (ej: L001)</label>
                            <input
                                type="text"
                                name="lote"
                                value={formData.lote}
                                onChange={handleChange}
                                placeholder="Ej: L001"
                                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm font-mono focus:ring-2 focus:ring-blue-500 transition-colors outline-none uppercase"
                            />
                        </div>
                    </div>
                </div>

                <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100">
                    <div className="grid grid-cols-3 gap-4">
                        <div>
                            <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Stock Actual</label>
                            <div className="w-full px-3 py-2 border border-gray-100 rounded-lg text-sm font-bold text-center bg-gray-50 text-gray-600">
                                {formData.stock_actual}
                            </div>
                            <p className="text-[9px] text-gray-400 mt-1 leading-tight">Se cambia con “Ajustar” en Inventario.</p>
                        </div>
                        <div>
                            <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Costo Total (S/)</label>
                            <input
                                type="number"
                                name="costo"
                                value={formData.costo}
                                onChange={handleChange}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-center text-sm transition-all outline-none focus:ring-1 focus:ring-blue-500"
                            />
                            {isFromProduction && (
                                <p className="text-[9px] text-gray-400 mt-1 leading-tight">Puedes corregirlo si el costo de producción quedó mal.</p>
                            )}
                        </div>
                        <div>
                            <label className="block text-[10px] font-bold text-blue-600 uppercase mb-1">Precio Venta</label>
                            <input
                                type="number"
                                name="precio"
                                value={formData.precio}
                                onChange={handleChange}
                                className="w-full px-3 py-2 border border-blue-200 bg-blue-50/30 rounded-lg text-center text-sm font-bold text-blue-700 focus:ring-1 focus:ring-blue-500 outline-none"
                            />
                        </div>
                    </div>
                    
                    <div className="mt-4 pt-4 border-t border-gray-50">
                        <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Precio Miembro / Liq. (S/)</label>
                        <input
                            type="number"
                            name="precio_adicional"
                            value={formData.precio_adicional}
                            onChange={handleChange}
                            placeholder="0.00"
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500 outline-none"
                        />
                    </div>

                    <div className="mt-4 pt-4 border-t border-gray-50">
                        <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Publicación</label>
                        <label className="flex items-center gap-2 px-3 py-2 border border-gray-300 rounded-lg cursor-pointer text-sm text-gray-700">
                            <input
                                type="checkbox"
                                checked={esCanalWeb(formData.canal_venta)}
                                onChange={(e) => setFormData((prev) => ({
                                    ...prev,
                                    canal_venta: canalDesdeWeb(e.target.checked),
                                }))}
                                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-0"
                            />
                            Mostrar en la web
                        </label>
                        <p className="text-[9px] text-gray-400 mt-1">La pieza siempre queda en el inventario. Marca solo si también va a la web.</p>
                    </div>
                </div>

                <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100">
                    <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Información Adicional</label>
                    <textarea
                        name="descripcion"
                        value={formData.descripcion}
                        onChange={handleChange}
                        disabled={isFromProduction}
                        rows="2"
                        className={`w-full px-3 py-2 border rounded-lg text-xs transition-all outline-none resize-none ${isFromProduction ? 'bg-gray-50 text-gray-500 border-gray-100 italic' : 'border-gray-300 focus:ring-1 focus:ring-blue-500'}`}
                        placeholder="Sin notas añadidas..."
                    />
                </div>

                <div className="pt-4 pb-8">
                    <button
                        onClick={handleSubmit}
                        disabled={loading}
                        className="w-full bg-blue-600 text-white text-lg font-bold py-4 rounded-2xl shadow-lg hover:bg-blue-700 transition-colors flex items-center justify-center space-x-2 shadow-blue-200"
                    >
                        {loading ? (
                            <span>Actualizando...</span>
                        ) : (
                            <>
                                <FaSave size={24} />
                                <span>Guardar Cambios</span>
                            </>
                        )}
                    </button>
                    {isFromProduction && (
                        <p className="text-[10px] text-gray-400 text-center mt-3 uppercase tracking-tighter">
                            * El nombre y material de una pieza de producción se editan en el módulo de Producción.
                        </p>
                    )}
                </div>

            </div>
        </div>
    );
};

export default ProductoEdit;
