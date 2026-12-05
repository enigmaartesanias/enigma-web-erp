import React, { useEffect, useState } from 'react';
import { FaTimes, FaSave, FaSyncAlt } from 'react-icons/fa';
import { productosExternosDB } from '../utils/productosExternosNeonClient';
import { tiposProductoDB } from '../utils/tiposProductoDB';
import { comprasItemsDB } from '../utils/comprasItemsClient';
import toast from 'react-hot-toast';

const METALES = ['Plata', 'Alpaca', 'Cobre', 'Bronce', 'Bisutería'];

/**
 * Registra en inventario un producto comprado.
 * Código automático TIPO-MAT-###, sin agrupar por precio.
 */
export default function ModalInventariar({ isOpen, onClose, item, onInventariado }) {
    const [tiposProducto, setTiposProducto] = useState([]);
    const [formData, setFormData] = useState({
        nombre: '',
        codigo_usuario: '',
        categoria: '',
        material: '',
        stock_inicial: '',
        costo: '',
        precio: '',
        descripcion: '',
    });
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!isOpen || !item) return;

        const iniciar = async () => {
            try {
                const data = await tiposProductoDB.getAll();
                setTiposProducto(data || []);
            } catch (error) {
                console.error('Error cargando tipos de producto:', error);
            }
            setFormData({
                nombre: item.nombre_item || '',
                codigo_usuario: '',
                categoria: '',
                material: '',
                stock_inicial: item.cantidad || '',
                costo: item.costo_unitario || '',
                precio: '',
                descripcion: item.proveedor_nombre
                    ? `Comprado de ${item.proveedor_nombre}`
                    : 'Compra directa',
            });
        };

        iniciar();
    }, [isOpen, item]);

    // Código automático al elegir categoría + material
    useEffect(() => {
        if (!isOpen) return;
        if (!formData.categoria || !formData.material) return;

        let activo = true;
        productosExternosDB
            .getNextCodigo(formData.categoria, formData.material)
            .then((data) => {
                if (activo) setFormData((prev) => ({ ...prev, codigo_usuario: data.codigo }));
            })
            .catch((error) => console.error(error));

        return () => { activo = false; };
    }, [isOpen, formData.categoria, formData.material]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!formData.nombre.trim()) return toast.error('El nombre es obligatorio.');
        if (!formData.categoria) return toast.error('Selecciona una categoría.');
        if (!formData.material) return toast.error('Selecciona el material.');
        if (!(parseFloat(formData.stock_inicial) > 0)) return toast.error('El stock debe ser mayor a 0.');
        if (!(parseFloat(formData.precio) > 0)) return toast.error('El precio debe ser mayor a 0.');
        if (!formData.codigo_usuario) return toast.error('Falta generar el código.');

        setSaving(true);
        try {
            const nuevoProducto = await productosExternosDB.create({
                codigo_usuario: formData.codigo_usuario,
                nombre: formData.nombre.trim(),
                categoria: formData.categoria,
                material: formData.material,
                descripcion: formData.descripcion.trim(),
                costo: parseFloat(formData.costo) || 0,
                precio: parseFloat(formData.precio),
                stock_actual: parseFloat(formData.stock_inicial),
                origen: 'COMPRA',
                tipoMovimiento: 'ENTRADA_COMPRA',
            });

            await comprasItemsDB.marcarInventariado(item.id, nuevoProducto.id);

            toast.success('Producto registrado en inventario.');
            if (onInventariado) onInventariado();
            onClose();
        } catch (error) {
            console.error('Error registrando producto:', error);
            toast.error('Error al registrar: ' + (error.message || 'desconocido'));
        } finally {
            setSaving(false);
        }
    };

    if (!isOpen || !item) return null;

    const input = 'w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';
    const label = 'block text-xs font-semibold text-gray-600 mb-1';

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
                <div className="sticky top-0 bg-white border-b p-4 flex items-center justify-between">
                    <h3 className="text-base font-semibold text-gray-900">Agregar producto al inventario</h3>
                    <button onClick={onClose} disabled={saving} className="text-gray-400 hover:text-gray-600">
                        <FaTimes size={18} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-5 space-y-3">
                    <div>
                        <label className={label}>Nombre *</label>
                        <input type="text" name="nombre" value={formData.nombre} onChange={handleChange} className={input} required />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={label}>Categoría *</label>
                            <select name="categoria" value={formData.categoria} onChange={handleChange} className={input} required>
                                <option value="">—</option>
                                {tiposProducto.map((t) => (
                                    <option key={t.id} value={t.nombre}>{t.nombre}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={label}>Material *</label>
                            <select name="material" value={formData.material} onChange={handleChange} className={input} required>
                                <option value="">—</option>
                                {METALES.map((m) => <option key={m} value={m}>{m}</option>)}
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className={label}>Código (automático)</label>
                        <div className="flex gap-2">
                            <input
                                type="text"
                                value={formData.codigo_usuario}
                                readOnly
                                placeholder="Elige categoría y material"
                                className={`${input} flex-1 font-mono font-bold bg-gray-50`}
                            />
                            <span className="inline-flex items-center px-2 text-gray-400"><FaSyncAlt size={12} /></span>
                        </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                        <div>
                            <label className={label}>Stock *</label>
                            <input type="number" name="stock_inicial" min="1" value={formData.stock_inicial} onChange={handleChange} className={input} required />
                        </div>
                        <div>
                            <label className={label}>Costo</label>
                            <input type="number" name="costo" min="0" step="0.01" value={formData.costo} onChange={handleChange} className={input} />
                        </div>
                        <div>
                            <label className={label}>Precio *</label>
                            <input type="number" name="precio" min="0" step="0.01" value={formData.precio} onChange={handleChange} className={input} required />
                        </div>
                    </div>

                    <div>
                        <label className={label}>Nota</label>
                        <textarea name="descripcion" value={formData.descripcion} onChange={handleChange} rows={2} className={`${input} resize-none`} />
                    </div>

                    <button
                        type="submit"
                        disabled={saving}
                        className="w-full px-4 py-3 bg-gray-800 text-white rounded-md text-sm font-semibold hover:bg-gray-900 flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                        <FaSave size={13} /> {saving ? 'Guardando...' : 'Agregar al inventario'}
                    </button>
                </form>
            </div>
        </div>
    );
}
