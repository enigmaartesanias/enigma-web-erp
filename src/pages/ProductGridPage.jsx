import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import ProductImage from '../components/ProductImage';
import { esPortafolio, disponibilidadProducto } from '../utils/webPublic';
import { formatearTitulo } from '../utils/formatTitulo';

import MaterialSubNavigation from '../components/MaterialSubNavigation';


const ProductGridPage = () => {

    // Parámetros dinámicos de la URL
    const { material, categoria } = useParams();

    // Estados del componente
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [sortOrder, setSortOrder] = useState('default');

    useEffect(() => {
        const fetchProducts = async () => {
            setLoading(true);
            setError(null);

            const isViewingAll = material === 'all' && categoria === 'all';
            let productsData = [];

            // Función para normalizar nombres de categoría de la URL al formato de la Base de Datos
            const normalizeCategory = (catStr) => {
                if (!catStr) return catStr;
                const lower = catStr.toLowerCase();
                if (lower === 'personalizados') return 'PERSONALIZADO';
                if (lower === 'vincha_tiara' || lower === 'tiara' || lower === 'vinchas' || lower === 'tiaras') return 'Vincha';
                if (lower === 'tobilleras') return 'Tobillera';
                return catStr;
            };

            // Un producto pertenece a un material por su relación (producto_material)
            // o por el campo de texto material. Se usa como respaldo para piezas
            // antiguas o enviadas desde el ERP que aún no tienen relación.
            const fetchProductosPorMaterial = async (materialNombre, materialId, categoriaId) => {
                const queries = [];

                if (materialId) {
                    const { data: rels, error: relError } = await supabase
                        .from('producto_material')
                        .select('producto_id')
                        .eq('material_id', materialId);
                    if (relError) throw relError;
                    const ids = [...new Set((rels || []).map(r => r.producto_id))];
                    if (ids.length > 0) {
                        let q = supabase
                            .from('productos')
                            .select('*')
                            .in('id', ids)
                            .eq('activo', true);
                        if (categoriaId) q = q.eq('categoria_id', categoriaId);
                        queries.push(q);
                    }
                }

                let qTexto = supabase
                    .from('productos')
                    .select('*')
                    .ilike('material', materialNombre)
                    .eq('activo', true);
                if (categoriaId) qTexto = qTexto.eq('categoria_id', categoriaId);
                queries.push(qTexto);

                const resultados = await Promise.all(queries);
                const porId = new Map();
                resultados.forEach(({ data, error: queryError }) => {
                    if (queryError) throw queryError;
                    (data || []).forEach(p => porId.set(p.id, p));
                });
                return [...porId.values()].sort(
                    (a, b) => new Date(b.created_at) - new Date(a.created_at)
                );
            };

            try {
                if (isViewingAll) {
                    // CASO 1: Cargar TODOS los productos activos (vista de catálogo total)
                    const { data, error: productsError } = await supabase
                        .from('productos')
                        .select('*')
                        .eq('activo', true)
                        .order('created_at', { ascending: false });

                    if (productsError) throw productsError;
                    productsData = data || []; // Asegura que sea un array

                } else if (material === 'all' && categoria !== 'all') {
                    // CASO 3: Filtrado SOLO por Categoría (ignorando material)
                    const categoriaBusqueda = normalizeCategory(categoria);

                    // 1. Obtener ID de la categoría (búsqueda insensible a mayúsculas/minúsculas)
                    const { data: categoriaData, error: categoriaError } = await supabase
                        .from('categorias')
                        .select('id')
                        .ilike('nombre', categoriaBusqueda)
                        .maybeSingle();

                    if (categoriaError) throw categoriaError;

                    if (!categoriaData) {
                        // Si no encuentra la categoría, mostramos lista vacía en lugar de error
                        console.warn(`La Categoría '${categoria}' no se encontró en la base de datos.`);
                        setProducts([]);
                        setLoading(false);
                        return;
                    }
                    const categoriaId = categoriaData.id;

                    // 2. Obtener productos activos de esa categoría
                    const { data, error: productsError } = await supabase
                        .from('productos')
                        .select('*')
                        .eq('categoria_id', categoriaId)
                        .eq('activo', true)
                        .order('created_at', { ascending: false });

                    if (productsError) throw productsError;
                    productsData = data || [];

                } else if (material !== 'all' && categoria === 'all') {
                    // CASO 4: Filtrado SOLO por Material (Todas las categorías de un material)

                    // 1. Obtener ID del material (búsqueda insensible a mayúsculas/minúsculas)
                    const { data: materialData, error: materialError } = await supabase
                        .from('materiales')
                        .select('id')
                        .ilike('nombre', material)
                        .maybeSingle();

                    if (materialError) throw materialError;
                    if (!materialData) {
                        console.warn(`El Material '${material}' no se encontró en materiales; se buscará por texto.`);
                    }

                    // 2. Productos activos del material (relación o texto), de todas las categorías
                    productsData = await fetchProductosPorMaterial(material, materialData?.id, null);

                } else {
                    // CASO 2: Lógica de Filtrado por Material y Categoría

                    // 1. Obtener ID del material (búsqueda insensible a mayúsculas/minúsculas)
                    const { data: materialData, error: materialError } = await supabase
                        .from('materiales')
                        .select('id')
                        .ilike('nombre', material)
                        .maybeSingle();

                    if (materialError) throw materialError;
                    if (!materialData) {
                        console.warn(`El Material '${material}' no se encontró en materiales; se buscará por texto.`);
                    }

                    // 2. Obtener ID de la categoría (búsqueda insensible a mayúsculas/minúsculas)
                    const categoriaBusqueda = normalizeCategory(categoria);
                    const { data: categoriaData, error: categoriaError } = await supabase
                        .from('categorias')
                        .select('id')
                        .ilike('nombre', categoriaBusqueda)
                        .maybeSingle();

                    if (categoriaError) throw categoriaError;

                    if (!categoriaData) {
                        // Si no encuentra la categoría, mostramos lista vacía
                        console.warn(`La Categoría '${categoria}' no se encontró.`);
                        setProducts([]);
                        setLoading(false);
                        return;
                    }
                    const categoriaId = categoriaData.id;

                    // 3. Productos activos del material y la categoría (relación o texto)
                    productsData = await fetchProductosPorMaterial(material, materialData?.id, categoriaId);
                }

                setProducts(productsData.filter(esPortafolio));
            } catch (err) {
                console.error("Error al cargar productos:", err);
                // Establece el error para mostrar un mensaje claro al usuario
                setError(err.message || "Hubo un error desconocido al cargar los productos. Revisa tu conexión a Supabase y los permisos de las tablas.");
                setProducts([]);
            } finally {
                setLoading(false);
            }
        };

        fetchProducts();
    }, [material, categoria]);

    const handleSortChange = (e) => {
        setSortOrder(e.target.value);
    };

    // Lógica para ordenar los productos
    const sortedProducts = [...products].sort((a, b) => {
        switch (sortOrder) {
            case 'oldest':
                return new Date(a.created_at) - new Date(b.created_at);
            default:
                // Por defecto: ordenar por fecha de creación descendente (más nuevos primero)
                return new Date(b.created_at) - new Date(a.created_at);
        }
    });

    // Helper para formatear texto a Title Case (primera mayúscula, resto minúscula)
    const toTitleCase = (str) => {
        if (!str) return '';
        return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
    };

    // Mapeo de categorías singulares a plurales para el título
    const CATEGORY_DISPLAY_NAMES = {
        'COLLAR': 'Collares',
        'ANILLO': 'Anillos',
        'ARETE': 'Aretes',
        'PULSERA': 'Pulseras',
        'PERSONALIZADO': 'Diseños Personalizados',
        'VINCHA_TIARA': 'Vinchas y Tiaras',
        'TOBILLERA': 'Tobilleras'
    };

    // Construye el título de la página
    let pageTitle = "";
    if (material === 'all' && categoria === 'all') {
        pageTitle = "Catálogo Completo";
    } else if (material === 'all') {
        const catKey = categoria.toUpperCase();
        pageTitle = CATEGORY_DISPLAY_NAMES[catKey] || toTitleCase(categoria);
    } else if (categoria === 'all') {
        const displayMat = toTitleCase(material);
        pageTitle = `Colección ${displayMat}`;
    } else {
        const catKey = categoria.toUpperCase();
        const displayCat = CATEGORY_DISPLAY_NAMES[catKey] || toTitleCase(categoria);
        const displayMat = toTitleCase(material);
        pageTitle = `${displayCat} de ${displayMat}`;
    }

    if (loading) return <div className="text-center pt-32 text-xl font-medium">Cargando productos...</div>;

    // Renderizado del mensaje de error si hay problemas
    if (error) return (
        <div className="container mx-auto px-4 py-8 pt-24 text-center">
            <h1 className="text-3xl font-bold text-red-600 mb-4">¡Ups! Error al Cargar</h1>
            <p className="text-xl text-gray-700 mb-8">{error}</p>
            <Link to="/" className="text-indigo-500 hover:underline font-semibold">Volver a la página principal</Link>
        </div>
    );

    return (
        <div className="container mx-auto px-4 py-8 pt-24">
            {/* Top Bar: Breadcrumbs & Sort */}
            <div className="flex justify-between items-end mb-8 border-b border-gray-100 pb-2">
                <div className="text-xs md:text-sm text-gray-500 font-sans tracking-wide">
                    <Link to="/" className="hover:text-black transition-colors">INICIO</Link>
                    {material !== 'all' && (
                        <>
                            <span className="mx-2">/</span>
                            <span className="uppercase text-gray-800 font-medium">{material}</span>
                        </>
                    )}
                </div>

                <div className="flex items-center">
                    <Link
                        to={`/catalogo/${material}/all`}
                        className={`
                            text-xs md:text-sm transition-colors duration-300 font-sans uppercase tracking-wide
                            ${categoria === 'all'
                                ? 'text-black font-bold border-b 2 border-black'
                                : 'text-gray-500 hover:text-black border-b border-transparent'}
                        `}
                    >
                        Ver todo
                    </Link>
                </div>
            </div>

            {/* Main Title Centered */}
            <div className="text-center mb-8">
                <h1 className="text-3xl sm:text-4xl font-normal text-gray-900 tracking-tight font-sans">
                    {material !== 'all' ? `Colección ${material}` : pageTitle}
                </h1>
            </div>

            {/* Sub-navegación por Material */}
            <MaterialSubNavigation material={material} currentCategory={categoria} />



            {sortedProducts.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                    {sortedProducts.map((product) => {
                        const titulo = formatearTitulo(product.titulo);
                        const disponibilidad = disponibilidadProducto(product);
                        return (
                        <Link to={`/producto/${product.id}`} key={product.id} className="group block h-full">
                            <div className="bg-white shadow-sm hover:shadow-md border border-gray-100 transition-all duration-300 overflow-hidden h-full flex flex-col">
                                {/* Componente de imagen para la carga gradual. Ratio inline porque Tailwind v2 no genera aspect-[4/5] */}
                                <div className="w-full overflow-hidden bg-gray-100" style={{ aspectRatio: '4 / 5' }}>
                                    <ProductImage
                                        src={product.imagen_principal_url}
                                        alt={titulo}
                                        className="block h-full w-full object-cover"
                                    />
                                </div>

                                <div className="px-3 py-2.5 flex flex-col text-left">
                                    <h3 className="text-xs md:text-sm font-medium truncate text-black leading-snug">{titulo}</h3>
                                    <p className="text-xs md:text-sm font-normal text-gray-600 mt-1">
                                        {product.precio
                                            ? `Desde S/ ${Number(product.precio).toFixed(2)}`
                                            : 'Consultar precio'}
                                    </p>
                                    <p className={`text-[10px] font-medium uppercase tracking-wider mt-1 ${disponibilidad.tipo === 'stock' ? 'text-emerald-700' : disponibilidad.tipo === 'pedido' ? 'text-amber-700' : 'text-stone-500'}`}>
                                        {disponibilidad.label}
                                    </p>
                                </div>
                            </div>
                        </Link>
                        );
                    })}
                </div>
            ) : (
                <div className="text-center py-12 bg-gray-50 rounded-lg border border-dashed border-gray-300">
                    <p className="text-gray-500 text-lg">No hay productos ingresados.</p>
                    <Link to="/catalogo/all/all" className="text-indigo-500 hover:underline mt-4 inline-block font-medium">Ver todo el catálogo</Link>
                </div>
            )}
        </div>
    );
};

export default ProductGridPage;