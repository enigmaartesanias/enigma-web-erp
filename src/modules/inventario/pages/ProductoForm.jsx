import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { productosExternosDB } from '../../../utils/productosExternosNeonClient';
import { tiposProductoDB } from '../../../utils/tiposProductoDB';
import { materialesDB } from '../../../utils/materialesNeonClient';
import { CANAL_DEFAULT, esCanalWeb, canalDesdeWeb } from '../../../utils/canalesVenta';
import QRCode from 'react-qr-code';
import { FaSave, FaArrowLeft, FaSyncAlt, FaSpinner } from 'react-icons/fa';
import toast from 'react-hot-toast';

const inicial = {
    nombre: '',
    costo: '',
    precio: '',
    codigo_usuario: '',
    stock_actual: 1,
    categoria: '',
    material: '',
    descripcion: '',
    lote: '',
    canal_venta: CANAL_DEFAULT,
};

const ProductoForm = () => {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);
    const [categorias, setCategorias] = useState([]);
    const [metales, setMetales] = useState([]);
    const [formData, setFormData] = useState(inicial);

    useEffect(() => {
        const cargar = async () => {
            try {
                const [cats, mats] = await Promise.all([
                    tiposProductoDB.getAll(),
                    materialesDB.getMetales(false),
                ]);
                setCategorias(cats || []);
                setMetales(mats || []);
            } catch (error) {
                console.error(error);
            }
        };
        cargar();
    }, []);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({
            ...prev,
            [name]: name === 'nombre' ? value.toUpperCase() : value,
        }));
    };

    const generarCodigo = async () => {
        if (!formData.categoria || !formData.material) {
            toast.error('Selecciona categoría y material primero.');
            return;
        }
        try {
            const data = await productosExternosDB.getNextCodigo(formData.categoria, formData.material);
            setFormData((prev) => ({ ...prev, codigo_usuario: data.codigo }));
        } catch (error) {
            console.error(error);
            toast.error('No se pudo generar el código.');
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!formData.nombre.trim()) return toast.error('El nombre es obligatorio.');
        const precio = parseFloat(formData.precio);
        if (!Number.isFinite(precio) || precio < 0) return toast.error('El precio no puede ser negativo.');
        if (!formData.codigo_usuario) return toast.error('Genera el código.');
        if (!formData.categoria || !formData.material) return toast.error('Categoría y material son obligatorios.');

        try {
            setLoading(true);
            await productosExternosDB.create({
                ...formData,
                costo: parseFloat(formData.costo) || 0,
                precio: Number.isFinite(precio) ? precio : 0,
                stock_actual: parseInt(formData.stock_actual, 10) || 0,
                origen: 'INVENTARIO_INICIAL',
                tipoMovimiento: 'INICIAL',
            });
            toast.success(
                precio > 0
                    ? 'Producto guardado.'
                    : 'Producto guardado sin precio. No podrá venderse hasta que le fijes precio.'
            );
            navigate('/inventario');
        } catch (error) {
            console.error(error);
            toast.error('Error al guardar: ' + (error.message || 'desconocido'));
        } finally {
            setLoading(false);
        }
    };

    const input = 'w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-1 focus:ring-gray-400';
    const label = 'block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1';

    return (
        <div className="min-h-screen bg-gray-50 pb-24">
            <div className="bg-white px-4 py-3 border-b flex items-center justify-between sticky top-0 z-10">
                <Link to="/inventario" className="text-gray-500 text-sm font-semibold">
                    <FaArrowLeft className="inline mr-2" /> Regresar
                </Link>
                <h1 className="text-sm font-bold">Nuevo producto</h1>
                <div className="w-12" />
            </div>

            <form onSubmit={handleSubmit} className="max-w-xl mx-auto p-4 space-y-4">
                <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={label}>Categoría *</label>
                            <select name="categoria" value={formData.categoria} onChange={handleChange} className={input}>
                                <option value="">—</option>
                                {categorias.map((c) => <option key={c.id} value={c.nombre}>{c.nombre}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className={label}>Material *</label>
                            <select name="material" value={formData.material} onChange={handleChange} className={input}>
                                <option value="">—</option>
                                {metales.map((m) => <option key={m.id} value={m.nombre}>{m.nombre}</option>)}
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className={label}>Nombre / modelo *</label>
                        <input name="nombre" value={formData.nombre} onChange={handleChange} placeholder="Ej: arete flor azul" className={input} />
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                        <div>
                            <label className={label}>Stock</label>
                            <input type="number" name="stock_actual" min="0" value={formData.stock_actual} onChange={handleChange} className={input} />
                        </div>
                        <div>
                            <label className={label}>Costo est.</label>
                            <input type="number" name="costo" min="0" step="0.5" value={formData.costo} onChange={handleChange} placeholder="0.00" className={input} />
                        </div>
                        <div>
                            <label className={label}>Precio</label>
                            <input type="number" name="precio" min="0" step="0.5" value={formData.precio} onChange={handleChange} placeholder="0.00" className={input} />
                            <p className="text-[9px] text-gray-400 mt-1">Puede quedar en 0: no se podrá vender hasta fijarlo.</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={label}>Publicación</label>
                            <label className="flex items-center gap-2 h-[38px] px-3 border border-gray-200 rounded-lg cursor-pointer text-xs font-medium text-gray-700">
                                <input
                                    type="checkbox"
                                    checked={esCanalWeb(formData.canal_venta)}
                                    onChange={(e) => setFormData((prev) => ({
                                        ...prev,
                                        canal_venta: canalDesdeWeb(e.target.checked),
                                    }))}
                                    className="h-4 w-4 rounded border-gray-300 text-gray-900 focus:ring-0"
                                />
                                Mostrar en la web
                            </label>
                        </div>
                        <div className="flex items-end">
                            <p className="text-[10px] text-gray-400 leading-tight">
                                Todo entra al inventario. Si lo marcas, la pieza se podrá publicar en la web.
                            </p>
                        </div>
                    </div>

                    <div>
                        <label className={label}>Código *</label>
                        <div className="flex gap-2 items-center">
                            <input
                                name="codigo_usuario"
                                value={formData.codigo_usuario}
                                readOnly
                                placeholder="Se genera automáticamente"
                                className={`${input} flex-1 font-mono font-bold tracking-widest bg-gray-50`}
                            />
                            <button type="button" onClick={generarCodigo} className="px-3 py-2.5 bg-gray-900 text-white rounded-lg text-xs font-bold whitespace-nowrap flex items-center gap-1.5">
                                <FaSyncAlt size={11} /> Generar
                            </button>
                            <div className="w-12 h-12 border border-gray-200 rounded-lg flex items-center justify-center bg-white p-1">
                                {formData.codigo_usuario && <QRCode value={formData.codigo_usuario} size={38} />}
                            </div>
                        </div>
                    </div>

                    <div>
                        <label className={label}>Nota (opcional)</label>
                        <input name="descripcion" value={formData.descripcion} onChange={handleChange} placeholder="Color, piedra, detalle..." className={input} />
                    </div>
                </div>

                <button type="submit" disabled={loading} className="w-full py-3.5 bg-gray-900 text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50">
                    {loading ? <FaSpinner className="animate-spin" /> : <><FaSave size={13} /> Guardar producto</>}
                </button>
            </form>
        </div>
    );
};

export default ProductoForm;
