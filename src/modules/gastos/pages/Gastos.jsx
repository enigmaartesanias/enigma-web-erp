import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { FaArrowLeft, FaCalendarAlt, FaClipboardList, FaWallet, FaPlus, FaTrash, FaEdit, FaCheck, FaTimes } from 'react-icons/fa';
import { gastosDB } from '../../../utils/gastosNeonClient';
import { getLocalDate } from '../../../utils/dateUtils';
import { TOLERANCIA_SALDO } from '../../../../utils/pedidosUtils';
import toast, { Toaster } from 'react-hot-toast';

const Gastos = () => {
    // Calcular periodo actual por defecto (YYYY-MM)
    const [periodo, setPeriodo] = useState(getLocalDate().substring(0, 7));
    const [activeTab, setActiveTab] = useState('FIJO');
    const [gastos, setGastos] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showNewFijo, setShowNewFijo] = useState(false);
    const [showNewVariable, setShowNewVariable] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [newFijo, setNewFijo] = useState({ nombre: '', categoria: 'Alquiler', monto: '', dia: '30' });
    const [newVariable, setNewVariable] = useState({ categoria: '', descripcion: '', monto: '' });
    const [newDeuda, setNewDeuda] = useState({ acreedor: '', tipo: 'PRÉSTAMO', monto_total: '', fecha_vencimiento: '', notas: '' });
    const [abonarDeuda, setAbonarDeuda] = useState({ deudaId: null, monto: '', metodo: '', nota: '' });
    const formRef = useRef(null);

    const fetchGastos = async () => {
        setLoading(true);
        try {
            const data = await gastosDB.getByPeriodo(periodo);
            setGastos(data);
        } catch (error) {
            console.error('Error cargando gastos:', error);
            toast.error('Error al cargar datos');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchGastos();
    }, [periodo]);

    const gastosFijos = gastos.filter(g => g.tipo_gasto === 'FIJO');
    const gastosVariables = gastos.filter(g => g.tipo_gasto === 'VARIABLE');

    // Calcular totales
    const totalFijos = gastosFijos.reduce((sum, g) => sum + Number(g.monto) || 0, 0);
    const totalVariables = gastosVariables.reduce((sum, g) => sum + Number(g.monto) || 0, 0);
    const totalGastos = totalFijos + totalVariables;
    const totalPagado = gastosFijos.filter(g => g.estado === 'PAGADO').reduce((sum, g) => sum + Number(g.monto) || 0, 0) +
                       gastosVariables.filter(g => g.estado === 'PAGADO').reduce((sum, g) => sum + Number(g.monto) || 0, 0);
    const totalPendiente = totalGastos - totalPagado;

    // Deudas
    const [deudas, setDeudas] = useState([]);
    const [loadingDeudas, setLoadingDeudas] = useState(true);
    useEffect(() => {
        (async () => {
            try {
                const data = await gastosDB.getByPeriodo(periodo); // usando mismos datos, pero deudas son aparte
                // Intentar leer deudas directamente
                const [filas] = await sql`SELECT * FROM deudas WHERE created_at >= ${periodo || '2026-01-01'} ORDER BY id DESC`;
                setDeudas(filas);
            } catch (e) {
                console.error('Error cargando deudas:', e);
            } finally {
                setLoadingDeudas(false);
            }
        })();
    }, [periodo]);

    // Como las deudas no están integradas en gastosDB, las traemos crudo
    const sql = neon(import.meta.env.VITE_DATABASE_URL);
    const [rawDeudas, setRawDeudas] = useState([]);
    useEffect(() => {
        (async () => {
            try {
                const [filas] = await sql`SELECT * FROM deudas ORDER BY id DESC`;
                setRawDeudas(filas);
            } catch (e) {
                console.error('Error:', e);
            }
        })();
    }, []);

    const totalDeuda = rawDeudas.reduce((sum, d) => sum + Number(d.monto_total - d.monto_pagado) || 0, 0);
    const totalAbonado = rawDeudas.reduce((sum, d) => sum + Number(d.monto_pagado) || 0, 0);
    const saldoDeuda = totalDeuda - totalAbonado;

    // Resumen
    const resumen = {
        periodo,
        totalFijos,
        totalVariables,
        totalGastos,
        totalPagado,
        totalPendiente,
        totalDeuda,
        totalAbonado,
        saldoDeuda,
        gastosFijos,
        gastosVariables,
        rawDeudas
    };

    // Agregar nuevo gasto fijo
    const handleAddFijo = async () => {
        if (!newFijo.nombre.trim() || !newFijo.monto) return toast.error('Completa nombre y monto');
        const [created] = await gastosDB.create({
            tipo_gasto: 'FIJO',
            categoria: newFijo.categoria || 'Otro',
            descripcion: newFijo.nombre,
            monto: Number(newFijo.monto),
            fecha_vencimiento: null,
            estado: 'PENDIENTE',
            periodo
        });
        setGastos(prev => [created, ...prev]);
        setShowNewFijo(false);
        setNewFijo({ nombre: '', categoria: 'Alquiler', monto: '', dia: '30' });
        toast.success('Gasto fijo agregado');
        fetchGastos();
    };

    // Agregar nuevo gasto variable
    const handleAddVariable = async () => {
        if (!newVariable.categoria || !newVariable.monto) return toast.error('Completa categoría y monto');
        const [created] = await gastosDB.create({
            tipo_gasto: 'VARIABLE',
            categoria: newVariable.categoria,
            descripcion: newVariable.descripcion || '',
            monto: Number(newVariable.monto),
            fecha_vencimiento: null,
            estado: 'PENDIENTE',
            periodo
        });
        setGastos(prev => [created, ...prev]);
        setShowNewVariable(false);
        setNewVariable({ categoria: '', descripcion: '', monto: '' });
        toast.success('Gasto variable agregado');
        fetchGastos();
    };

    // Editar gasto (inline)
    const handleEdit = async (id, field, value) => {
        const [updated] = await gastosDB.update(id, { [field]: value });
        setGastos(prev => prev.map(g => g.id_gasto === id ? updated : g));
        toast.success('Actualizado');
    };

    // Eliminar gasto
    const handleDelete = async (id) => {
        if (!window.confirm('¿Eliminar este gasto?')) return;
        await gastosDB.delete(id);
        setGastos(prev => prev.filter(g => g.id_gasto !== id));
        toast.success('Eliminado');
        fetchGastos();
    };

    // Registrar abono a deuda
    const handleAbonar = async () => {
        const { deudaId, monto, metodo, nota } = abonarDeuda;
        if (!monto || Number(monto) <= 0) return toast.error('Monto inválido');
        try {
            await sql`
                INSERT INTO deuda_pagos (deuda_id, monto, fecha_pago, metodo_pago, nota)
                VALUES (${deudaId}, ${Number(monto)}, CURRENT_DATE, ${metodo || 'Efectivo'}, ${nota || ''})
            `;
            await sql`
                UPDATE deudas SET monto_pagado = monto_pagado + ${Number(monto)}
                WHERE id = ${deudaId}
            `;
            toast.success(`S/ ${Number(monto).toFixed(2)} abonado`);
            setAbonarDeuda({ deudaId: null, monto: '', metodo: '', nota: '' });
            // recargar
            fetchGastos();
            const [filas] = await sql`SELECT * FROM deudas ORDER BY id DESC`;
            setRawDeudas(filas);
        } catch (e) {
            console.error(e);
            toast.error('Error al registrar abono');
        }
    };

    // Modal simple para nueva deuda
    const [showFormDeuda, setShowFormDeuda] = useState(false);
    const [editingDeudaId, setEditingDeudaId] = useState(null);

    const handleShowForm = () => setShowFormDeuda(!showFormDeuda);
    const resetFormDeuda = () => {
        setNewDeuda({ acreedor: '', tipo: 'PRÉSTAMO', monto_total: '', fecha_vencimiento: '', notas: '' });
        setEditingDeudaId(null);
    };
    const handleCreateDeuda = async () => {
        if (!newDeuda.acreedor || !newDeuda.monto_total) return toast.error('Completa acreedor y monto');
        const [created] = await sql`
            INSERT INTO deudas (acreedor, tipo, monto_total, fecha_vencimiento, estado, notas)
            VALUES (${newDeuda.acreedor}, ${newDeuda.tipo || 'PRÉSTAMO'}, ${Number(newDeuda.monto_total)}, 
                    ${newDeuda.fecha_vencimiento || null}, 'PENDIENTE', ${newDeuda.notas || null})
            RETURNING *
        `;
        setRawDeudas(prev => [created, ...prev]);
        toast.success('Deuda registrada');
        setShowFormDeuda(false);
        resetFormDeuda();
    };

    const handleDeleteDeuda = async (id) => {
        if (!window.confirm('¿Eliminar deuda y su historial de pagos?')) return;
        await sql`DELETE FROM deuda_pagos WHERE deuda_id = ${id}`;
        await sql`DELETE FROM deudas WHERE id = ${id}`;
        setRawDeudas(prev => prev.filter(d => d.id !== id));
        toast.success('Eliminado');
    };

    return (
        <div className="bg-gray-100 min-h-screen p-4 md:p-6 font-sans">
            <Toaster position="top-right" />
            <div className="max-w-6xl mx-auto">
                {/* Header Compacto */}
                <div className="flex flex-col md:flex-row justify-between items-center mb-4 gap-3">
                    <div className="flex items-center gap-2 w-full md:w-auto">
                        <Link to="/inventario-home" className="text-gray-500 hover:text-gray-800 transition-colors">
                            <FaArrowLeft size={18} />
                        </Link>
                        <div>
                            <h1 className="text-xl md:text-2xl font-bold text-gray-800 tracking-tight">Gastos y Finanzas</h1>
                            <p className="text-xs text-gray-500">Gestión de compromisos y caja</p>
                        </div>
                    </div>

                    {/* Periodo selector */}
                    <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-lg shadow-sm border border-gray-200">
                        <FaCalendarAlt className="text-gray-400" />
                        <span className="text-xs font-semibold text-gray-600">Periodo:</span>
                        <input
                            type="month"
                            value={periodo}
                            onChange={(e) => setPeriodo(e.target.value)}
                            className="text-sm font-bold text-gray-800 border-none focus:ring-0 bg-transparent cursor-pointer p-0"
                        />
                    </div>
                </div>

                {/* Resumen superior */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                    <div className="bg-white p-3 rounded-lg shadow-sm border border-gray-100">
                        <p className="text-xs text-gray-500 uppercase font-bold tracking-wider">Fijos</p>
                        <h3 className="text-base font-bold text-gray-800 mt-1">S/ {totalFijos.toFixed(2)}</h3>
                    </div>
                    <div className="bg-white p-3 rounded-lg shadow-sm border border-gray-100">
                        <p className="text-xs text-gray-500 uppercase font-bold tracking-wider">Variables</p>
                        <h3 className="text-base font-bold text-gray-800 mt-1">S/ {totalVariables.toFixed(2)}</h3>
                    </div>
                    <div className="bg-white p-3 rounded-lg shadow-sm border border-gray-100">
                        <p className="text-xs text-gray-500 uppercase font-bold tracking-wider">Total</p>
                        <h3 className="text-base font-bold text-gray-800 mt-1">S/ {totalGastos.toFixed(2)}</h3>
                    </div>
                    <div className="bg-white p-3 rounded-lg shadow-sm border border-gray-100">
                        <p className="text-xs text-gray-500 uppercase font-bold tracking-wider">Pagado</p>
                        <h3 className="text-base font-bold text-amber-600 mt-1">S/ {totalPagado.toFixed(2)}</h3>
                    </div>
                </div>

                {/* Gasto del mes editable en tabla */}
                <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="bg-gray-50 border-b border-gray-100">
                                    <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Categoría</th>
                                    <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Descripción</th>
                                    <th className="px-3 py-2 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">Monto</th>
                                    <th className="px-3 py-2 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">Vence</th>
                                    <th className="px-3 py-2 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">Estado</th>
                                    <th className="px-3 py-2 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">Fecha pago</th>
                                    <th className="px-3 py-2 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider"></th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    <tr>
                                        <td colSpan={7} className="px-6 py-12 text-center text-gray-400 text-sm">Cargando...</td>
                                    </tr>
                                ) : (
                                    <>
                                        {gastos.map((g, i) => {
                                            const esFijo = g.tipo_gasto === 'FIJO';
                                            const clasesEstado = esFijo
                                                ? g.estado === 'PAGADO' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-600'
                                                : g.estado === 'PAGADO' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600';
                                            const clasesPago = esFijo
                                                ? g.fecha_pago ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-600'
                                                : '';

                                            return (
                                                <tr key={g.id_gasto} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                                                    <td className="px-3 py-2">
                                                        <div className="font-medium text-gray-900">{g.categoria}</div>
                                                        <div className="text-xs text-gray-400">{g.descripcion || ''}</div>
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <div className="text-sm text-gray-700">{g.descripcion || g.categoria}</div>
                                                    </td>
                                                    <td className="px-3 py-2 text-right">
                                                        <input
                                                            type="number"
                                                            value={g.monto}
                                                            onChange={(e) => handleEdit(g.id_gasto, 'monto', Number(e.target.value) || 0)}
                                                            className="w-full border border-gray-300 rounded-md py-1 px-2 text-xs focus:ring-blue-500 focus:border-blue-500"
                                                            step="100"
                                                        />
                                                    </td>
                                                    <td className="px-3 py-2 text-center">
                                                        <input
                                                            type="date"
                                                            value={g.fecha_vencimiento || ''}
                                                            onChange={(e) => handleEdit(g.id_gasto, 'fecha_vencimiento', e.target.value || null)}
                                                            className="w-full border border-gray-300 rounded-md py-1 px-2 text-xs focus-ring-blue-500 focus:border-blue-500"
                                                        />
                                                    </td>
                                                    <td className="px-3 py-2 text-center">
                                                        <select
                                                            onChange={(e) => handleEdit(g.id_gasto, 'estado', e.target.value)}
                                                            className="w-full border border-gray-300 rounded-md py-1 px-2 text-xs focus-ring-blue-500 focus:border-blue-500"
                                                        >
                                                            <option value="PENDIENTE" {g.estado === 'PENDIENTE' && !g.fecha_pago && 'selected'} >Pendiente</option>
                                                            <option value="PAGADO" {g.estado === 'PAGADO' && g.fecha_pago && 'selected'} >Pagado</option>
                                                        </select>
                                                    </td>
                                                    <td className="px-3 py-2 text-center">
                                                        {g.fecha_pago ? new Date(g.fecha_pago).toLocaleDateString() : '-'}
                                                    </td>
                                                    <td className="px-3 py-2 text-center">
                                                        <button
                                                            type="button"
                                                            onClick={() => setEditingId(g.id_gasto)}
                                                            className="text-blue-600 hover:text-blue-800 transition-colors text-xs p-1 rounded"
                                                        >
                                                            <FaEdit size={12} /> Editar
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDelete(g.id_gasto)}
                                                            className="text-red-600 hover:text-red-700 transition-colors text-xs p-1 rounded ml-1"
                                                        >
                                                            <FaTrash size={12} /> Borrar
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                        {showNewFijo && (
                                            <tr>
                                                <td colSpan={7} className="p-3 bg-blue-50 text-blue-700">
                                                    <input
                                                        type="text"
                                                        value={newFijo.nombre}
                                                        onChange={(e) => setNewFijo({ ...newFijo, nombre: e.target.value })}
                                                        className="w-full border border-blue-300 rounded-md py-1 px-2 text-sm focus-ring-blue-500 focus:border-blue-500"
                                                    /> Nombre
                                                    <input
                                                        type="number"
                                                        value={newFijo.monto}
                                                        onChange={(e) => setNewFijo({ ...newFijo, monto: e.target.value })}
                                                        className="w-full border border-blue-300 rounded-md py-1 px-2 text-sm focus-ring-blue-500 focus:border-blue-500 mt-1"
                                                        step="100"
                                                    /> S/
                                                    <select
                                                        value={newFijo.categoria}
                                                        onChange={(e) => setNewFijo({ ...newFijo, categoria: e.target.value })}
                                                        className="w-full border border-blue-300 rounded-md py-1 px-2 text-sm mt-1"
                                                    >
                                                        <option value="Alquiler">Alquiler</option>
                                                        <option value="Servicio">Servicio</option>
                                                        <option value="Préstamo">Préstamo</option>
                                                        <option value="Personal">Personal</option>
                                                        <option value="Otro">Otro</option>
                                                    </select>
                                                    <button
                                                        type="button"
                                                        onClick={handleAddFijo}
                                                        className="mt-2 w-full py-1.5 rounded-md text-sm font-medium bg-blue-600 text-white"
                                                    >
                                                        Guardar
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setShowNewFijo(false)}
                                                        className="mt-2 w-full py-1.5 rounded-md text-sm font-medium bg-gray-200 text-gray-600 hover:bg-gray-300"
                                                    >
                                                        Cancelar
                                                    </button>
                                                </td>
                                            </tr>
                                        )}
                                        {showNewVariable && (
                                            <tr>
                                                <td colSpan={7} className="p-3 bg-purple-50 text-purple-700">
                                                    <input
                                                        type="text"
                                                        value={newVariable.categoria}
                                                        onChange={(e) => setNewVariable({ ...newVariable, categoria: e.target.value })}
                                                        className="w-full border border-purple-300 rounded-md py-1 px-2 text-sm focus-ring-purple-500 focus:border-purple-500"
                                                    /> Categoría
                                                    <input
                                                        type="number"
                                                        value={newVariable.monto}
                                                        onChange={(e) => setNewVariable({ ...newVariable, monto: e.target.value })}
                                                        className="w-full border border-purple-300 rounded-md py-1 px-2 text-sm focus-ring-purple-500 focus:border-purple-500 mt-1"
                                                        step="100"
                                                    /> S/
                                                    <input
                                                        type="text"
                                                        value={newVariable.descripcion}
                                                        onChange={(e) => setNewVariable({ ...newVariable, descripcion: e.target.value })}
                                                        className="w-full border border-purple-300 rounded-md py-1 px-2 text-sm mt-1"
                                                    /> Descripción
                                                    <button
                                                        type="button"
                                                        onClick={handleAddVariable}
                                                        className="mt-2 w-full py-1.5 rounded-md text-sm font-medium bg-purple-600 text-white"
                                                    >
                                                        Guardar
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setShowNewVariable(false)}
                                                        className="mt-2 w-full py-1.5 rounded-md text-sm font-medium bg-gray-200 text-gray-600 hover:bg-gray-300"
                                                    >
                                                        Cancelar
                                                    </button>
                                                </td>
                                            </tr>
                                        )}
                                    </>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Acciones: agregar nuevos gastos */}
                <div className="bg-white p-3 rounded-lg shadow-sm border border-gray-100 mb-4">
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            onClick={() => setShowNewFijo(true)}
                            className="w-full py-1.5 rounded-md text-sm font-medium bg-blue-50 border border-blue-200 text-blue-600 hover:bg-blue-100 transition-colors"
                        >
                            <FaPlus size={12} /> Nuevo fijo
                        </button>
                        <button
                            onClick={() => setShowNewVariable(true)}
                            className="w-full py-1.5 rounded-md text-sm font-medium bg-purple-50 border border-purple-200 text-purple-600 hover:bg-purple-100 transition-colors"
                        >
                            <FaPlus size={12} /> Nueva variable
                        </button>
                    </div>
                </div>

                {/* Deudas por pagar */}
                <div className="bg-white rounded-lg shadow-sm border border-gray-100 mb-4">
                    <div className="px-4 py-3">
                        <h2 className="text-sm font-medium text-gray-700 mb-3">Deudas por pagar</h2>
                        {rawDeudas.length === 0 ? (
                            <p className="text-gray-500">No hay deudas registradas</p>
                        ) : (
                            <div className="space-y-2">
                                {rawDeudas.map((d) => {
                                    const saldo = Number(d.monto_total - d.monto_pagado);
                                    const vencida = d.fecha_vencimiento && new Date(d.fecha_vencimiento) < new Date();
                                    return (
                                        <div key={d.id} className="flex items-center justify-between p-2 rounded-md {saldo > 0 ? 'bg-red-50' : 'bg-green-50'}">
                                            <div className="flex items-center gap-2">
                                                <span className="font-medium text-gray-800">{d.acreedor}</span>
                                                <span className="text-xs text-gray-400">{d.tipo || ''}</span>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-xs text-gray-500">Total</p>
                                                <p className="text-lg font-bold text-red-600">{Number(d.monto_total).toFixed(2)}</p>
                                                <p className="text-xs text-gray-400">Abonado</p>
                                                <p className="text-lg font-bold text-amber-600">{Number(d.monto_pagado).toFixed(2)}</p>
                                            </div>
                                            <div className="text-right text-sm {vencida ? 'text-red-500' : 'text-green-500'}">
                                                <p className="font-bold">Saldo: S/ {saldo.toFixed(2)}</p>
                                                <p className="text-[10px] {vencida ? 'font-bold text-red-600' : ''}">{vencida ? 'VENCIDA' : 'Pendiente hasta ' + (d.fecha_vencimiento || '—')}</p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setAbonarDeuda({ deudaId: d.id, monto: '', metodo: '', nota: '' })}
                                                className="mt-1 text-blue-600 hover:text-blue-800 text-xs p-1 rounded"
                                            >
                                                <FaPlus size={10} /> Abonar
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>

                {/* Formulario agregar nueva deuda */}
                {showFormDeuda && (
                    <div className="bg-white p-4 rounded-lg shadow-sm mb-4 max-w-md">
                        <h3 className="text-sm font-bold text-gray-800 mb-3">Nueva deuda</h3>
                        <div className="grid grid-cols-2 gap-3 mb-3">
                            <div>
                                <label className="block text-xs text-gray-500 mb-1">Acreedor</label>
                                <input
                                    type="text"
                                    value={newDeuda.acreedor}
                                    onChange={(e) => setNewDeuda({ ...newDeuda, acreedor: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md py-1 px-2 text-sm focus:ring-blue-500 focus:border-blue-500"
                                />
                            </div>
                            <div>
                                <label className="block text-xs text-gray-500 mb-1">Tipo</label>
                                <select
                                    value={newDeuda.tipo}
                                    onChange={(e) => setNewDeuda({ ...newDeuda, tipo: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md py-1 px-2 text-sm focus:ring-blue-500 focus:border-blue-500"
                                >
                                    <option value="PRÉSTAMO">Préstamo</option>
                                    <option value="COMERCIAL">Comercial</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs text-gray-500 mb-1">Monto total</label>
                                <input
                                    type="number"
                                    value={newDeuda.monto_total}
                                    onChange={(e) => setNewDeuda({ ...newDeuda, monto_total: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md py-1 px-2 text-sm focus:ring-blue-500 focus:border-blue-500"
                                    step="100"
                                />
                            </div>
                            <div>
                                <label className="block text-xs text-gray-500 mb-1">Fecha vencimiento</label>
                                <input
                                    type="date"
                                    value={newDeuda.fecha_vencimiento}
                                    onChange={(e) => setNewDeuda({ ...newDeuda, fecha_vencimiento: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md py-1 px-2 text-sm focus:ring-blue-500 focus:border-blue-500"
                                />
                            </div>
                        </div>
                        <div className="mb-3">
                            <label className="block text-xs text-gray-500 mb-1">Notas</label>
                            <textarea
                                value={newDeuda.notas || ''}
                                onChange={(e) => setNewDeuda({ ...newDeuda, notas: e.target.value })}
                                className="w-full border border-gray-300 rounded-md py-1 px-2 text-sm focus:ring-blue-500 focus:border-blue-500 min-h-16"
                            ></textarea>
                        </div>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={handleCreateDeuda}
                                className="flex-1 py-1.5 rounded-md text-sm font-medium bg-blue-600 text-white"
                            >
                                Registrar
                            </button>
                            <button
                                type="button"
                                onClick={() => { setShowFormDeuda(false); resetFormDeuda(); }}
                                className="flex-1 py-1.5 rounded-md text-sm font-medium bg-gray-200 text-gray-600 hover:bg-gray-300"
                            >
                                Cancelar
                            </button>
                        </div>
                    </div>
                )}

                {/* Bloque abonar deuda */}
                {abonarDeuda.deudaId && (
                    <div className="bg-white p-3 rounded-lg shadow-sm mb-4 max-w-md">
                        <h3 className="text-sm font-medium text-gray-700 mb-2">Abonar a {rawDeudas.find(d => d.id === abonarDeuda.deudaId)?.acreedor || ''}</h3>
                        <p className="text-xs text-gray-500 mb-2">Saldo pendiente: S/ {Number(rawDeudas.find(d => d.id === abonarDeuda.deudaId)?.monto_total - rawDeudas.find(d => d.id === abonarDeuda.deudaId)?.monto_pagado || 0).toFixed(2)}</p>
                        <div className="grid grid-cols-2 gap-3 mb-3">
                            <div>
                                <label className="block text-xs text-gray-500 mb-1">Monto</label>
                                <input
                                    type="number"
                                    value={abonarDeuda.monto}
                                    onChange={(e) => setAbonarDeuda({ ...abonarDeuda, monto: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md py-1 px-2 text-sm focus:ring-blue-500 focus:border-blue-500"
                                    step="100"
                                />
                            </div>
                            <div>
                                <label className="block text-xs text-gray-500 mb-1">Método</label>
                                <select
                                    value={abonarDeuda.metodo}
                                    onChange={(e) => setAbonarDeuda({ ...abonarDeuda, metodo: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md py-1 px-2 text-sm focus:ring-blue-500 focus:border-blue-500"
                                >
                                    <option value="Efectivo">Efectivo</option>
                                    <option value="Transferencia">Transferencia</option>
                                </select>
                            </div>
                        </div>
                        <textarea
                            value={abonarDeuda.nota || ''}
                            onChange={(e) => setAbonarDeuda({ ...abonarDeuda, nota: e.target.value })}
                            className="w-full border border-gray-300 rounded-md py-1 px-2 text-sm focus:ring-blue-500 focus:border-blue-500 min-h-16"
                            placeholder="Nota del abono"
                        ></textarea>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={handleAbonar}
                                className="flex-1 py-1.5 rounded-md text-sm font-medium bg-green-600 text-white"
                            >
                                Registrar abono
                            </button>
                            <button
                                type="button"
                                onClick={() => setAbonarDeuda({ ...abonarDeuda, deudaId: null, monto: '', metodo: '', nota: '' })}
                                className="flex-1 py-1.5 rounded-md text-sm font-medium bg-gray-200 text-gray-600 hover:bg-gray-300"
                            >
                                Cancelar
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Gastos;
