import React from 'react';
import { FaBox, FaCalendarAlt, FaSave, FaTimes } from 'react-icons/fa';

const ProduccionForm = ({
    editingId,
    urlPedidoId,
    formData,
    pedidosFiltradosDropdown,
    tiposProducto,
    metalesDisponibles,
    showDatePicker,
    loading,
    handleSubmit,
    handleChange,
    handlePedidoSelect,
    handleSalirDelPedido,
    resetForm,
    onToggleDatePicker
}) => {
    const esPedido = formData.tipo_produccion === 'PEDIDO' || Boolean(formData.pedido_id);
    const pedidoNumero = String(formData.pedido_id || '').split('-')[0];
    const detallePedido = (formData.nombre_producto || '')
        .replace(/\s*\(PEDIDO\s*#\d+\)\s*$/i, '')
        .trim();
    const resumenPedido = [
        detallePedido || (formData.tipo_producto || '').trim(),
        (formData.metal || '').toLowerCase(),
        formData.cantidad ? `cantidad ${formData.cantidad}` : null,
        pedidoNumero ? `pedido ${pedidoNumero}` : null
    ].filter(Boolean).join(', ') || 'Selecciona un producto del pedido';

    return (
        <div className="bg-white shadow-lg rounded-lg p-4 md:p-6 mb-8 max-w-4xl mx-auto">
            <div className="flex justify-between items-center border-b pb-4 mb-6">
                <h2 className="text-2xl md:text-3xl font-medium text-gray-800">
                    {editingId ? 'Editar Producción' : 'Nueva Producción'}
                </h2>
                {editingId && (
                    <button onClick={resetForm} className="text-sm text-gray-500 hover:text-gray-700 flex items-center gap-1">
                        <FaTimes size={14} /> Cancelar
                    </button>
                )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
                {!editingId && (
                    <div className="flex flex-col gap-2">
                        {urlPedidoId ? (
                            <div className="w-full py-3 px-4 rounded-lg bg-amber-500 text-white font-semibold flex flex-col sm:flex-row items-center justify-between gap-2 shadow-sm">
                                <span className="text-center sm:text-left">📋 Producción para Pedido</span>
                                <button
                                    type="button"
                                    onClick={handleSalirDelPedido}
                                    className="text-xs bg-white/20 hover:bg-white/30 active:bg-white/40 px-3 py-1.5 rounded-md font-semibold transition-colors"
                                >
                                    Crear para stock
                                </button>
                            </div>
                        ) : (
                            <div className="w-full py-3 px-4 rounded-lg bg-blue-600 text-white font-semibold text-center">
                                📦 Producción
                            </div>
                        )}
                    </div>
                )}

                {formData.tipo_produccion === 'PEDIDO' && !editingId && (
                    <div className="bg-amber-50 p-4 rounded-xl border border-amber-200">
                        <label className="block text-sm font-semibold text-gray-800 mb-2">Seleccionar Producto del Pedido</label>
                        <select
                            value={formData.pedido_id || ''}
                            onChange={handlePedidoSelect}
                            className="w-full text-xs md:text-sm rounded-md border-gray-300 shadow-sm border p-2"
                            required
                        >
                            <option value="">-- Selecciona un producto --</option>
                            {pedidosFiltradosDropdown.map(prod => (
                                <option key={`${prod.id_pedido}-${prod.id_detalle}`} value={`${prod.id_pedido}-${prod.id_detalle}`}>
                                    #{prod.id_pedido} - {prod.nombre_cliente} - {prod.nombre_producto} (Cant: {prod.cantidad})
                                </option>
                            ))}
                        </select>
                    </div>
                )}

                <div className="bg-purple-50/50 p-4 rounded-xl border border-purple-100">
                    <h3 className="text-sm font-bold text-gray-800 mb-3 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <FaBox className="text-purple-600" />
                            Producto a fabricar
                        </div>
                        <button
                            type="button"
                            onClick={onToggleDatePicker}
                            className={`p-1.5 rounded-full transition-colors ${showDatePicker ? 'bg-purple-600 text-white' : 'text-purple-600 hover:bg-purple-100'}`}
                            title="Cambiar fecha de producción"
                        >
                            <FaCalendarAlt size={14} />
                        </button>
                    </h3>

                    {showDatePicker && (
                        <div className="mb-4 bg-white p-3 rounded-lg border border-purple-200 animate-in fade-in">
                            <label className="block text-xs font-semibold text-gray-700 mb-1">Fecha de Producción (Manual)</label>
                            <input
                                type="date"
                                name="fecha_produccion"
                                className="w-full rounded-md border-gray-300 border p-2 text-sm"
                                value={formData.fecha_produccion}
                                onChange={handleChange}
                            />
                        </div>
                    )}

                    {esPedido ? (
                        <div className="space-y-3">
                            <div className="bg-white rounded-lg border border-purple-100 px-3 py-2.5">
                                <p className="text-sm font-semibold text-gray-800 whitespace-nowrap overflow-hidden text-ellipsis" title={resumenPedido}>
                                    {resumenPedido}
                                </p>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-1">Complejidad *</label>
                                <select
                                    name="complejidad"
                                    className="w-full rounded-md border-gray-300 border p-2 text-sm bg-white font-medium"
                                    value={formData.complejidad}
                                    onChange={handleChange}
                                    required
                                >
                                    <option value="Normal">Normal / Estándar (1.0x)</option>
                                    <option value="Alta">Alta / Compleja (1.5x)</option>
                                </select>
                            </div>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-1">Producto *</label>
                                <select
                                    name="tipo_producto"
                                    className="w-full rounded-md border-gray-300 border p-2 text-sm bg-white"
                                    value={formData.tipo_producto}
                                    onChange={handleChange}
                                    required
                                >
                                    <option value="">-- Selecciona producto --</option>
                                    {tiposProducto.map(t => <option key={t.id || t.nombre} value={t.nombre}>{t.nombre}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-1">Metal *</label>
                                <select
                                    name="metal"
                                    className="w-full rounded-md border-gray-300 border p-2 text-sm bg-white"
                                    value={formData.metal}
                                    onChange={handleChange}
                                    required
                                >
                                    <option value="">-- Selecciona metal --</option>
                                    {metalesDisponibles.map(m => (
                                        <option key={m.id} value={m.nombre}>
                                            {m.nombre}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-1">Complejidad *</label>
                                <select
                                    name="complejidad"
                                    className="w-full rounded-md border-gray-300 border p-2 text-sm bg-white font-medium"
                                    value={formData.complejidad}
                                    onChange={handleChange}
                                    required
                                >
                                    <option value="Normal">Normal / Estándar (1.0x)</option>
                                    <option value="Alta">Alta / Compleja (1.5x)</option>
                                </select>
                            </div>
                            <div className="md:col-span-1">
                                <label className="block text-xs font-semibold text-gray-700 mb-1">Título del producto *</label>
                                <textarea
                                    name="nombre_producto"
                                    rows="2"
                                    className="w-full rounded-md border-gray-300 border p-2 text-sm font-medium focus:ring-2 focus:ring-purple-500 outline-none"
                                    placeholder="Ej: Anillo Ariete de plata · talla 8"
                                    value={formData.nombre_producto}
                                    onChange={handleChange}
                                    required
                                />
                                <p className="text-[10px] text-gray-400 mt-1">
                                    Se usará como título en Inventario y en la web. Escribe con tus mayúsculas y minúsculas.
                                </p>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-1">Cantidad *</label>
                                <input
                                    type="number"
                                    name="cantidad"
                                    min="1"
                                    className="w-full rounded-md border-gray-300 border p-2 text-sm"
                                    value={formData.cantidad}
                                    onChange={handleChange}
                                    required
                                />
                            </div>
                        </div>
                    )}
                </div>

                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Observaciones</label>
                    <textarea
                        name="observaciones"
                        rows="2"
                        className="w-full rounded-md border-gray-300 border p-2 text-sm"
                        value={formData.observaciones}
                        onChange={handleChange}
                        placeholder="Notas internas del taller"
                    />
                </div>

                <div className="pt-2">
                    <button
                        type="submit"
                        disabled={loading}
                        className={`w-full py-3 px-4 rounded-md shadow-sm text-sm font-medium text-white ${editingId ? 'bg-amber-600 hover:bg-amber-700' : 'bg-purple-600 hover:bg-purple-700'} flex justify-center items-center gap-2`}
                    >
                        <FaSave />
                        {loading ? 'Guardando...' : (editingId ? 'Actualizar Producción' : 'Guardar producción')}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default ProduccionForm;
