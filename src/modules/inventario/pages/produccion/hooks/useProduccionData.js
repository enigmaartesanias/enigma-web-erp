import { useCallback, useEffect, useState } from 'react';
import { produccionDB } from '../../../../../utils/produccionNeonClient';
import { materialesDB } from '../../../../../utils/materialesNeonClient';
import { tiposProductoDB } from '../../../../../utils/tiposProductoDB';
import { dashboardDB } from '../../../../../utils/dashboardNeonClient';

const ESTADISTICAS_INICIALES = {
    total_registros: 0,
    pendientes: 0,
    en_proceso: 0,
    terminados: 0
};

export const useProduccionData = () => {
    const [produccion, setProduccion] = useState([]);
    const [pedidosPendientes, setPedidosPendientes] = useState([]);
    const [pedidosPendientesLoaded, setPedidosPendientesLoaded] = useState(false);
    const [stats, setStats] = useState(ESTADISTICAS_INICIALES);
    const [tiposProducto, setTiposProducto] = useState([]);
    const [metalesDisponibles, setMetalesDisponibles] = useState([]);
    const [piezasMes, setPiezasMes] = useState(1);

    const fetchProduccion = useCallback(async () => {
        try {
            const data = await produccionDB.getAll();
            setProduccion(data || []);
        } catch (error) { console.error('Error produccion:', error); }
    }, []);

    const fetchPedidosPendientes = useCallback(async () => {
        try {
            const data = await produccionDB.getPedidosPendientes();
            setPedidosPendientes(data || []);
            setPedidosPendientesLoaded(true);
        } catch (error) { console.error('Error pedidos:', error); }
    }, []);

    const fetchStats = useCallback(async () => {
        try {
            const data = await produccionDB.getStats();
            setStats(data);
        } catch (error) { console.error('Error stats:', error); }
    }, []);

    const fetchTiposYMateriales = useCallback(async () => {
        try {
            const productos = await tiposProductoDB.getAll();
            setTiposProducto(productos || []);
        } catch (error) { console.error('Error tipos:', error); }
    }, []);

    const fetchMetales = useCallback(async () => {
        try {
            const data = await materialesDB.getMetales();
            setMetalesDisponibles(data || []);
        } catch (error) { console.error('Error metales:', error); }
    }, []);

    const fetchPiezasMes = useCallback(async () => {
        try {
            const data = await dashboardDB.getPiezasMes();
            setPiezasMes(data);
        } catch (error) { console.error('Error piezas mes:', error); }
    }, []);

    const refrescar = useCallback(async () => {
        await Promise.all([
            fetchProduccion(),
            fetchPedidosPendientes(),
            fetchStats(),
            fetchTiposYMateriales(),
            fetchMetales(),
            fetchPiezasMes()
        ]);
    }, [
        fetchProduccion,
        fetchPedidosPendientes,
        fetchStats,
        fetchTiposYMateriales,
        fetchMetales,
        fetchPiezasMes
    ]);

    useEffect(() => {
        refrescar();
    }, [refrescar]);

    return {
        produccion,
        pedidosPendientes,
        pedidosPendientesLoaded,
        stats,
        tiposProducto,
        metalesDisponibles,
        piezasMes,
        refrescar
    };
};
