import React from 'react';
import { FaEdit, FaTrash, FaCheckCircle, FaBan } from 'react-icons/fa';

const buildCostoTooltip = (item) => [
    `Material: S/ ${parseFloat(item.costo_materiales || 0).toFixed(2)}`,
    `Mano de obra: S/ ${parseFloat(item.mano_de_obra || 0).toFixed(2)}`,
    `Herramientas: S/ ${parseFloat(item.costo_herramientas || 0).toFixed(2)}`,
    `Otros gastos: S/ ${parseFloat(item.otros_gastos || 0).toFixed(2)}`,
    `Insumos extra: S/ ${parseFloat(item.costo_insumos_extra || 0).toFixed(2)}`,
    `Total lote: S/ ${parseFloat(item.costo_total_produccion || 0).toFixed(2)}`
].join('\n');

const ProduccionTable = ({
    filterType,
    setFilterType,
    tabCounts,
    searchTerm,
    setSearchTerm,
    produccion,
    currentPage,
    totalPages,
    totalItems,
    itemsPerPage,
    onPageChange,
    onMarkAsComplete,
    onEdit,
    onDelete,
    onView,
    onAnular
}) => {
    return (
        <div className="bg-white shadow-lg rounded-lg p-6 max-w-7xl mx-auto">
            <h3 className="text-2xl font-bold mb-4 text-gray-800">Registros de Producción</h3>

            <div className="flex flex-col md:flex-row justify-between items-center gap-4 mb-6">
                <div className="flex flex-nowrap gap-1.5 sm:gap-2">
                    <button onClick={() => setFilterType('pedidos')} className={`px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-md text-[11px] sm:text-sm font-medium flex items-center gap-1.5 sm:gap-2 whitespace-nowrap ${filterType === 'pedidos' ? 'bg-amber-600 text-white' : 'bg-gray-200 text-gray-700'}`}>
                        Pedidos
                        <span className={`px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold ${filterType === 'pedidos' ? 'bg-white/20 text-white' : 'bg-gray-300 text-gray-700'}`}>{tabCounts.pedidos}</span>
                    </button>
                    <button onClick={() => setFilterType('stock')} className={`px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-md text-[11px] sm:text-sm font-medium flex items-center gap-1.5 sm:gap-2 whitespace-nowrap ${filterType === 'stock' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-700'}`}>
                        Stock
                        <span className={`px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold ${filterType === 'stock' ? 'bg-white/20 text-white' : 'bg-gray-300 text-gray-700'}`}>{tabCounts.stock}</span>
                    </button>
                    <button onClick={() => setFilterType('todos')} className={`px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-md text-[11px] sm:text-sm font-medium flex items-center gap-1.5 sm:gap-2 whitespace-nowrap ${filterType === 'todos' ? 'bg-purple-600 text-white' : 'bg-gray-200 text-gray-700'}`}>
                        Todos
                        <span className={`px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold ${filterType === 'todos' ? 'bg-white/20 text-white' : 'bg-gray-300 text-gray-700'}`}>{tabCounts.todos}</span>
                    </button>
                </div>

                <input
                    type="text"
                    placeholder="Buscar..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full md:w-64 rounded-md border-gray-300 border p-2 text-sm"
                />
            </div>

            <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50 border-b border-gray-100">
                        <tr className="h-[48px]">
                            <th className="px-3 text-left text-[11px] font-semibold text-gray-400 uppercase">Origen</th>
                            <th className="px-3 text-left text-[11px] font-semibold text-gray-400 uppercase">Cliente</th>
                            <th className="px-3 text-left text-[11px] font-semibold text-gray-400 uppercase">Producto</th>
                            <th className="hidden md:table-cell px-3 text-center text-[11px] font-semibold text-gray-400 uppercase">Cant</th>
                            <th className="hidden lg:table-cell px-3 text-right text-[11px] font-semibold text-gray-400 uppercase">Costo final</th>
                            <th className="px-3 text-center text-[11px] font-semibold text-gray-400 uppercase">Est.</th>
                            <th className="px-3 text-right text-[11px] font-semibold text-gray-400 uppercase">Fecha</th>
                            <th className="px-3 text-right text-[11px] font-semibold text-gray-400 uppercase w-[140px]">Acciones</th>
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-50">
                        {produccion.map((item) => (
                            <tr key={item.id_produccion} className="h-[64px] hover:bg-gray-50/50 transition-colors">
                                <td className="px-3 whitespace-nowrap">
                                    {item.pedido_id ? (
                                        <span className="px-2 py-0.5 rounded text-[11px] bg-amber-50 text-amber-600 border border-amber-100">Ped #{item.pedido_id}</span>
                                    ) : (
                                        <span className="px-2 py-0.5 rounded text-[11px] bg-gray-50 text-gray-500 border border-gray-200">Stock</span>
                                    )}
                                </td>

                                <td className="px-3 whitespace-nowrap text-sm text-gray-600">
                                    {item.nombre_cliente ? item.nombre_cliente.split(' ')[0] : '-'}
                                </td>

                                <td className="px-3 py-2 text-sm text-gray-800 font-bold uppercase">
                                    {item.nombre_producto || `${item.tipo_producto} – ${item.metal}`}
                                    {item.estado_produccion === 'terminado' && (
                                        <span className="lg:hidden block mt-1 text-[10px] font-semibold text-emerald-700 normal-case">
                                            Costo: S/ {parseFloat(item.costo_total_unitario || 0).toFixed(2)}
                                        </span>
                                    )}
                                </td>

                                <td className="hidden md:table-cell px-3 text-center text-sm text-gray-600">{item.cantidad}u</td>

                                <td className="hidden lg:table-cell px-3 text-right text-xs">
                                    {item.estado_produccion === 'terminado' ? (
                                        <span
                                            className="font-bold text-emerald-700 cursor-help border-b border-dotted border-emerald-300"
                                            title={buildCostoTooltip(item)}
                                        >
                                            S/ {parseFloat(item.costo_total_unitario || 0).toFixed(2)}
                                        </span>
                                    ) : (
                                        <span className="text-gray-300">—</span>
                                    )}
                                </td>

                                <td className="px-3 text-center">
                                    <span className={`px-2 py-1 rounded-full text-xs font-bold ${item.estado_produccion === 'terminado' ? 'bg-green-100 text-green-700' :
                                        item.estado_produccion === 'anulado' ? 'bg-red-100 text-red-700' :
                                            'bg-amber-100 text-amber-700'
                                        }`}>
                                        {item.estado_produccion.replace('_', ' ').toUpperCase()}
                                    </span>
                                </td>

                                <td className="px-3 text-right text-xs text-gray-500">
                                    {new Date(item.fecha_produccion || item.created_at).toLocaleDateString('es-PE')}
                                </td>

                                <td className="px-3 text-right whitespace-nowrap">
                                    <div className="flex justify-end items-center gap-1">
                                        {item.estado_produccion === 'en_proceso' && (
                                            <>
                                                <button
                                                    onClick={() => onMarkAsComplete(item)}
                                                    className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-full"
                                                    title="Finalizar fabricación"
                                                >
                                                    <FaCheckCircle size={20} />
                                                </button>
                                                <button
                                                    onClick={() => onEdit(item)}
                                                    className="p-2 text-blue-500 hover:bg-blue-50 rounded-full"
                                                    title="Editar registro"
                                                >
                                                    <FaEdit size={16} />
                                                </button>
                                                <button
                                                    onClick={() => onDelete(item)}
                                                    className="p-2 text-red-400 hover:bg-red-50 rounded-full"
                                                    title="Eliminar registro"
                                                >
                                                    <FaTrash size={14} />
                                                </button>
                                            </>
                                        )}

                                        {item.estado_produccion === 'terminado' && (
                                            <>
                                                <button onClick={() => onView(item)} className="p-2 text-gray-400 hover:text-blue-600 rounded-full" title="Ver detalle">
                                                    <span className="text-xl">👁️</span>
                                                </button>
                                                <button onClick={() => onAnular(item)} className="p-2 text-gray-400 hover:text-amber-600 rounded-full" title="Anular">
                                                    <FaBan size={16} />
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {totalItems === 0 ? (
                <div className="text-center py-8 text-gray-500">
                    No se encontraron registros de producción.
                </div>
            ) : (
                <div className="flex items-center justify-between bg-gray-50 px-3 sm:px-4 py-2.5 border-t border-gray-200 mt-2 rounded-b-lg gap-2">
                    <div className="text-[10px] sm:text-xs text-gray-500 font-medium whitespace-nowrap">
                        <span className="hidden sm:inline">Mostrando </span>
                        <span className="text-gray-800 font-semibold">{(currentPage - 1) * itemsPerPage + 1}</span>
                        <span className="text-gray-400">–</span>
                        <span className="text-gray-800 font-semibold">{Math.min(currentPage * itemsPerPage, totalItems)}</span>
                        <span className="text-gray-400"> / </span>
                        <span className="text-gray-800 font-bold">{totalItems}</span>
                    </div>

                    <div className="flex items-center gap-1 sm:gap-2">
                        <button
                            onClick={() => onPageChange(prev => Math.max(prev - 1, 1))}
                            disabled={currentPage === 1}
                            aria-label="Página anterior"
                            className="px-2 sm:px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-gray-600 text-[10px] sm:text-xs font-bold hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all whitespace-nowrap"
                        >
                            <span className="hidden sm:inline">Anterior</span>
                            <span className="sm:hidden">Ant.</span>
                        </button>

                        <div className="flex items-center justify-center px-2 sm:px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-[10px] sm:text-xs font-bold text-gray-700 whitespace-nowrap">
                            <span className="hidden sm:inline">Página&nbsp;</span>
                            {currentPage}
                            <span className="text-gray-400">&nbsp;/&nbsp;</span>
                            {totalPages}
                        </div>

                        <button
                            onClick={() => onPageChange(prev => Math.min(prev + 1, totalPages))}
                            disabled={currentPage === totalPages}
                            aria-label="Página siguiente"
                            className="px-2 sm:px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-gray-600 text-[10px] sm:text-xs font-bold hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all whitespace-nowrap"
                        >
                            <span className="hidden sm:inline">Siguiente</span>
                            <span className="sm:hidden">Sig.</span>
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ProduccionTable;
