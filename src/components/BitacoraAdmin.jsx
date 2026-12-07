import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { v4 as uuidv4 } from 'uuid';
import imageCompression from 'browser-image-compression';
import { ArrowLeft, Check, Eye, EyeOff, Trash2, ExternalLink, Upload } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { useAuth } from '../contexts/AuthContext';
import { getSupabaseCoverUrl } from '../utils/imageUrl';
import {
    BITACORA_BUCKET,
    BITACORA_CATEGORIAS,
    CATEGORIA_LABELS,
    bitacoraDB,
    storagePathFromBitacoraUrl,
} from '../utils/bitacoraClient';

const MAX_ORIGINAL_BYTES = 5 * 1024 * 1024;

const BitacoraCard = ({ item, onSave, onToggle, onDelete }) => {
    const [detalle, setDetalle] = useState(item.detalle || '');
    const [categoria, setCategoria] = useState(item.categoria || 'OTRO');
    const [saving, setSaving] = useState(false);
    const [justSaved, setJustSaved] = useState(false);

    useEffect(() => {
        setDetalle(item.detalle || '');
        setCategoria(item.categoria || 'OTRO');
    }, [item.id, item.detalle, item.categoria]);

    useEffect(() => {
        if (!justSaved) return undefined;
        const timer = setTimeout(() => setJustSaved(false), 3000);
        return () => clearTimeout(timer);
    }, [justSaved]);

    const dirty =
        detalle.trim() !== (item.detalle || '').trim() ||
        categoria !== (item.categoria || 'OTRO');

    const showSaved = justSaved && !dirty;

    const handleSave = async () => {
        setSaving(true);
        try {
            const ok = await onSave(item.id, { detalle, categoria });
            if (ok) setJustSaved(true);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col">
            <div className="relative bg-stone-100" style={{ aspectRatio: '1 / 1' }}>
                <img
                    src={getSupabaseCoverUrl(item.imagen_url, 400, 400)}
                    alt={item.detalle || 'Foto de la bitácora'}
                    loading="lazy"
                    className="w-full h-full object-cover"
                    style={{ position: 'absolute', inset: 0 }}
                    onError={(event) => {
                        const img = event.currentTarget;
                        if (img.dataset.fallback) return;
                        img.dataset.fallback = '1';
                        img.src = item.imagen_url;
                    }}
                />

                {!item.activo && (
                    <span className="absolute top-1.5 left-1.5 rounded bg-stone-900 bg-opacity-80 px-1.5 py-0.5 text-xs font-semibold text-white">
                        Oculto
                    </span>
                )}

                {justSaved && (
                    <div
                        className="absolute inset-0 flex items-center justify-center bg-emerald-950/45 transition-opacity"
                        role="status"
                        aria-live="polite"
                    >
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 shadow-lg">
                            <Check size={14} strokeWidth={3} />
                            Guardado
                        </span>
                    </div>
                )}
            </div>

            <div className="p-2.5 flex flex-col gap-2 flex-1">
                <input
                    type="text"
                    value={detalle}
                    maxLength={70}
                    onChange={(event) => setDetalle(event.target.value)}
                    placeholder="Detalle (opcional)"
                    className="w-full rounded-md border border-stone-200 px-2 py-1.5 text-xs text-stone-700 focus:outline-none focus:ring-1 focus:ring-stone-400"
                />

                <select
                    value={categoria}
                    onChange={(event) => setCategoria(event.target.value)}
                    className="w-full rounded-md border border-stone-200 px-2 py-1.5 text-xs text-stone-700"
                >
                    {BITACORA_CATEGORIAS.map((key) => (
                        <option key={key} value={key}>{CATEGORIA_LABELS[key]}</option>
                    ))}
                </select>

                <div className="flex items-center justify-between gap-1.5 mt-auto pt-1">
                    <button
                        type="button"
                        onClick={() => onToggle(item)}
                        className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-stone-900 transition-colors"
                        title={item.activo ? 'Ocultar de la web' : 'Mostrar en la web'}
                    >
                        {item.activo ? <EyeOff size={13} /> : <Eye size={13} />}
                        <span>{item.activo ? 'Ocultar' : 'Mostrar'}</span>
                    </button>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={handleSave}
                            disabled={!dirty || saving}
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-white transition-colors ${
                                showSaved
                                    ? 'bg-emerald-600'
                                    : 'bg-stone-900 disabled:opacity-40'
                            }`}
                        >
                            {saving ? (
                                '...'
                            ) : showSaved ? (
                                <>
                                    <Check size={12} strokeWidth={3} />
                                    Guardado
                                </>
                            ) : (
                                'Guardar'
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={() => onDelete(item)}
                            className="text-stone-400 hover:text-red-600 transition-colors"
                            title="Eliminar foto"
                        >
                            <Trash2 size={14} />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

const BitacoraAdmin = () => {
    const { user } = useAuth();
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [progress, setProgress] = useState('');
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState('');
    const [categoriaSubida, setCategoriaSubida] = useState('OTRO');

    useEffect(() => {
        if (user) fetchItems();
    }, [user]);

    const fetchItems = async () => {
        try {
            setLoading(true);
            const data = await bitacoraDB.getAll();
            setItems(data);
            setError(null);
        } catch (err) {
            console.error('Error al cargar la bitácora:', err);
            setError('No se pudieron cargar las fotos.');
        } finally {
            setLoading(false);
        }
    };

    const handleFiles = async (event) => {
        const files = Array.from(event.target.files || []);
        event.target.value = '';

        if (!files.length || uploading) return;

        setUploading(true);
        setError(null);
        setSuccess('');

        let subidas = 0;

        for (let index = 0; index < files.length; index += 1) {
            const file = files[index];
            setProgress(`${index + 1} de ${files.length}`);

            try {
                let blob = file;

                try {
                    blob = await imageCompression(file, {
                        maxSizeMB: 0.8,
                        maxWidthOrHeight: 1600,
                        useWebWorker: true,
                    });
                } catch (compressionError) {
                    console.warn('No se pudo comprimir, se intenta con el original:', compressionError);
                    if (file.size > MAX_ORIGINAL_BYTES) {
                        throw new Error('la imagen supera 5 MB y no se pudo comprimir');
                    }
                }

                const ext = (blob.name?.split('.').pop() || file.name.split('.').pop() || 'jpg').toLowerCase();
                const path = `${uuidv4()}.${ext}`;

                const { error: uploadError } = await supabase.storage
                    .from(BITACORA_BUCKET)
                    .upload(path, blob, {
                        contentType: blob.type || file.type || 'image/jpeg',
                        cacheControl: '3600',
                        upsert: false,
                    });

                if (uploadError) throw uploadError;

                const { data: urlData } = supabase.storage
                    .from(BITACORA_BUCKET)
                    .getPublicUrl(path);

                await bitacoraDB.create({
                    imagen_url: urlData.publicUrl,
                    categoria: categoriaSubida,
                    detalle: '',
                });

                subidas += 1;
            } catch (err) {
                console.error('Error al subir foto:', err);
                setError(`No se pudo subir ${file.name}: ${err.message || 'error desconocido'}`);
            }
        }

        setUploading(false);
        setProgress('');

        if (subidas > 0) {
            setSuccess(`${subidas} foto${subidas === 1 ? '' : 's'} subida${subidas === 1 ? '' : 's'}.`);
            await fetchItems();
        }
    };

    const handleSave = async (id, changes) => {
        try {
            const updated = await bitacoraDB.update(id, changes);
            setItems((prev) => prev.map((item) => (item.id === id ? updated : item)));
            setError(null);
            return true;
        } catch (err) {
            console.error('Error al actualizar la foto:', err);
            setError('No se pudo guardar el cambio.');
            return false;
        }
    };

    const handleToggle = async (item) => {
        try {
            const updated = await bitacoraDB.update(item.id, { activo: !item.activo });
            setItems((prev) => prev.map((row) => (row.id === item.id ? updated : row)));
        } catch (err) {
            console.error('Error al cambiar visibilidad:', err);
            setError('No se pudo cambiar la visibilidad.');
        }
    };

    const handleDelete = async (item) => {
        if (!window.confirm('¿Eliminar esta foto de la bitácora? Esta acción no se puede deshacer.')) return;

        try {
            await bitacoraDB.remove(item.id);

            const path = storagePathFromBitacoraUrl(item.imagen_url);
            if (path) {
                const { error: removeError } = await supabase.storage
                    .from(BITACORA_BUCKET)
                    .remove([path]);
                if (removeError) console.warn('No se pudo borrar el archivo del storage:', removeError);
            }

            setItems((prev) => prev.filter((row) => row.id !== item.id));
        } catch (err) {
            console.error('Error al eliminar la foto:', err);
            setError('No se pudo eliminar la foto.');
        }
    };

    if (!user) {
        return (
            <div className="p-8 text-center text-stone-600">
                <h2 className="text-xl font-medium mb-3 text-stone-800">Acceso restringido</h2>
                <p className="text-sm">Debes iniciar sesión para administrar la bitácora.</p>
            </div>
        );
    }

    return (
        <div className="container mx-auto px-3 sm:px-6 max-w-5xl py-6">
            <div className="flex items-center justify-between mb-5">
                <Link
                    to="/admin"
                    className="inline-flex items-center gap-1.5 text-xs text-stone-500 hover:text-stone-900 transition-colors"
                >
                    <ArrowLeft size={13} />
                    <span>Panel de administración</span>
                </Link>

                <Link
                    to="/bitacora"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-stone-500 hover:text-stone-900 transition-colors"
                >
                    <ExternalLink size={13} />
                    <span>Ver bitácora</span>
                </Link>
            </div>

            <div className="mb-5">
                <h1 className="text-xl sm:text-2xl font-black text-stone-800">Bitácora de Taller</h1>
                <p className="text-xs sm:text-sm text-stone-500 mt-1">
                    Fotos de encargos, pruebas y piezas en proceso. Se comprimen antes de subir.
                </p>
            </div>

            {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg mb-4 text-xs">
                    {error}
                </div>
            )}

            {success && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-3 py-2 rounded-lg mb-4 text-xs">
                    {success}
                </div>
            )}

            {/* Subida */}
            <div className="bg-white border border-stone-200 rounded-xl p-4 mb-6">
                <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                    <div className="sm:w-44">
                        <label className="block text-xs font-medium text-stone-600 mb-1">
                            Categoría de la subida
                        </label>
                        <select
                            value={categoriaSubida}
                            onChange={(event) => setCategoriaSubida(event.target.value)}
                            className="w-full rounded-md border border-stone-200 px-2 py-1.5 text-xs text-stone-700"
                        >
                            {BITACORA_CATEGORIAS.map((key) => (
                                <option key={key} value={key}>{CATEGORIA_LABELS[key]}</option>
                            ))}
                        </select>
                    </div>

                    <div className="flex-1">
                        <label className="block text-xs font-medium text-stone-600 mb-1">
                            Fotos (puedes seleccionar varias)
                        </label>
                        <label
                            className={`inline-flex items-center gap-2 rounded-md border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-medium text-stone-700 transition-colors ${
                                uploading ? 'opacity-50 cursor-not-allowed' : 'hover:bg-stone-100 cursor-pointer'
                            }`}
                        >
                            <Upload size={13} />
                            <span>{uploading ? 'Subiendo...' : 'Elegir fotos'}</span>
                            <input
                                type="file"
                                accept="image/*"
                                multiple
                                disabled={uploading}
                                onChange={handleFiles}
                                className="hidden"
                            />
                        </label>
                    </div>
                </div>

                {uploading && (
                    <p className="mt-2 text-xs text-stone-600">
                        Subiendo foto {progress}...
                    </p>
                )}
            </div>

            {/* Listado */}
            {loading ? (
                <div className="flex items-center justify-center py-16 text-stone-400 text-sm">
                    Cargando fotos...
                </div>
            ) : items.length === 0 ? (
                <div className="bg-white border border-dashed border-stone-200 rounded-xl py-16 text-center text-sm text-stone-500">
                    Aún no hay fotos. Sube la primera desde el bloque de arriba.
                </div>
            ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    {items.map((item) => (
                        <BitacoraCard
                            key={item.id}
                            item={item}
                            onSave={handleSave}
                            onToggle={handleToggle}
                            onDelete={handleDelete}
                        />
                    ))}
                </div>
            )}
        </div>
    );
};

export default BitacoraAdmin;
