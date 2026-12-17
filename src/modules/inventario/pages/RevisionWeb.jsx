import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    FaArrowLeft, FaGlobe, FaSyncAlt, FaLink, FaExclamationTriangle,
    FaBoxOpen, FaCheck, FaSpinner, FaClipboardCheck
} from 'react-icons/fa';
import toast, { Toaster } from 'react-hot-toast';
import { productosExternosDB } from '../../../utils/productosExternosNeonClient';
import { produccionDB } from '../../../utils/produccionNeonClient';
import {
    getWebProductos, enviarProductoAWeb, sincronizarStockSeguro,
    importarWebLote, resumirImportacionWeb, desvincularWeb
} from '../../../utils/webSyncClient';
import { esCanalWeb, etiquetaCanal } from '../../../utils/canalesVenta';

const norm = (value) => String(value || '').trim().toUpperCase();

const Section = ({ title, hint, count, tone = 'gray', children }) => {
    const tones = {
        amber: 'border-amber-200 bg-amber-50 text-amber-800',
        sky: 'border-sky-200 bg-sky-50 text-sky-800',
        rose: 'border-rose-200 bg-rose-50 text-rose-800',
        emerald: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        gray: 'border-gray-200 bg-white text-gray-800',
    };
    return (
        <section className={`rounded-xl border ${tones[tone]} shadow-sm overflow-hidden`}>
            <header className="px-4 py-3 border-b border-black/5 flex items-start justify-between gap-3">
                <div>
                    <h2 className="text-sm font-bold">{title}</h2>
                    {hint && <p className="text-[11px] opacity-80 mt-0.5">{hint}</p>}
                </div>
                <span className="text-[11px] font-bold bg-white/70 border border-black/10 rounded-full px-2.5 py-1 whitespace-nowrap">
                    {count}
                </span>
            </header>
            {children}
        </section>
    );
};

const Empty = ({ text }) => (
    <div className="px-4 py-5 text-[11px] text-gray-400 flex items-center gap-2">
        <FaCheck className="text-emerald-500" /> {text}
    </div>
);

export default function RevisionWeb() {
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [erp, setErp] = useState([]);
    const [web, setWeb] = useState([]);
    const [produccion, setProduccion] = useState([]);
    const [busy, setBusy] = useState('');
    const [bulkPreview, setBulkPreview] = useState(false);

    const cargar = useCallback(async () => {
        setRefreshing(true);
        try {
            const [erpRows, webRows, prodRows] = await Promise.all([
                productosExternosDB.getAll(),
                getWebProductos(),
                produccionDB.getAll(),
            ]);
            setErp(erpRows || []);
            setWeb(webRows || []);
            setProduccion(prodRows || []);
        } catch (error) {
            console.error(error);
            toast.error('No se pudo cargar la revisión: ' + (error.message || 'error'));
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => { cargar(); }, [cargar]);

    const { webPorCodigo, erpPorCodigo, sinVincular, diferencias, huerfanos } = useMemo(() => {
        const webPorCodigo = new Map();
        const erpPorCodigo = new Map();
        for (const row of web) {
            const code = norm(row.codigo_produccion);
            if (code) webPorCodigo.set(code, row);
        }
        for (const row of erp) {
            erpPorCodigo.set(norm(row.codigo_usuario), row);
        }

        const sinVincular = web.filter((r) => !norm(r.codigo_produccion));

        const diferencias = [];
        const huerfanos = [];
        for (const [code, row] of webPorCodigo.entries()) {
            const erpRow = erpPorCodigo.get(code);
            if (!erpRow) {
                huerfanos.push(row);
                continue;
            }
            const webQty = Number(row.stock_quantity) || 0;
            const erpQty = Number(erpRow.stock_actual) || 0;
            if (webQty !== erpQty) {
                diferencias.push({ web: row, erp: erpRow, webQty, erpQty });
            }
        }
        return { webPorCodigo, erpPorCodigo, sinVincular, diferencias, huerfanos };
    }, [erp, web]);

    const erpSinWeb = useMemo(
        () => erp.filter((p) => esCanalWeb(p.canal_venta) && !webPorCodigo.has(norm(p.codigo_usuario))),
        [erp, webPorCodigo]
    );

    const historicas = useMemo(
        () => produccion.filter(
            (p) => p.estado_produccion === 'terminado'
                && p.transferido_inventario !== true
                && p.tipo_produccion === 'STOCK'
        ),
        [produccion]
    );

    const resumen = useMemo(() => resumirImportacionWeb(sinVincular), [sinVincular]);

    const run = async (key, fn, successMessage) => {
        setBusy(key);
        try {
            await fn();
            toast.success(successMessage);
            await cargar();
        } catch (error) {
            console.error(error);
            toast.error('Error: ' + (error.message || 'desconocido'), { duration: 5000 });
        } finally {
            setBusy('');
        }
    };

    const importarTodo = async () => {
        setBulkPreview(false);
        await run(
            'bulk',
            () => importarWebLote(sinVincular),
            `${sinVincular.length} piezas importadas y vinculadas.`
        );
    };

    const desvincular = (row) => desvincularWeb(row.id);

    if (loading) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center text-sm text-gray-500">
                <FaSpinner className="animate-spin mr-2" /> Comparando ERP y web...
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50 pb-12">
            <Toaster position="top-right" />

            <div className="bg-white border-b sticky top-0 z-10">
                <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
                    <Link to="/inventario" className="flex items-center gap-2 text-gray-600 text-sm font-semibold">
                        <FaArrowLeft size={13} /> Inventario
                    </Link>
                    <div className="text-right">
                        <h1 className="text-sm font-bold text-gray-900 leading-tight flex items-center gap-1.5 justify-end">
                            <FaClipboardCheck className="text-teal-600" /> Revisión Web vs Inventario
                        </h1>
                        <p className="text-[10px] text-gray-400">Solo lectura · el ERP es la fuente de verdad</p>
                    </div>
                    <button
                        onClick={cargar}
                        disabled={refreshing}
                        className="p-2 rounded-lg border border-gray-200 text-gray-500 hover:text-gray-800 disabled:opacity-40"
                        title="Actualizar"
                    >
                        <FaSyncAlt className={refreshing ? 'animate-spin' : ''} size={13} />
                    </button>
                </div>
            </div>

            <main className="max-w-5xl mx-auto px-4 py-5 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                        { label: 'ERP sin web', value: erpSinWeb.length, tone: 'text-amber-700' },
                        { label: 'Web sin vínculo', value: sinVincular.length, tone: 'text-sky-700' },
                        { label: 'Diferencias', value: diferencias.length, tone: 'text-rose-700' },
                        { label: 'Códigos huérfanos', value: huerfanos.length, tone: 'text-gray-700' },
                    ].map((card) => (
                        <div key={card.label} className="bg-white border border-gray-100 rounded-xl px-3 py-3 shadow-sm">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">{card.label}</p>
                            <p className={`text-2xl font-black ${card.tone}`}>{card.value}</p>
                        </div>
                    ))}
                </div>

                <Section
                    title="1. Piezas del ERP que aún no están en la web"
                    hint="Marcadas “Solo Web” o “Web + WhatsApp”. Enviar crea un borrador sin foto ni precio público."
                    count={erpSinWeb.length}
                    tone="amber"
                >
                    {erpSinWeb.length === 0 ? <Empty text="Todo lo que va a la web ya fue enviado." /> : (
                        <div className="divide-y divide-black/5">
                            {erpSinWeb.map((p) => (
                                <div key={p.id} className="px-4 py-2.5 flex items-center gap-3 text-xs">
                                    <FaBoxOpen className="text-amber-500 flex-shrink-0" />
                                    <div className="min-w-0 flex-1">
                                        <p className="font-semibold text-gray-800 truncate">{p.nombre}</p>
                                        <p className="text-[10px] text-gray-500 font-mono">
                                            {p.codigo_usuario} · {etiquetaCanal(p.canal_venta)} · stock {p.stock_actual}
                                        </p>
                                    </div>
                                    <button
                                        onClick={() => run(`send-${p.id}`, () => enviarProductoAWeb(p, { estado: 'borrador' }), `${p.codigo_usuario} enviado como borrador.`)}
                                        disabled={busy === `send-${p.id}`}
                                        className="px-2.5 py-1.5 bg-amber-600 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 disabled:opacity-50"
                                    >
                                        {busy === `send-${p.id}` ? <FaSpinner className="animate-spin" /> : <FaGlobe size={9} />} Enviar
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </Section>

                <Section
                    title="2. Piezas de la web sin código de inventario"
                    hint="Piezas históricas. Al importar se crean con su cantidad actual y canal “Web + WhatsApp”. No se tocan fotos ni precios."
                    count={sinVincular.length}
                    tone="sky"
                >
                    {sinVincular.length === 0 ? <Empty text="Todas las piezas web están vinculadas." /> : (
                        <>
                            <div className="px-4 py-3 bg-white/60 border-b border-black/5 flex flex-wrap items-center justify-between gap-2">
                                <div className="text-[11px] text-sky-900">
                                    <strong>{resumen.total}</strong> por importar ·{' '}
                                    <strong>{resumen.conStock}</strong> con stock real ·{' '}
                                    <strong>{resumen.unidades}</strong> unidades en total
                                    {resumen.yaVinculados > 0 ? ` · ${resumen.yaVinculados} ya vinculadas` : ''}
                                </div>
                                <button
                                    onClick={() => setBulkPreview(true)}
                                    disabled={busy === 'bulk'}
                                    className="px-3 py-1.5 bg-sky-700 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 disabled:opacity-50"
                                >
                                    {busy === 'bulk' ? <FaSpinner className="animate-spin" /> : <FaLink size={9} />} Importar todas
                                </button>
                            </div>
                            <div className="divide-y divide-black/5 max-h-72 overflow-y-auto">
                                {sinVincular.map((row) => (
                                    <div key={row.id} className="px-4 py-2 flex items-center gap-3 text-xs">
                                        <FaGlobe className="text-sky-500 flex-shrink-0" />
                                        <div className="min-w-0 flex-1">
                                            <p className="font-semibold text-gray-800 truncate">{row.titulo}</p>
                                            <p className="text-[10px] text-gray-500">
                                                id {row.id} · stock {Number(row.stock_quantity) || 0} · {row.categorias?.nombre || 'sin categoría'}
                                            </p>
                                        </div>
                                        <button
                                            onClick={() => run(`link-${row.id}`, () => importarWebLote([row]), `“${row.titulo}” vinculada.`)}
                                            disabled={busy === `link-${row.id}`}
                                            className="px-2.5 py-1.5 border border-sky-300 text-sky-800 rounded-lg text-[10px] font-bold flex items-center gap-1 disabled:opacity-50"
                                        >
                                            {busy === `link-${row.id}` ? <FaSpinner className="animate-spin" /> : <FaLink size={9} />} Vincular
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}
                </Section>

                <Section
                    title="3. Diferencias de cantidad"
                    hint="Mismo código en ambos lados pero distinta cantidad. Resincronizar copia la cantidad del ERP hacia la web."
                    count={diferencias.length}
                    tone="rose"
                >
                    {diferencias.length === 0 ? <Empty text="Cantidades coinciden." /> : (
                        <div className="divide-y divide-black/5 max-h-72 overflow-y-auto">
                            {diferencias.map(({ web: row, erp: p, webQty, erpQty }) => (
                                <div key={row.id} className="px-4 py-2.5 flex items-center gap-3 text-xs">
                                    <FaExclamationTriangle className="text-rose-500 flex-shrink-0" />
                                    <div className="min-w-0 flex-1">
                                        <p className="font-semibold text-gray-800 truncate">{p.nombre}</p>
                                        <p className="text-[10px] text-gray-500 font-mono">
                                            {p.codigo_usuario} · ERP {erpQty} · web {webQty}
                                        </p>
                                    </div>
                                    <button
                                        onClick={() => run(`sync-${p.id}`, () => sincronizarStockSeguro(p.codigo_usuario), `Cantidad de ${p.codigo_usuario} resincronizada.`)}
                                        disabled={busy === `sync-${p.id}`}
                                        className="px-2.5 py-1.5 bg-rose-600 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 disabled:opacity-50"
                                    >
                                        {busy === `sync-${p.id}` ? <FaSpinner className="animate-spin" /> : <FaSyncAlt size={9} />} Resincronizar
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </Section>

                <Section
                    title="4. Web con código que no existe en el ERP"
                    hint="El código fue borrado o cambiado en el ERP. Desvincular permite reimportarlo correctamente."
                    count={huerfanos.length}
                    tone="gray"
                >
                    {huerfanos.length === 0 ? <Empty text="No hay códigos huérfanos." /> : (
                        <div className="divide-y divide-black/5 max-h-60 overflow-y-auto">
                            {huerfanos.map((row) => (
                                <div key={row.id} className="px-4 py-2.5 flex items-center gap-3 text-xs">
                                    <FaExclamationTriangle className="text-gray-400 flex-shrink-0" />
                                    <div className="min-w-0 flex-1">
                                        <p className="font-semibold text-gray-800 truncate">{row.titulo}</p>
                                        <p className="text-[10px] text-gray-500 font-mono">{row.codigo_produccion}</p>
                                    </div>
                                    <button
                                        onClick={() => run(`unlink-${row.id}`, () => desvincular(row), 'Vínculo eliminado. Ya aparece en la sección 2.')}
                                        disabled={busy === `unlink-${row.id}`}
                                        className="px-2.5 py-1.5 border border-gray-300 text-gray-700 rounded-lg text-[10px] font-bold flex items-center gap-1 disabled:opacity-50"
                                    >
                                        {busy === `unlink-${row.id}` ? <FaSpinner className="animate-spin" /> : <FaLink size={9} />} Desvincular
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </Section>

                <Section
                    title="5. Producciones terminadas sin inventario"
                    hint="Histórico anterior a la automatización. Revisar y, si corresponde, ingresar al stock desde Producción."
                    count={historicas.length}
                    tone="gray"
                >
                    {historicas.length === 0 ? <Empty text="No hay producciones pendientes de ingreso." /> : (
                        <div className="divide-y divide-black/5 max-h-80 overflow-y-auto">
                            {historicas.map((p) => (
                                <div key={p.id_produccion} className="px-4 py-2 flex items-center gap-3 text-xs">
                                    <FaBoxOpen className="text-gray-400 flex-shrink-0" />
                                    <div className="min-w-0 flex-1">
                                        <p className="font-semibold text-gray-800 truncate">{p.nombre_producto}</p>
                                        <p className="text-[10px] text-gray-500">
                                            PR-{String(p.id_produccion).padStart(4, '0')} · {p.cantidad} unid. · {p.metal} · {p.fecha_produccion || 'sin fecha'}
                                        </p>
                                    </div>
                                    <Link
                                        to="/produccion"
                                        className="px-2.5 py-1.5 border border-gray-300 text-gray-700 rounded-lg text-[10px] font-bold whitespace-nowrap"
                                    >
                                        Ir a Producción
                                    </Link>
                                </div>
                            ))}
                        </div>
                    )}
                </Section>

                <p className="text-[10px] text-gray-400 text-center leading-relaxed px-6">
                    Esta pantalla no modifica fotos, precios ni el catálogo. Solo envía piezas, crea vínculos
                    de código y empuja cantidades desde el ERP hacia la web.
                </p>
            </main>

            {bulkPreview && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
                        <div className="px-5 py-4 border-b bg-sky-50">
                            <h3 className="text-sm font-bold text-sky-900">Confirmar importación masiva</h3>
                            <p className="text-[11px] text-sky-700 mt-1">Revisa el resumen antes de ejecutar. Esta acción no se puede deshacer.</p>
                        </div>
                        <div className="p-5 space-y-3 text-xs">
                            <div className="grid grid-cols-3 gap-2">
                                <div className="bg-gray-50 rounded-lg p-2 text-center">
                                    <p className="text-[9px] text-gray-400 uppercase font-bold">Piezas</p>
                                    <p className="text-lg font-black text-gray-800">{resumen.total}</p>
                                </div>
                                <div className="bg-gray-50 rounded-lg p-2 text-center">
                                    <p className="text-[9px] text-gray-400 uppercase font-bold">Con stock</p>
                                    <p className="text-lg font-black text-gray-800">{resumen.conStock}</p>
                                </div>
                                <div className="bg-gray-50 rounded-lg p-2 text-center">
                                    <p className="text-[9px] text-gray-400 uppercase font-bold">Unidades</p>
                                    <p className="text-lg font-black text-gray-800">{resumen.unidades}</p>
                                </div>
                            </div>
                            <ul className="text-[11px] text-gray-500 space-y-1 list-disc pl-4">
                                <li>Se crea una pieza de inventario por cada fila sin código.</li>
                                <li>Cantidad = la que hoy muestra la web; las demás quedan en 0.</li>
                                <li>Canal: “Web + WhatsApp”. Precio tomado de la web.</li>
                                <li>No se modifican fotos, precios ni categorías del catálogo.</li>
                            </ul>
                        </div>
                        <div className="px-5 py-3 bg-gray-50 border-t flex justify-end gap-2">
                            <button
                                onClick={() => setBulkPreview(false)}
                                className="px-3 py-2 text-xs font-semibold text-gray-600 rounded-lg hover:bg-gray-200"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={importarTodo}
                                className="px-4 py-2 bg-sky-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
                            >
                                <FaLink size={10} /> Importar {resumen.total} piezas
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
