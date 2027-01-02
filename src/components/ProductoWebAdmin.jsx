import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import { useAuth } from '../contexts/AuthContext';
import ImageUploader from './ImageUploader';
import { getSupabaseThumbUrl } from '../utils/imageUrl';
import { formatearTitulo } from '../utils/formatTitulo';
import { generateSlug } from '../utils';
import {
    getWebProductos,
    actualizarEstadoVinculo,
    asegurarRelacionMaterial,
    actualizarPrecioErpDesdeWeb
} from '../utils/webSyncClient';
import { esPiezaEnFlujo, esPendienteCompletar } from '../utils/estadoPieza';
import {
    FaArrowLeft,
    FaCheck,
    FaChevronDown,
    FaChevronUp,
    FaEdit,
    FaLock,
    FaPlus
} from 'react-icons/fa';

const inputClass = 'w-full text-base sm:text-sm bg-stone-50 border border-stone-300 rounded-lg px-3 py-3 text-stone-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-400 transition-colors';

const PASOS = [
    { n: 1, label: 'Datos' },
    { n: 2, label: 'Fotos' },
    { n: 3, label: 'Precio y publicación' }
];

const IMAGENES = [
    { field: 'imagen_principal_url', label: 'Foto principal' },
    { field: 'imagen2_url', label: 'Vista secundaria' },
    { field: 'imagen3_url', label: 'Detalle cercano' }
];

const DRAFT_PREFIX = 'enigma_web_admin_draft_v1:';
const LAST_OPEN_KEY = 'enigma_web_admin_last_v1';
const draftKey = (esNuevo, id) => `${DRAFT_PREFIX}${esNuevo ? 'nuevo' : id}`;

const crearFormInicial = () => ({
    categoria_id: '',
    material_id: '',
    titulo: '',
    descripcion: '',
    imagen_principal_url: '',
    imagen2_url: '',
    imagen3_url: '',
    precio: '',
    price_offer: '',
    is_novedoso: false,
    visible_web: true,
    en_portafolio: false,
    stock_quantity: 0
});

const leerDraft = (key) => {
    try {
        const raw = sessionStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || !parsed.form || typeof parsed.form !== 'object') return null;
        return parsed;
    } catch {
        return null;
    }
};

const guardarDraft = (key, value) => {
    try {
        sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Sin sessionStorage disponible: el formulario sigue funcionando en memoria.
    }
};

const borrarDraft = (key) => {
    try {
        sessionStorage.removeItem(key);
    } catch {
        // Nada que limpiar.
    }
};

const leerUltimoAbierto = () => {
    try {
        return sessionStorage.getItem(LAST_OPEN_KEY);
    } catch {
        return null;
    }
};

const guardarUltimoAbierto = (valor) => {
    try {
        sessionStorage.setItem(LAST_OPEN_KEY, valor);
    } catch {
        // Sin sessionStorage disponible.
    }
};

const borrarUltimoAbierto = () => {
    try {
        sessionStorage.removeItem(LAST_OPEN_KEY);
    } catch {
        // Nada que limpiar.
    }
};

const datosPaso1Ok = (f) => Boolean(f && f.categoria_id && f.material_id && String(f.titulo || '').trim());

const formDesdeProducto = (p, materiales) => {
    const matRel = p.producto_material?.[0]?.material_id;
    const matTexto = materiales.find(
        m => m.nombre?.trim().toUpperCase() === String(p.material || '').trim().toUpperCase()
    )?.id;
    // Una pieza que llega del flujo de producción está pendiente de publicar:
    // al completar fotos y precio se publica salvo que el operador desmarque la casilla.
    const pendienteFlujo = esPiezaEnFlujo(p);
    const visibleWeb = pendienteFlujo
        ? true
        : (p.activo !== false && (p.estado_publicacion ? p.estado_publicacion !== 'borrador' : true));

    return {
        categoria_id: p.categoria_id || '',
        material_id: matRel || matTexto || '',
        titulo: p.titulo || '',
        descripcion: p.descripcion || '',
        imagen_principal_url: p.imagen_principal_url || '',
        imagen2_url: p.imagen2_url || '',
        imagen3_url: p.imagen3_url || '',
        precio: p.precio_local ?? p.precio ?? '',
        price_offer: p.price_offer ?? '',
        is_novedoso: Boolean(p.is_novedoso),
        visible_web: visibleWeb,
        en_portafolio: Boolean(p.en_portafolio),
        stock_quantity: p.stock_quantity ?? 0
    };
};

const ordenarRecientes = (a, b) => {
    const porFecha = new Date(b.created_at || 0) - new Date(a.created_at || 0);
    return porFecha !== 0 ? porFecha : (b.id || 0) - (a.id || 0);
};

const ProductoWebAdmin = () => {
    const { user } = useAuth();
    const userId = user?.id;
    const [searchParams, setSearchParams] = useSearchParams();
    const modoFlujo = searchParams.get('flujo') === '1';

    const [productos, setProductos] = useState([]);
    const [categorias, setCategorias] = useState([]);
    const [materiales, setMateriales] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const [resultado, setResultado] = useState(null);
    const [selectedId, setSelectedId] = useState('');
    const [esNuevo, setEsNuevo] = useState(false);
    const [form, setForm] = useState(null);
    const [baseSnapshot, setBaseSnapshot] = useState('');
    const [step, setStep] = useState(1);
    const [showPendientes, setShowPendientes] = useState(false);
    const [search, setSearch] = useState('');
    const [filterMaterial, setFilterMaterial] = useState('');
    const [verTodoCatalogo, setVerTodoCatalogo] = useState(false);
    const [showLista, setShowLista] = useState(true);
    const [bloqueoPaso, setBloqueoPaso] = useState(false);

    const bloqueoRef = useRef(false);
    const savingRef = useRef(false);
    const autoAbiertoRef = useRef('');
    const restauradoRef = useRef(false);
    const pasoTimeoutRef = useRef(null);

    const cargarTodo = async ({ silent = false } = {}) => {
        if (!silent) setLoading(true);
        try {
            const [rows, cats, mats] = await Promise.all([
                getWebProductos(),
                supabase.from('categorias').select('*'),
                supabase.from('materiales').select('*')
            ]);
            if (cats.error) throw cats.error;
            if (mats.error) throw mats.error;
            setProductos(rows || []);
            setCategorias(cats.data || []);
            setMateriales(mats.data || []);
            setError(null);
            return rows || [];
        } catch (err) {
            console.error(err);
            if (!silent) setError('No se pudieron cargar las piezas.');
            return null;
        } finally {
            if (!silent) setLoading(false);
        }
    };

    useEffect(() => {
        if (!userId) return;
        // Se recarga solo cuando cambia el usuario real, no en cada refresco de sesión.
        cargarTodo();
    }, [userId]);

    useEffect(() => () => {
        if (pasoTimeoutRef.current) clearTimeout(pasoTimeoutRef.current);
    }, []);

    useEffect(() => {
        setVerTodoCatalogo(false);
        setShowLista(true);
        autoAbiertoRef.current = '';
    }, [modoFlujo]);

    const pendientes = useMemo(() => productos.filter(esPendienteCompletar), [productos]);
    const piezasEnFlujo = useMemo(() => productos.filter(esPiezaEnFlujo).sort(ordenarRecientes), [productos]);

    const selected = esNuevo ? null : (productos.find(p => String(p.id) === String(selectedId)) || null);
    const esStock = !esNuevo && selected?.is_ready_to_ship === true;
    const esVinculado = !esNuevo && Boolean(selected?.codigo_produccion);

    const catalogoBase = useMemo(() => {
        if (modoFlujo && !verTodoCatalogo) return piezasEnFlujo;
        return productos;
    }, [modoFlujo, verTodoCatalogo, piezasEnFlujo, productos]);

    const productosSelector = useMemo(() => {
        if (!(modoFlujo && !verTodoCatalogo)) return productos;
        if (selected && !catalogoBase.some(p => String(p.id) === String(selected.id))) {
            return [...catalogoBase, selected];
        }
        return catalogoBase;
    }, [modoFlujo, verTodoCatalogo, productos, catalogoBase, selected]);

    const selectorGrupos = useMemo(() => {
        if (modoFlujo && !verTodoCatalogo) {
            return [{ key: 'flujo', label: `Por publicar (${productosSelector.length})`, items: productosSelector }];
        }
        const pend = productosSelector.filter(esPendienteCompletar);
        const stock = productosSelector.filter(p => p.is_ready_to_ship === true);
        const port = productosSelector.filter(p => p.is_ready_to_ship !== true);
        return [
            { key: 'pendientes', label: `Pendientes (${pend.length})`, items: pend },
            { key: 'stock', label: `En stock (${stock.length})`, items: stock },
            { key: 'portafolio', label: `Solo portafolio (${port.length})`, items: port }
        ];
    }, [modoFlujo, verTodoCatalogo, productosSelector]);

    const visiblesLista = useMemo(() => {
        const q = search.trim().toLowerCase();
        const matNombre = (materiales.find(m => String(m.id) === String(filterMaterial))?.nombre || '')
            .trim()
            .toUpperCase();
        return [...catalogoBase]
            .filter(p => {
                if (q) {
                    const coincide = (p.titulo || '').toLowerCase().includes(q) ||
                        (p.slug || '').toLowerCase().includes(q) ||
                        (p.codigo_produccion || '').toLowerCase().includes(q);
                    if (!coincide) return false;
                }
                if (filterMaterial) {
                    const porRelacion = p.producto_material?.some(
                        pm => String(pm.material_id) === String(filterMaterial)
                    );
                    const porTexto = matNombre && String(p.material || '').trim().toUpperCase() === matNombre;
                    if (!porRelacion && !porTexto) return false;
                }
                return true;
            })
            .sort(ordenarRecientes);
    }, [catalogoBase, search, filterMaterial, materiales]);

    const materialSeleccionado = form
        ? materiales.find(m => String(m.id) === String(form.material_id))
        : null;

    const faltanDatos = [];
    if (form) {
        if (!form.categoria_id) faltanDatos.push('Categoría');
        if (!form.material_id) faltanDatos.push('Material');
        if (!form.titulo?.trim()) faltanDatos.push('Título');
    }
    const paso1Ok = Boolean(form) && faltanDatos.length === 0;
    const paso2Ok = Boolean(form?.imagen_principal_url?.trim());
    const requierePrecio = esStock && Boolean(form?.visible_web);
    const precioNum = parseFloat(form?.precio);
    const ofertaNum = parseFloat(form?.price_offer);
    const paso3Ok = Boolean(form) && (!requierePrecio || Number(precioNum) > 0 || Number(ofertaNum) > 0);

    const pasoOk = (n) => (n === 1 ? paso1Ok : n === 2 ? paso2Ok : paso3Ok);
    const pasoDesbloqueado = (n) => n === 1 || (n === 2 ? paso1Ok : paso1Ok && paso2Ok);
    const faltanActuales = step === 1
        ? faltanDatos
        : step === 2
            ? (paso2Ok ? [] : ['Foto principal'])
            : (paso3Ok ? [] : ['Precio mayor a 0']);

    const hayCambios = Boolean(form) && JSON.stringify(form) !== baseSnapshot;

    const liberarBloqueoPaso = () => {
        if (pasoTimeoutRef.current) clearTimeout(pasoTimeoutRef.current);
        bloqueoRef.current = false;
        setBloqueoPaso(false);
    };

    const bloquearBotonUnMomento = () => {
        bloqueoRef.current = true;
        setBloqueoPaso(true);
        if (pasoTimeoutRef.current) clearTimeout(pasoTimeoutRef.current);
        pasoTimeoutRef.current = setTimeout(() => {
            bloqueoRef.current = false;
            setBloqueoPaso(false);
        }, 400);
    };

    const limpiarFormulario = () => {
        if (form) borrarDraft(draftKey(esNuevo, selectedId));
        borrarUltimoAbierto();
        setSelectedId('');
        setEsNuevo(false);
        setForm(null);
        setBaseSnapshot('');
        setStep(1);
        setError(null);
        liberarBloqueoPaso();
    };

    const cancelarEdicion = () => {
        if (hayCambios) {
            const descartar = window.confirm('Tienes cambios sin guardar. ¿Quieres descartarlos?');
            if (!descartar) return;
        }
        limpiarFormulario();
    };

    const abrirPieza = (p, { forzarPasoInicial = false } = {}) => {
        const nuevoForm = formDesdeProducto(p, materiales);
        const base = JSON.stringify(nuevoForm);
        const draft = leerDraft(draftKey(false, p.id));

        setEsNuevo(false);
        setSelectedId(p.id);
        setError(null);
        setResultado(null);
        liberarBloqueoPaso();

        if (draft?.form) {
            const formRestaurado = { ...nuevoForm, ...draft.form };
            setForm(formRestaurado);
            setBaseSnapshot(typeof draft.baseSnapshot === 'string' ? draft.baseSnapshot : base);
            setStep([1, 2, 3].includes(Number(draft.step)) ? Number(draft.step) : 1);
        } else {
            setForm(nuevoForm);
            setBaseSnapshot(base);
            setStep(forzarPasoInicial && datosPaso1Ok(nuevoForm) ? 2 : 1);
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const seleccionar = (id, opts = {}) => {
        if (!id) {
            cancelarEdicion();
            return;
        }
        const p = productos.find(x => String(x.id) === String(id));
        if (!p) {
            cancelarEdicion();
            return;
        }
        // Tocar la pieza que ya está abierta no debe reconstruir ni resetear el formulario.
        if (!esNuevo && String(selectedId) === String(p.id) && !opts.forzarPasoInicial) return;

        if (hayCambios) {
            const descartar = window.confirm('Tienes cambios sin guardar en esta pieza. ¿Quieres descartarlos?');
            if (!descartar) return;
        }
        if (form) borrarDraft(draftKey(esNuevo, selectedId));
        setShowLista(false);
        abrirPieza(p, opts);
    };

    const abrirNueva = () => {
        if (hayCambios) {
            const descartar = window.confirm('Tienes cambios sin guardar. ¿Quieres descartarlos?');
            if (!descartar) return;
        }
        if (form) borrarDraft(draftKey(esNuevo, selectedId));

        const draft = leerDraft(draftKey(true, ''));
        const nuevoBase = crearFormInicial();
        const nuevoForm = draft?.form ? { ...nuevoBase, ...draft.form } : nuevoBase;
        setSelectedId('');
        setEsNuevo(true);
        setForm(nuevoForm);
        setBaseSnapshot(typeof draft?.baseSnapshot === 'string' ? draft.baseSnapshot : JSON.stringify(nuevoBase));
        setStep(draft?.step && [1, 2, 3].includes(Number(draft.step)) ? Number(draft.step) : 1);
        setError(null);
        setResultado(null);
        liberarBloqueoPaso();
        setShowLista(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const cambiarCampo = (e) => {
        const { name, value, type, checked } = e.target;
        setForm(prev => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
    };

    const cambiarImagen = (field, url) => {
        setForm(prev => ({ ...prev, [field]: url }));
    };

    // Autoguardado del formulario en sessionStorage: sobrevive a recargas o al volver de la cámara.
    useEffect(() => {
        if (!form) return;
        if (!esNuevo && !selectedId) return;
        guardarDraft(draftKey(esNuevo, selectedId), { form, step, baseSnapshot });
        guardarUltimoAbierto(esNuevo ? 'nuevo' : String(selectedId));
    }, [form, step, esNuevo, selectedId, baseSnapshot]);

    // Al llegar desde Producción (flujo=1&web=...): abre la ficha directo en Fotos.
    useEffect(() => {
        if (!userId) return;
        const webId = searchParams.get('web') || searchParams.get('pieza');
        const codigo = searchParams.get('codigo');
        if (!webId && !codigo) {
            autoAbiertoRef.current = '';
            return;
        }
        if (!productos.length) return;

        const key = `${webId || ''}|${codigo || ''}`;
        if (autoAbiertoRef.current === key) return;

        let p = webId
            ? productos.find(x => String(x.id) === String(webId))
            : null;
        if (!p && codigo) {
            const buscado = String(codigo).trim().toUpperCase();
            p = productos.find(x => String(x.codigo_produccion || '').trim().toUpperCase() === buscado);
        }
        if (!p) return;

        autoAbiertoRef.current = key;
        if (form) borrarDraft(draftKey(esNuevo, selectedId));
        abrirPieza(p, { forzarPasoInicial: true });
        setShowLista(false);

        const next = new URLSearchParams(searchParams);
        next.delete('web');
        next.delete('pieza');
        next.delete('codigo');
        setSearchParams(next, { replace: true });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [productos, searchParams, userId]);

    // Si la página se recargó (o se volvió al módulo) con una pieza a medio editar,
    // reabre ese borrador tal como estaba: mismo paso, fotos y campos.
    useEffect(() => {
        if (!userId || loading || restauradoRef.current) return;
        restauradoRef.current = true;

        const webId = searchParams.get('web') || searchParams.get('pieza');
        const codigo = searchParams.get('codigo');
        if (webId || codigo) return;
        if (form) return;

        const ultimo = leerUltimoAbierto();
        if (!ultimo) return;

        if (ultimo === 'nuevo') {
            if (leerDraft(draftKey(true, ''))) abrirNueva();
            return;
        }
        const p = productos.find(x => String(x.id) === String(ultimo));
        if (p && leerDraft(draftKey(false, p.id))) {
            abrirPieza(p);
            setShowLista(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId, loading, productos]);

    const avanzar = () => {
        if (bloqueoRef.current || savingRef.current) return;
        if (!pasoOk(step)) return;
        bloquearBotonUnMomento();
        setStep(prev => Math.min(3, prev + 1));
    };

    const retroceder = () => {
        if (bloqueoRef.current || savingRef.current) return;
        bloquearBotonUnMomento();
        setStep(prev => Math.max(1, prev - 1));
    };

    const irAPaso = (n) => {
        if (bloqueoRef.current || savingRef.current) return;
        if (n === step || !pasoDesbloqueado(n)) return;
        bloquearBotonUnMomento();
        setStep(n);
    };

    const guardar = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        if ((!selected && !esNuevo) || !form) return;
        setError(null);

        if (!paso1Ok) {
            setStep(1);
            setError(`Completa: ${faltanDatos.join(', ')}.`);
            return;
        }
        if (!paso2Ok) {
            setStep(2);
            setError('Sube la foto principal para continuar.');
            return;
        }
        if (!paso3Ok) {
            setStep(3);
            setError('Asigna un precio mayor a 0 para publicar.');
            return;
        }

        savingRef.current = true;
        setSaving(true);
        try {
            const precioParsed = form.precio !== '' && form.precio !== null ? parseFloat(form.precio) : null;
            const ofertaParsed = form.price_offer !== '' && form.price_offer !== null ? parseFloat(form.price_offer) : null;
            const materialId = materialSeleccionado?.id ?? null;

            const payload = {
                titulo: form.titulo.trim(),
                descripcion: form.descripcion?.trim() || '',
                categoria_id: parseInt(form.categoria_id, 10),
                material: materialSeleccionado?.nombre || null,
                imagen_principal_url: form.imagen_principal_url || '',
                imagen2_url: form.imagen2_url || '',
                imagen3_url: form.imagen3_url || '',
                precio: Number.isFinite(precioParsed) ? precioParsed : null,
                precio_local: Number.isFinite(precioParsed) ? precioParsed : null,
                price_offer: Number.isFinite(ofertaParsed) ? ofertaParsed : null,
                is_novedoso: Boolean(form.is_novedoso),
                activo: Boolean(form.visible_web)
            };

            if (esStock) {
                payload.en_portafolio = Boolean(form.en_portafolio);
                if (!esVinculado) {
                    payload.stock_quantity = Math.max(0, parseInt(form.stock_quantity, 10) || 0);
                }
            } else {
                payload.is_ready_to_ship = false;
                payload.stock_quantity = 0;
            }

            let piezaId;
            if (esNuevo) {
                const insert = {
                    ...payload,
                    slug: `${generateSlug(form.titulo)}-${Date.now()}`,
                    orden: 0,
                    en_portafolio: false
                };
                const { data, error: insertError } = await supabase
                    .from('productos')
                    .insert([insert])
                    .select('id')
                    .single();
                if (insertError) throw insertError;
                piezaId = data.id;
            } else {
                const { error: updateError } = await supabase
                    .from('productos')
                    .update(payload)
                    .eq('id', selected.id);
                if (updateError) throw updateError;
                piezaId = selected.id;
            }

            await asegurarRelacionMaterial(piezaId, materialId);

            if (!esNuevo && esVinculado) {
                // Refleja el precio editado en la web dentro del inventario y ventas del ERP.
                await actualizarPrecioErpDesdeWeb(selected.id, {
                    precio: payload.precio,
                    priceOffer: payload.price_offer
                });
            }

            if (!esNuevo && esStock && esVinculado) {
                const qty = Number(form.stock_quantity) || 0;
                const estado = form.visible_web
                    ? (qty > 0 ? 'publicado' : 'agotado')
                    : 'borrador';
                await actualizarEstadoVinculo(selected.id, estado);
            }

            const tituloGuardado = form.titulo.trim();
            const visibleWeb = Boolean(form.visible_web);
            const cantidadStock = Number(form.stock_quantity) || 0;
            const publicado = visibleWeb && (!esStock || cantidadStock > 0);
            const mensaje = publicado
                ? 'La pieza quedó visible en la web.'
                : esStock
                    ? 'Guardado. La pieza queda pendiente de publicar (visible en web desactivado o sin stock).'
                    : 'Guardado. La pieza queda oculta en la web.';

            // Limpia el borrador de sesión de la pieza guardada.
            borrarDraft(esNuevo ? draftKey(true, '') : draftKey(false, selected.id));
            borrarUltimoAbierto();

            const rows = await cargarTodo({ silent: true });
            let siguienteId = null;
            if (modoFlujo && Array.isArray(rows)) {
                const siguiente = rows.find(
                    p => esPiezaEnFlujo(p) && String(p.id) !== String(piezaId)
                );
                if (siguiente) siguienteId = siguiente.id;
            }

            setSelectedId('');
            setEsNuevo(false);
            setForm(null);
            setBaseSnapshot('');
            setStep(1);
            setResultado({
                estado: publicado ? 'publicado' : 'guardado',
                titulo: tituloGuardado,
                mensaje,
                siguienteId,
                desdeFlujo: modoFlujo
            });
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (err) {
            setError('No se pudo guardar: ' + (err.message || 'error'));
        } finally {
            savingRef.current = false;
            setSaving(false);
        }
    };

    const abrirSiguientePendiente = () => {
        const sigId = resultado?.siguienteId;
        setResultado(null);
        if (!sigId) return;
        const p = productos.find(x => String(x.id) === String(sigId));
        if (!p) {
            setError('La siguiente pieza ya no está disponible.');
            return;
        }
        if (form) borrarDraft(draftKey(esNuevo, selectedId));
        abrirPieza(p, { forzarPasoInicial: true });
        setShowLista(false);
    };

    if (!user) {
        return (
            <div className="p-8 text-center text-stone-600">
                <h2 className="text-xl font-medium mb-3 text-stone-800">Acceso restringido</h2>
                <p className="text-sm">Debes iniciar sesión para administrar los productos.</p>
            </div>
        );
    }

    if (loading) {
        return (
            <div className="min-h-[50vh] flex items-center justify-center text-stone-500 text-sm">
                Cargando productos web...
            </div>
        );
    }

    const listaContenido = (
        <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="p-3 border-b border-stone-100 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                        type="text"
                        placeholder="Buscar por producto..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-full text-xs bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-stone-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-stone-400"
                    />
                    <select
                        value={filterMaterial}
                        onChange={(e) => setFilterMaterial(e.target.value)}
                        className="w-full text-xs bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-stone-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-stone-400"
                    >
                        <option value="">Todos los materiales</option>
                        {materiales.map(mat => (
                            <option key={mat.id} value={mat.id}>{mat.nombre}</option>
                        ))}
                    </select>
                </div>
                <div className="flex items-center justify-between text-[11px] text-stone-400">
                    <span>{visiblesLista.length} de {catalogoBase.length} piezas</span>
                    <span>{modoFlujo && !verTodoCatalogo ? 'Pendientes de publicar' : 'Últimas ingresadas primero'}</span>
                </div>
            </div>
            <div className="divide-y divide-stone-100">
                {visiblesLista.length === 0 ? (
                    <p className="px-4 py-6 text-center text-xs text-stone-400">
                        {modoFlujo && !verTodoCatalogo
                            ? 'No hay piezas pendientes de publicar.'
                            : 'Sin resultados.'}
                    </p>
                ) : visiblesLista.map(p => {
                    const pendiente = esPendienteCompletar(p);
                    return (
                        <button
                            key={p.id}
                            type="button"
                            onClick={() => seleccionar(p.id)}
                            className={`w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-stone-50 transition-colors ${String(selectedId) === String(p.id) ? 'bg-stone-50' : ''}`}
                        >
                            <div className="h-11 w-11 rounded-lg overflow-hidden border border-stone-200 bg-stone-100 flex items-center justify-center flex-shrink-0">
                                {p.imagen_principal_url ? (
                                    <img
                                        src={getSupabaseThumbUrl(p.imagen_principal_url, 120)}
                                        alt={p.titulo}
                                        loading="lazy"
                                        className="h-full w-full object-cover"
                                    />
                                ) : (
                                    <span className="text-[9px] text-stone-400 text-center leading-tight">Sin foto</span>
                                )}
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-medium text-stone-800 truncate">
                                        {formatearTitulo(p.titulo)}
                                    </span>
                                    {p.is_novedoso && <span className="text-amber-500 text-[10px]">★</span>}
                                </div>
                                <div className="flex flex-wrap items-center gap-1 mt-0.5 text-[10px] text-stone-500">
                                    <span>{p.is_ready_to_ship ? `Stock · ${p.stock_quantity ?? 0}` : 'Solo portafolio'}</span>
                                    {p.is_ready_to_ship && p.en_portafolio && (
                                        <span className="px-1.5 rounded bg-emerald-50 text-emerald-700">Portafolio</span>
                                    )}
                                    {pendiente && (
                                        <span className="px-1.5 rounded bg-amber-100 text-amber-700 font-semibold">Por completar</span>
                                    )}
                                </div>
                            </div>
                            <FaEdit className="text-stone-400 text-xs flex-shrink-0" />
                        </button>
                    );
                })}
            </div>
        </div>
    );

    return (
        <div className="container mx-auto px-3 sm:px-6 max-w-5xl py-6">
            <div className="flex items-center justify-between mb-5">
                <Link
                    to={modoFlujo ? '/produccion' : '/admin'}
                    className="inline-flex items-center gap-1.5 text-xs text-stone-500 hover:text-stone-900 transition-colors"
                >
                    <FaArrowLeft className="text-[10px]" />
                    <span>{modoFlujo ? 'Volver a producción' : 'Panel de administración'}</span>
                </Link>
                <div className="text-xs text-stone-400">
                    {modoFlujo ? `${piezasEnFlujo.length} por publicar` : `${productos.length} piezas`}
                </div>
            </div>

            <div className="mb-4">
                <h1 className="text-lg font-bold text-stone-900">Productos Web</h1>
                <p className="text-xs text-stone-500">
                    {modoFlujo
                        ? 'Piezas que vienen de producción. Sube fotos y publícalas.'
                        : 'Stock y portafolio en una sola ficha.'}
                </p>
            </div>

            {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-3.5 py-2.5 rounded-lg mb-4 flex items-center justify-between">
                    <span>{error}</span>
                    <button onClick={() => setError(null)} className="text-red-400 hover:text-red-600">×</button>
                </div>
            )}

            {resultado && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 mb-5">
                    <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center flex-shrink-0">
                            <FaCheck size={13} />
                        </div>
                        <div className="min-w-0 flex-1">
                            <h2 className="text-base font-bold text-emerald-800">
                                {resultado.estado === 'publicado' ? 'Publicado ✓' : 'Guardado ✓'}
                            </h2>
                            <p className="text-sm font-medium text-emerald-900 mt-0.5 break-words">
                                {resultado.titulo}
                            </p>
                            <p className="text-xs text-emerald-700 mt-1">
                                {resultado.mensaje}
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2 mt-4">
                        {resultado.siguienteId && (
                            <button
                                type="button"
                                onClick={abrirSiguientePendiente}
                                className="flex-1 min-h-[44px] px-4 rounded-lg bg-stone-900 text-white text-xs sm:text-sm font-semibold hover:opacity-90 transition-opacity"
                            >
                                Siguiente pendiente
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setResultado(null)}
                            className={`flex-1 min-h-[44px] px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                                resultado.siguienteId
                                    ? 'bg-white border border-stone-300 text-stone-700 hover:bg-stone-50'
                                    : 'bg-stone-900 text-white hover:opacity-90'
                            }`}
                        >
                            Listo
                        </button>
                        {modoFlujo && (
                            <Link
                                to="/produccion"
                                className="flex-1 min-h-[44px] px-4 rounded-lg bg-white border border-stone-300 text-stone-700 text-xs sm:text-sm font-semibold hover:bg-stone-50 flex items-center justify-center"
                            >
                                Volver a producción
                            </Link>
                        )}
                    </div>
                </div>
            )}

            {/* SELECTOR DE PIEZA */}
            <div className="bg-white border border-stone-200/90 rounded-2xl p-4 mb-5 space-y-3">
                <select
                    value={selectedId}
                    onChange={(e) => seleccionar(e.target.value)}
                    className="w-full text-sm bg-stone-50 border border-stone-200 rounded-lg px-3 py-2.5 text-stone-800 font-medium focus:bg-white focus:outline-none focus:ring-1 focus:ring-stone-400"
                >
                    <option value="">Elegir pieza...</option>
                    {selectorGrupos.map(grupo => (
                        grupo.items.length > 0 ? (
                            <optgroup key={grupo.key} label={grupo.label}>
                                {grupo.items.map(p => (
                                    <option key={`${grupo.key}-${p.id}`} value={p.id}>
                                        {formatearTitulo(p.titulo)} · {p.is_ready_to_ship ? 'Stock' : 'Portafolio'}
                                    </option>
                                ))}
                            </optgroup>
                        ) : null
                    ))}
                </select>

                {(!modoFlujo || verTodoCatalogo) && (
                    <button
                        type="button"
                        onClick={abrirNueva}
                        className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg border border-stone-900 bg-white text-stone-900 text-xs sm:text-sm font-semibold hover:bg-stone-50 transition-colors"
                    >
                        <FaPlus className="text-[10px]" />
                        <span>Nueva pieza de portafolio</span>
                    </button>
                )}

                {!modoFlujo && pendientes.length > 0 && (
                    <div>
                        <button
                            type="button"
                            onClick={() => setShowPendientes(v => !v)}
                            className="w-full flex items-center justify-between text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2"
                        >
                            <span>Pendientes ({pendientes.length})</span>
                            {showPendientes ? <FaChevronUp className="text-[10px]" /> : <FaChevronDown className="text-[10px]" />}
                        </button>
                        {showPendientes && (
                            <div className="mt-2 border border-stone-200 rounded-lg divide-y divide-stone-100 overflow-hidden">
                                {pendientes.map(p => (
                                    <button
                                        key={p.id}
                                        type="button"
                                        onClick={() => seleccionar(p.id)}
                                        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-stone-50"
                                    >
                                        <span className="font-medium text-stone-800 truncate">{formatearTitulo(p.titulo)}</span>
                                        <span className="text-[10px] text-stone-500 whitespace-nowrap">
                                            {p.is_ready_to_ship ? 'Stock' : 'Portafolio'}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* FORMULARIO ÚNICO POR PASOS */}
            {!resultado && (selected || esNuevo) && form ? (
                <div className="bg-white border border-stone-200/90 rounded-2xl shadow-xs overflow-hidden mb-6">
                    <div className="px-5 py-4 border-b border-stone-100 flex items-center justify-between gap-3 bg-stone-50/40">
                        <div className="min-w-0">
                            <h2 className="text-sm font-semibold text-stone-800 truncate">
                                {esNuevo ? 'Nueva pieza de portafolio' : (formatearTitulo(form.titulo) || 'Editar pieza')}
                            </h2>
                            <p className="text-[11px] text-stone-400 truncate">
                                <span className={`inline-block px-1.5 py-0.5 rounded mr-1 font-semibold ${esStock ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                                    {esStock ? 'Stock' : 'Solo portafolio'}
                                </span>
                                {esVinculado && <>Código ERP: <span className="font-mono">{selected.codigo_produccion}</span></>}
                                {hayCambios && (
                                    <span className="inline-block ml-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                                        Cambios sin guardar
                                    </span>
                                )}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={cancelarEdicion}
                            className="text-xs text-stone-500 hover:text-stone-800 bg-stone-100 hover:bg-stone-200 px-2.5 py-1.5 rounded-md transition-colors whitespace-nowrap"
                        >
                            Cerrar
                        </button>
                    </div>

                    {/* Indicador de pasos */}
                    <div className="px-4 sm:px-6 py-3 border-b border-stone-100 flex items-center gap-1.5 sm:gap-2 overflow-x-auto">
                        {PASOS.map(p => {
                            const activo = step === p.n;
                            const completo = pasoOk(p.n);
                            const bloqueado = !pasoDesbloqueado(p.n);
                            return (
                                <button
                                    key={p.n}
                                    type="button"
                                    onClick={() => irAPaso(p.n)}
                                    disabled={bloqueado || bloqueoPaso || saving}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap border transition-colors ${
                                        activo
                                            ? 'bg-stone-900 text-white border-stone-900'
                                            : completo
                                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                : bloqueado
                                                    ? 'bg-stone-50 text-stone-400 border-stone-200 cursor-not-allowed'
                                                    : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
                                    }`}
                                >
                                    {completo && !activo ? <FaCheck className="text-[9px]" /> : bloqueado ? <FaLock className="text-[9px]" /> : <span>{p.n}</span>}
                                    <span>{p.label}</span>
                                </button>
                            );
                        })}
                    </div>

                    <form onSubmit={guardar} className="p-4 sm:p-6 space-y-4">
                        {step === 1 && (
                            <>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                                    <div>
                                        <label className="block text-xs font-medium text-stone-600 mb-1">
                                            Categoría <span className="text-red-400">*</span>
                                        </label>
                                        <select
                                            name="categoria_id"
                                            value={form.categoria_id}
                                            onChange={cambiarCampo}
                                            className={inputClass}
                                            required
                                        >
                                            <option value="">Seleccionar...</option>
                                            {categorias.map(cat => (
                                                <option key={cat.id} value={cat.id}>{cat.nombre}</option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-medium text-stone-600 mb-1">
                                            Material <span className="text-red-400">*</span>
                                        </label>
                                        <select
                                            name="material_id"
                                            value={form.material_id}
                                            onChange={cambiarCampo}
                                            className={inputClass}
                                            required
                                        >
                                            <option value="">Seleccionar...</option>
                                            {materiales.map(mat => (
                                                <option key={mat.id} value={mat.id}>{mat.nombre}</option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-medium text-stone-600 mb-1">
                                            Título <span className="text-red-400">*</span>
                                        </label>
                                        <input
                                            type="text"
                                            name="titulo"
                                            value={form.titulo}
                                            onChange={cambiarCampo}
                                            placeholder="Ej: Anillo Abalón"
                                            className={inputClass}
                                            required
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-medium text-stone-600 mb-1">
                                        Descripción breve
                                    </label>
                                    <textarea
                                        name="descripcion"
                                        value={form.descripcion}
                                        onChange={cambiarCampo}
                                        rows="5"
                                        placeholder="Descripción de la pieza..."
                                        className={inputClass}
                                        style={{ minHeight: '120px', resize: 'vertical' }}
                                    />
                                </div>
                            </>
                        )}

                        {step === 2 && (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                {IMAGENES.map(({ field, label }) => (
                                    <div key={field} className="border border-stone-200/80 rounded-xl p-3 bg-stone-50/30">
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-xs font-medium text-stone-600">
                                                {label}{field === 'imagen_principal_url' && <span className="text-red-400"> *</span>}
                                            </span>
                                            {form[field] && (
                                                <button
                                                    type="button"
                                                    onClick={() => cambiarImagen(field, '')}
                                                    className="text-[10px] text-stone-400 hover:text-red-500"
                                                >
                                                    Quitar
                                                </button>
                                            )}
                                        </div>
                                        {form[field] ? (
                                            <img
                                                src={getSupabaseThumbUrl(form[field], 200)}
                                                alt={label}
                                                className="w-full h-28 object-cover rounded-lg border border-stone-200"
                                            />
                                        ) : (
                                            <ImageUploader
                                                compact={true}
                                                hideTitle={true}
                                                buttonText="Subir"
                                                bucketName="producto-images"
                                                onUploadSuccess={(url) => cambiarImagen(field, url)}
                                            />
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}

                        {step === 3 && (
                            <>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-medium text-stone-600 mb-1">
                                            Precio venta (S/){requierePrecio && <span className="text-red-400"> *</span>}
                                        </label>
                                        <input
                                            type="number"
                                            name="precio"
                                            value={form.precio}
                                            onChange={cambiarCampo}
                                            placeholder="0.00"
                                            min="0"
                                            step="0.01"
                                            className={inputClass}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-stone-600 mb-1">
                                            Precio oferta (S/) <span className="text-stone-400 font-normal">(Opcional)</span>
                                        </label>
                                        <input
                                            type="number"
                                            name="price_offer"
                                            value={form.price_offer}
                                            onChange={cambiarCampo}
                                            placeholder="Ej: 39.00"
                                            min="0"
                                            step="0.01"
                                            className={inputClass}
                                        />
                                    </div>
                                </div>

                                {esStock && (
                                    <p className="text-[11px] text-stone-500 bg-stone-50 border border-stone-200 rounded-lg px-3 py-2">
                                        Cantidad disponible: <strong className="text-stone-700">{form.stock_quantity ?? 0}</strong>
                                        {esVinculado && ' · la controla el ERP'}
                                    </p>
                                )}

                                <div className="flex flex-wrap gap-x-6 gap-y-2 pt-1">
                                    <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-stone-700">
                                        <input
                                            type="checkbox"
                                            name="is_novedoso"
                                            checked={form.is_novedoso}
                                            onChange={cambiarCampo}
                                            className="rounded border-stone-300 text-amber-500 focus:ring-0 h-3.5 w-3.5"
                                        />
                                        <span>Novedad</span>
                                    </label>

                                    <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-stone-700">
                                        <input
                                            type="checkbox"
                                            name="visible_web"
                                            checked={form.visible_web}
                                            onChange={cambiarCampo}
                                            className="rounded border-stone-300 text-stone-900 focus:ring-0 h-3.5 w-3.5"
                                        />
                                        <span>Visible en web</span>
                                    </label>

                                    {esStock && (
                                        <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-stone-700">
                                            <input
                                                type="checkbox"
                                                name="en_portafolio"
                                                checked={form.en_portafolio}
                                                onChange={cambiarCampo}
                                                className="rounded border-stone-300 text-emerald-600 focus:ring-0 h-3.5 w-3.5"
                                            />
                                            <span>Mostrar en Portafolio</span>
                                        </label>
                                    )}
                                </div>
                            </>
                        )}

                        {faltanActuales.length > 0 && (
                            <p className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                                Completa para continuar: {faltanActuales.join(', ')}.
                            </p>
                        )}

                        <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-3">
                            {step > 1 ? (
                                <button
                                    type="button"
                                    onClick={retroceder}
                                    disabled={bloqueoPaso || saving}
                                    className="px-4 py-2.5 rounded-lg text-xs font-medium bg-stone-100 text-stone-700 hover:bg-stone-200 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    Anterior
                                </button>
                            ) : <span />}

                            {step < 3 ? (
                                <button
                                    type="button"
                                    onClick={avanzar}
                                    disabled={bloqueoPaso || saving || !pasoOk(step)}
                                    className="px-6 py-2.5 rounded-lg text-xs sm:text-sm font-medium bg-stone-900 text-white hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    Siguiente
                                </button>
                            ) : (
                                <button
                                    type="submit"
                                    disabled={saving || bloqueoPaso || !paso1Ok || !paso2Ok || !paso3Ok}
                                    className="px-6 py-2.5 rounded-lg text-xs sm:text-sm font-medium bg-stone-900 text-white hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    {saving ? 'Guardando...' : esNuevo ? 'Crear pieza de portafolio' : 'Guardar cambios'}
                                </button>
                            )}
                        </div>
                    </form>
                </div>
            ) : !resultado ? (
                <div className="bg-white border border-stone-200/90 rounded-2xl p-5 mb-6">
                    <h2 className="text-sm font-medium text-stone-800">Elige una pieza arriba</h2>
                    <p className="text-xs text-stone-500 mt-1">
                        Ábrela para editar fotos, título, material, precio y publicación en un solo lugar.
                        Para una pieza nueva que no es de stock, usa <strong>Nueva pieza de portafolio</strong>.
                    </p>
                    {!modoFlujo && pendientes.length > 0 && (
                        <button
                            type="button"
                            onClick={() => setShowPendientes(true)}
                            className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2"
                        >
                            Ver pendientes ({pendientes.length})
                        </button>
                    )}
                </div>
            ) : null}

            {/* LISTA: en modo flujo solo la cola de pendientes, con opción de abrir todo el catálogo */}
            {modoFlujo && (
                <div className="bg-white border border-stone-200 rounded-xl p-3 mb-3 flex flex-wrap items-center justify-between gap-2">
                    <button
                        type="button"
                        onClick={() => setShowLista(v => !v)}
                        className="inline-flex items-center gap-2 min-h-[40px] px-3 rounded-lg text-xs font-semibold text-stone-800 bg-stone-50 border border-stone-200 hover:bg-stone-100"
                    >
                        <span>Por publicar ({piezasEnFlujo.length})</span>
                        {showLista ? <FaChevronUp className="text-[10px]" /> : <FaChevronDown className="text-[10px]" />}
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setVerTodoCatalogo(v => !v);
                            setShowLista(true);
                        }}
                        className="min-h-[40px] px-3 rounded-lg text-xs font-semibold text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                    >
                        {verTodoCatalogo ? 'Ver solo pendientes' : `Todo el catálogo (${productos.length})`}
                    </button>
                </div>
            )}

            {(!modoFlujo || showLista) && listaContenido}
        </div>
    );
};

export default ProductoWebAdmin;
