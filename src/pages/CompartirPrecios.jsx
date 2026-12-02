import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaSearch, FaArrowLeft } from 'react-icons/fa';
import { Share2, Loader2, Image as ImageIcon } from 'lucide-react';
import { supabase } from '../supabaseClient';
import ImageModal from '../components/ImageModal';
import { getSupabaseThumbUrl } from '../utils/imageUrl';
import { prefetchShareFile, shareProduct } from '../utils/shareProduct';

const ITEMS_PER_PAGE = 20;

const CompartirPrecios = () => {
    const [productos, setProductos] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [categorias, setCategorias] = useState([]);
    const [materiales, setMateriales] = useState([]);

    // Filtros
    const [searchTerm, setSearchTerm] = useState('');
    const [filterCategory, setFilterCategory] = useState('');
    const [filterMaterial, setFilterMaterial] = useState('');
    const [filterStatus, setFilterStatus] = useState('active');

    // Paginación
    const [currentPage, setCurrentPage] = useState(1);

    // Visor de imagen y estado de envío
    const [modalImageUrl, setModalImageUrl] = useState('');
    const [sharingId, setSharingId] = useState(null);
    const [feedback, setFeedback] = useState(null);

    useEffect(() => {
        fetchProductos();
        fetchCategorias();
        fetchMateriales();
    }, []);

    useEffect(() => {
        if (!feedback) return undefined;
        const timer = setTimeout(() => setFeedback(null), 2600);
        return () => clearTimeout(timer);
    }, [feedback]);

    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, filterCategory, filterMaterial, filterStatus]);

    const fetchProductos = async () => {
        try {
            setLoading(true);
            const { data, error: fetchError } = await supabase
                .from('productos')
                .select('*, categorias(nombre), producto_material(material_id)')
                .order('id', { ascending: false });

            if (fetchError) throw fetchError;
            setProductos(data || []);
            setError(null);
        } catch (err) {
            console.error('Error al cargar productos:', err);
            setError('No se pudieron cargar las piezas.');
        } finally {
            setLoading(false);
        }
    };

    const fetchCategorias = async () => {
        try {
            const { data, error: fetchError } = await supabase.from('categorias').select('*');
            if (fetchError) throw fetchError;
            setCategorias(data || []);
        } catch (err) {
            console.error('Error al cargar categorías:', err);
        }
    };

    const fetchMateriales = async () => {
        try {
            const { data, error: fetchError } = await supabase.from('materiales').select('*');
            if (fetchError) throw fetchError;
            setMateriales(data || []);
        } catch (err) {
            console.error('Error al cargar materiales:', err);
        }
    };

    const handleShare = async (producto) => {
        if (sharingId) return;
        setSharingId(producto.id);

        try {
            const result = await shareProduct(producto);
            if (result.status === 'copied') {
                setFeedback({ type: 'ok', text: 'Enlace copiado. Adjunta la imagen manualmente.' });
            } else if (result.status === 'error') {
                setFeedback({ type: 'error', text: 'No se pudo compartir. Inténtalo de nuevo.' });
            }
        } finally {
            setSharingId(null);
        }
    };

    const openImage = (producto) => {
        if (!producto?.imagen_principal_url) return;
        setModalImageUrl(producto.imagen_principal_url);
    };

    const closeImage = () => setModalImageUrl('');

    const getMaterialNombre = (producto) => {
        const relation = producto.producto_material;
        const materialId = Array.isArray(relation) ? relation[0]?.material_id : relation?.material_id;
        const encontrado = materiales.find((material) => material.id === materialId);
        return encontrado?.nombre || producto.material || '';
    };

    const getPreciosReferencia = (producto) => {
        const partes = [];
        const precioLocal = Number(producto.precio_local ?? producto.precio);
        if (precioLocal > 0) partes.push(`S/ ${Math.round(precioLocal)}`);

        const base = Number(producto.precio_internacional_base) || 0;
        if (base > 0) {
            partes.push(`$ ${Math.round(base * 0.45)}`);
            partes.push(`€ ${Math.round(base * 0.4063)}`);
        }

        return partes.length ? partes.join('  ·  ') : 'A consultar';
    };

    const filteredProducts = productos.filter((producto) => {
        const term = searchTerm.toLowerCase();
        const matchesSearch =
            (producto.titulo || '').toLowerCase().includes(term) ||
            (producto.slug || '').toLowerCase().includes(term);
        const matchesCategory = filterCategory ? producto.categoria_id === parseInt(filterCategory, 10) : true;
        const matchesMaterial = filterMaterial
            ? producto.producto_material?.some((pm) => pm.material_id === parseInt(filterMaterial, 10))
            : true;
        const matchesStatus =
            filterStatus === 'all' ? true :
                filterStatus === 'active' ? producto.activo :
                    !producto.activo;

        return matchesSearch && matchesCategory && matchesMaterial && matchesStatus;
    });

    const indexOfLastItem = currentPage * ITEMS_PER_PAGE;
    const indexOfFirstItem = indexOfLastItem - ITEMS_PER_PAGE;
    const currentProducts = filteredProducts.slice(indexOfFirstItem, indexOfLastItem);
    const totalPages = Math.ceil(filteredProducts.length / ITEMS_PER_PAGE);

    return (
        <div className="container mx-auto px-3 sm:px-4 max-w-3xl mt-6 mb-10">
            <style>{`
                .cp-title-clamp {
                    display: -webkit-box;
                    -webkit-line-clamp: 2;
                    -webkit-box-orient: vertical;
                    overflow: hidden;
                }
            `}</style>

            <div className="mb-4">
                <Link
                    to="/dashboard-master"
                    className="inline-flex items-center text-xs sm:text-sm text-gray-600 hover:text-gray-900 transition-colors"
                >
                    <FaArrowLeft className="mr-2" />
                    <span className="font-medium">Regresar al Panel Principal</span>
                </Link>
            </div>

            <div className="mb-4">
                <h1 className="text-xl sm:text-2xl font-black text-gray-800">Compartir Pieza</h1>
                <p className="text-xs sm:text-sm text-gray-500 mt-1">
                    Envía la imagen, el título y el enlace. Los precios son solo referencia.
                </p>
            </div>

            {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg mb-4 text-xs sm:text-sm">
                    <strong>Error:</strong> {error}
                </div>
            )}

            {/* Filtros */}
            <div className="bg-gray-800 text-white p-2.5 sm:p-3 rounded-xl shadow-sm mb-4">
                <div className="flex flex-col gap-2.5">
                    <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none">
                                <FaSearch className="text-gray-400 text-xs" />
                            </div>
                            <input
                                type="text"
                                placeholder="Buscar pieza..."
                                className="pl-8 w-full py-1.5 px-2 border border-gray-600 bg-gray-700 text-white rounded-lg focus:ring-1 focus:ring-gray-400 focus:border-gray-400 text-xs placeholder-gray-400"
                                value={searchTerm}
                                onChange={(event) => setSearchTerm(event.target.value)}
                            />
                        </div>
                        <span className="text-xs text-gray-300 whitespace-nowrap">
                            {currentProducts.length} de {filteredProducts.length}
                        </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                        <select
                            className="w-full py-1.5 px-2 border border-gray-600 bg-gray-700 text-white rounded-lg text-xs focus:ring-1 focus:ring-gray-400 focus:border-gray-400 truncate"
                            value={filterCategory}
                            onChange={(event) => setFilterCategory(event.target.value)}
                        >
                            <option value="">Categorías</option>
                            {categorias.map((categoria) => (
                                <option key={categoria.id} value={categoria.id}>{categoria.nombre}</option>
                            ))}
                        </select>

                        <select
                            className="w-full py-1.5 px-2 border border-gray-600 bg-gray-700 text-white rounded-lg text-xs focus:ring-1 focus:ring-gray-400 focus:border-gray-400 truncate"
                            value={filterMaterial}
                            onChange={(event) => setFilterMaterial(event.target.value)}
                        >
                            <option value="">Materiales</option>
                            {materiales.map((material) => (
                                <option key={material.id} value={material.id}>{material.nombre}</option>
                            ))}
                        </select>

                        <select
                            className="w-full py-1.5 px-2 border border-gray-600 bg-gray-700 text-white rounded-lg text-xs focus:ring-1 focus:ring-gray-400 focus:border-gray-400 truncate"
                            value={filterStatus}
                            onChange={(event) => setFilterStatus(event.target.value)}
                        >
                            <option value="active">Activos</option>
                            <option value="all">Todos</option>
                            <option value="inactive">Inactivos</option>
                        </select>
                    </div>
                </div>
            </div>

            {/* Listado */}
            {loading ? (
                <div className="flex items-center justify-center py-16 text-gray-400">
                    <Loader2 className="animate-spin mr-2" size={18} />
                    <span className="text-sm">Cargando piezas...</span>
                </div>
            ) : currentProducts.length === 0 ? (
                <div className="bg-white border border-gray-100 rounded-xl shadow-sm py-14 text-center text-sm text-gray-500">
                    No se encontraron piezas.
                </div>
            ) : (
                <ul className="bg-white border border-gray-100 rounded-xl shadow-sm divide-y divide-gray-100 overflow-hidden">
                    {currentProducts.map((producto) => {
                        const material = getMaterialNombre(producto);
                        const categoria = producto.categorias?.nombre;
                        const enviando = sharingId === producto.id;

                        return (
                            <li key={producto.id} className="flex items-center gap-3 p-2.5 sm:p-3">
                                <button
                                    type="button"
                                    onClick={() => openImage(producto)}
                                    disabled={!producto.imagen_principal_url}
                                    title={producto.imagen_principal_url ? 'Ver imagen' : 'Sin imagen'}
                                    className="relative flex-shrink-0 h-14 w-14 sm:h-16 sm:w-16 rounded-lg overflow-hidden border border-gray-200 bg-gray-100 focus:outline-none focus:ring-2 focus:ring-gray-400"
                                >
                                    {producto.imagen_principal_url ? (
                                        <>
                                            <img
                                                src={getSupabaseThumbUrl(producto.imagen_principal_url, 160)}
                                                alt={producto.titulo}
                                                loading="lazy"
                                                className="h-full w-full object-cover"
                                                onError={(event) => {
                                                    const img = event.currentTarget;
                                                    if (img.dataset.fallback) return;
                                                    img.dataset.fallback = '1';
                                                    img.src = producto.imagen_principal_url;
                                                }}
                                            />
                                            <span className="absolute bottom-0 right-0 m-0.5 rounded-full bg-black bg-opacity-60 p-0.5 text-white">
                                                <ImageIcon size={9} />
                                            </span>
                                        </>
                                    ) : (
                                        <span className="flex h-full w-full items-center justify-center text-gray-400 text-xs">
                                            Sin foto
                                        </span>
                                    )}
                                </button>

                                <div className="min-w-0 flex-1">
                                    <p className="cp-title-clamp text-xs sm:text-sm font-semibold text-gray-900 leading-tight">
                                        {producto.titulo}
                                    </p>
                                    <p className="mt-0.5 text-xs text-gray-500 truncate">
                                        {[categoria, material].filter(Boolean).join(' · ') || 'Sin categoría'}
                                    </p>
                                    <p className="mt-0.5 text-xs font-medium text-gray-700" style={{ fontVariantNumeric: 'tabular-nums' }}>
                                        {getPreciosReferencia(producto)}
                                    </p>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => handleShare(producto)}
                                    onPointerDown={() => prefetchShareFile(producto)}
                                    disabled={enviando}
                                    title={`Compartir ${producto.titulo}`}
                                    aria-label={`Compartir ${producto.titulo}`}
                                    className={`inline-flex flex-shrink-0 items-center justify-center gap-1.5 rounded-full px-2.5 sm:px-3 py-2 text-xs font-bold text-white transition-colors transform active:scale-95 ${enviando ? 'bg-gray-400 cursor-wait' : 'bg-gray-900 hover:bg-gray-700'}`}
                                    style={{ minWidth: 40 }}
                                >
                                    {enviando ? <Loader2 className="animate-spin" size={14} /> : <Share2 size={14} />}
                                    <span className="hidden sm:inline">Enviar</span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}

            {/* Paginación */}
            {totalPages > 1 && (
                <div className="mt-4 flex justify-center items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                        disabled={currentPage === 1}
                        className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 disabled:opacity-40"
                    >
                        Anterior
                    </button>
                    <span className="text-xs font-medium text-gray-600">
                        {currentPage} / {totalPages}
                    </span>
                    <button
                        type="button"
                        onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                        disabled={currentPage === totalPages}
                        className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 disabled:opacity-40"
                    >
                        Siguiente
                    </button>
                </div>
            )}

            <ImageModal
                isOpen={Boolean(modalImageUrl)}
                onClose={closeImage}
                imageUrl={modalImageUrl}
            />

            {feedback && (
                <div className="fixed bottom-4 left-0 right-0 flex justify-center px-4 pointer-events-none" style={{ zIndex: 100001 }}>
                    <div
                        className={`rounded-full px-4 py-2 text-xs font-semibold text-white shadow-lg ${feedback.type === 'error' ? 'bg-red-600' : 'bg-gray-900'}`}
                    >
                        {feedback.text}
                    </div>
                </div>
            )}
        </div>
    );
};

export default CompartirPrecios;
