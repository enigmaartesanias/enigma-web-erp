// ============================================================
// Sincronización de UNA SOLA VÍA: ERP (Neon) -> Web (Supabase)
// El ERP es dueño de cantidad, código, SKU y QR.
// Supabase nunca escribe de vuelta al ERP.
//
// El vínculo fila web <-> código de inventario vive en Neon
// (web_producto_vinculo). Así NO hace falta migrar el esquema de
// Supabase: la web sigue usando activo + stock_quantity.
// ============================================================
import { neon } from '@neondatabase/serverless';
import { supabase } from '../supabaseClient';
import { productosExternosDB } from './productosExternosNeonClient';
import { esCanalWeb, etiquetaCanal } from './canalesVenta';

const sql = neon(import.meta.env.VITE_DATABASE_URL);

export { etiquetaCanal };

const normaliza = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();

const slugify = (value) =>
  String(value || 'pieza')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'pieza';

const mapOrigen = (origenNeon) => {
  const value = normaliza(origenNeon);
  if (value === 'PRODUCCION') return 'produccion';
  if (
    value === 'INVENTARIO_INICIAL' ||
    value === 'INV_TALLER' ||
    value === 'COMPRA' ||
    value === 'AJUSTE'
  ) return 'inventario_inicial';
  return 'web_existente';
};

const mapCategoriaWeb = (nombre) => {
  const value = normaliza(nombre);
  if (value.startsWith('ANILLO')) return 'Anillo';
  if (value.startsWith('ARETE')) return 'Arete';
  if (value.startsWith('COLLAR')) return 'Collar';
  if (value.startsWith('PULSERA')) return 'Pulsera';
  if (value.startsWith('VINCHA') || value.startsWith('TIARA')) return 'Vincha';
  if (value.startsWith('TOBILLERA')) return 'Tobillera';
  return 'Personalizado';
};

// Estado público derivado de las columnas que YA existen en Supabase.
export const estadoDesdeWeb = (row, link) => {
  if (!row) return link?.estado_publicacion || 'publicado';
  if (row.activo === false) return 'borrador';
  const qty = Number(row.stock_quantity) || 0;
  if (qty <= 0) return 'agotado';
  return link?.estado_publicacion === 'agotado'
    ? 'agotado'
    : (link?.estado_publicacion || 'publicado');
};

let categoriasCache = null;
let materialesCache = null;

async function getCategoriaId(categoria) {
  if (!categoriasCache) {
    const { data, error } = await supabase.from('categorias').select('id, nombre');
    if (error) throw error;
    categoriasCache = data || [];
  }
  const objetivo = normaliza(categoria);
  const found = categoriasCache.find((c) => {
    const nombre = normaliza(c.nombre);
    return nombre === objetivo || `${nombre}S` === objetivo;
  });
  if (found) return found.id;

  // Fallback: PERSONALIZADO o la primera categoría disponible.
  const fallback = categoriasCache.find((c) => normaliza(c.nombre).startsWith('PERSONALIZADO'));
  return fallback?.id ?? categoriasCache[0]?.id ?? null;
}

async function getMaterialIdByName(nombre) {
  const objetivo = normaliza(nombre);
  if (!objetivo) return null;
  if (!materialesCache) {
    const { data, error } = await supabase.from('materiales').select('id, nombre');
    if (error) throw error;
    materialesCache = data || [];
  }
  const found = materialesCache.find((m) => {
    const nombre = normaliza(m.nombre);
    return nombre === objetivo || objetivo.startsWith(nombre);
  });
  return found?.id ?? null;
}

// ── Vínculos (Neon) ────────────────────────────────────────
export async function getVinculosWeb() {
  try {
    return await sql`
      SELECT web_id, codigo_usuario, origen, estado_publicacion,
             fecha_publicacion, sincronizado_at
      FROM web_producto_vinculo
    `;
  } catch (error) {
    console.warn('No se pudo leer web_producto_vinculo:', error.message);
    return [];
  }
}

async function getVinculoPorCodigo(codigo) {
  const [link] = await sql`
    SELECT web_id, codigo_usuario, origen, estado_publicacion, fecha_publicacion
    FROM web_producto_vinculo
    WHERE UPPER(codigo_usuario) = UPPER(${String(codigo || '').trim()})
    LIMIT 1
  `;
  return link || null;
}

export async function actualizarEstadoVinculo(webId, estado) {
  if (!['borrador', 'publicado', 'agotado'].includes(estado)) {
    throw new Error('Estado de publicación inválido.');
  }
  if (estado === 'publicado') {
    await sql`
      UPDATE web_producto_vinculo
      SET estado_publicacion = ${estado},
          fecha_publicacion = COALESCE(fecha_publicacion, NOW()),
          updated_at = NOW()
      WHERE web_id = ${webId}
    `;
    return;
  }
  await sql`
    UPDATE web_producto_vinculo
    SET estado_publicacion = ${estado}, updated_at = NOW()
    WHERE web_id = ${webId}
  `;
}

export async function desvincularWeb(webId) {
  await sql`DELETE FROM web_producto_vinculo WHERE web_id = ${webId}`;
}

// ── Lectura de la web ──────────────────────────────────────
export async function getWebProductos({ soloStock = false } = {}) {
  const [webRes, links] = await Promise.all([
    supabase
      .from('productos')
      .select('*, categorias(id, nombre), producto_material(material_id, materiales(nombre))')
      .order('id', { ascending: false }),
    getVinculosWeb(),
  ]);
  if (webRes.error) throw webRes.error;

  const porWebId = new Map(links.map((l) => [Number(l.web_id), l]));
  return (webRes.data || [])
    .filter((row) => !soloStock || row.is_ready_to_ship === true)
    .map((row) => {
      const link = porWebId.get(Number(row.id));
      return {
        ...row,
        codigo_produccion: link?.codigo_usuario || null,
        estado_publicacion: estadoDesdeWeb(row, link),
        origen: link?.origen || 'web_existente',
        fecha_publicacion: link?.fecha_publicacion || null,
        sincronizado_at: link?.sincronizado_at || null,
      };
    });
}

export async function getWebPorCodigo(codigo) {
  const link = await getVinculoPorCodigo(codigo);
  if (!link) return null;

  const { data, error } = await supabase
    .from('productos')
    .select('id, titulo, stock_quantity, precio, price_offer, imagen_principal_url, activo')
    .eq('id', link.web_id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  return {
    ...data,
    codigo_produccion: link.codigo_usuario,
    estado_publicacion: estadoDesdeWeb(data, link),
  };
}

// ── Publicación explícita (Fase 5) ─────────────────────────
// Crea el borrador en la web o actualiza cantidad/título si ya existe.
// Nunca toca foto, precio de oferta ni precio público.
export async function enviarProductoAWeb(producto, { estado = 'borrador', canal } = {}) {
  const canalDestino = canal === 'whatsapp' ? 'whatsapp' : 'web';
  if (canalDestino === 'web' && !esCanalWeb(producto?.canal_venta)) {
    throw new Error('Marca "Mostrar en la web" antes de enviarla a la web.');
  }
  const codigo = producto?.codigo_usuario;
  if (!codigo) throw new Error('La pieza no tiene código de inventario.');

  const qty = Number(producto.stock_actual) || 0;
  const categoriaId = await getCategoriaId(producto.categoria);
  const link = await getVinculoPorCodigo(codigo);

  // El ERP manda nombre, material y cantidad. Nunca precio ni foto:
  // esos los administra la web (Supabase Storage + ProductoAdmin).
  const base = {
    titulo: producto.nombre,
    stock_quantity: qty,
    // El tipo lo define el módulo: esta función siempre publica stock.
    is_ready_to_ship: true,
  };
  // Actualiza el canal solo cuando se indica explícitamente, para no
  // pisar el selector manual del panel web en reenvíos rutinarios.
  if (canal) base.canal = canalDestino;
  if (producto.material) base.material = normaliza(producto.material);
  if (categoriaId) base.categoria_id = categoriaId;

  if (link) {
    const { data: webRow, error: getError } = await supabase
      .from('productos')
      .select('id')
      .eq('id', link.web_id)
      .maybeSingle();
    if (getError) throw getError;

    if (webRow) {
      // Actualización: no cambia el estado de publicación ni el activo.
      let { data, error } = await supabase
        .from('productos')
        .update(base)
        .eq('id', link.web_id)
        .select()
        .single();
      // Si la web todavía no tiene la columna canal, reintenta sin ella.
      if (error?.code === '42703' && 'canal' in base) {
        const sinCanal = { ...base };
        delete sinCanal.canal;
        const retry = await supabase
          .from('productos')
          .update(sinCanal)
          .eq('id', link.web_id)
          .select()
          .single();
        data = retry.data;
        error = retry.error;
      }
      if (error) throw error;

      await sql`
        UPDATE web_producto_vinculo
        SET origen = ${mapOrigen(producto.origen)},
            sincronizado_at = NOW(),
            updated_at = NOW()
        WHERE web_id = ${link.web_id}
      `;

      return {
        ...data,
        codigo_produccion: codigo,
        estado_publicacion: estadoDesdeWeb(data, link),
      };
    }

    // Publicación huérfana: limpiamos el vínculo y recreamos.
    await sql`DELETE FROM web_producto_vinculo WHERE web_id = ${link.web_id}`;
  }

  const visible = estado !== 'borrador';
  if (!categoriaId) {
    throw new Error('No se encontró una categoría web para la pieza. Revisa las categorías de Supabase.');
  }

  const nuevoProducto = {
    ...base,
    canal: canalDestino,
    categoria_id: categoriaId,
    slug: `${slugify(producto.nombre)}-${Date.now()}`,
    descripcion: producto.descripcion || '',
    // Columnas obligatorias en la web actual (sin defaults).
    imagen_principal_url: '',
    imagen2_url: '',
    imagen3_url: '',
    activo: visible,
    moneda: 'USD',
    orden: 0,
    is_novedoso: false,
    shipping_info: 'Envíos a todo el Perú por Shalom y Olva Courier.',
    payment_info: 'Aceptamos Yape, Plin y Transferencias BCP / Interbank.',
    custom_order_terms: 'Piezas bajo encargo: Elaboración con el 80% de adelanto (Tiempo de taller: 4-6 días hábiles).',
    meta_descripcion: '',
    palabras_clave: '',
  };

  let { data, error } = await supabase
    .from('productos')
    .insert([nuevoProducto])
    .select()
    .single();
  // Si la web todavía no tiene la columna canal, reintenta sin ella.
  if (error?.code === '42703') {
    const sinCanal = { ...nuevoProducto };
    delete sinCanal.canal;
    const retry = await supabase
      .from('productos')
      .insert([sinCanal])
      .select()
      .single();
    data = retry.data;
    error = retry.error;
  }
  if (error) throw error;

  await sql`
    INSERT INTO web_producto_vinculo (
      web_id, codigo_usuario, origen, estado_publicacion,
      fecha_publicacion, sincronizado_at
    ) VALUES (
      ${Number(data.id)}, ${codigo}, ${mapOrigen(producto.origen)}, ${estado},
      ${estado !== 'borrador' ? new Date().toISOString() : null}, NOW()
    )
    ON CONFLICT (web_id) DO UPDATE SET
      codigo_usuario = EXCLUDED.codigo_usuario,
      origen = EXCLUDED.origen,
      estado_publicacion = EXCLUDED.estado_publicacion,
      fecha_publicacion = COALESCE(web_producto_vinculo.fecha_publicacion, EXCLUDED.fecha_publicacion),
      sincronizado_at = NOW(),
      updated_at = NOW()
  `;

  return {
    ...data,
    codigo_produccion: codigo,
    estado_publicacion: estado,
  };
}

// ── Ficha de portafolio (copia independiente de una pieza de stock) ──
// No lleva código ERP ni cantidad: es solo un modelo de referencia.
async function insertarFichaPortafolio(datos) {
  const titulo = String(datos.titulo || '').trim();
  if (!titulo) throw new Error('La pieza no tiene título.');

  const categoriaId = datos.categoria_id
    ?? await getCategoriaId(datos.categoria || 'Personalizado');
  if (!categoriaId) {
    throw new Error('No se encontró una categoría web para la ficha de portafolio.');
  }

  const material = datos.material || null;
  const materialId = datos.material_id ?? await getMaterialIdByName(material);

  // Evita duplicar si esa pieza ya tiene su ficha de portafolio.
  const { data: existentes, error: dupError } = await supabase
    .from('productos')
    .select('id, titulo, material')
    .eq('is_ready_to_ship', false)
    .ilike('titulo', titulo);
  if (dupError) throw dupError;

  const existente = (existentes || []).find(
    (row) => normaliza(row.titulo) === normaliza(titulo)
      && normaliza(row.material) === normaliza(material)
  );
  if (existente) return { ...existente, yaExistia: true };

  const precio = datos.precio === null || datos.precio === undefined
    ? null
    : Number(datos.precio);
  const slug = datos.slug
    ? `${datos.slug}-portafolio`
    : `${slugify(titulo)}-${Date.now()}`;

  const insert = {
    titulo,
    descripcion: datos.descripcion || '',
    short_description: datos.short_description || null,
    imagen_principal_url: datos.imagen_principal_url || '',
    imagen2_url: datos.imagen2_url || '',
    imagen3_url: datos.imagen3_url || '',
    categoria_id: categoriaId,
    material,
    precio: Number.isFinite(precio) ? precio : null,
    precio_local: Number.isFinite(precio) ? precio : null,
    price_offer: datos.price_offer ?? null,
    moneda: datos.moneda || 'USD',
    orden: datos.orden ?? 0,
    is_novedoso: Boolean(datos.is_novedoso),
    is_ready_to_ship: false,
    stock_quantity: 0,
    activo: datos.activo !== false,
    slug,
    shipping_info: datos.shipping_info || 'Envíos a todo el Perú por Shalom y Olva Courier.',
    payment_info: datos.payment_info || 'Aceptamos Yape, Plin y Transferencias BCP / Interbank.',
    custom_order_terms: datos.custom_order_terms || 'Piezas bajo encargo: Elaboración con el 80% de adelanto (Tiempo de taller: 4-6 días hábiles).',
    meta_descripcion: datos.meta_descripcion || '',
    palabras_clave: datos.palabras_clave || '',
    weight_grams: datos.weight_grams ?? null,
    dimensions: datos.dimensions ?? null,
    process_technique: datos.process_technique ?? null,
  };
  if (datos.created_at) insert.created_at = datos.created_at;

  let { data, error } = await supabase.from('productos').insert([insert]).select().single();
  if (error && insert.created_at) {
    // Si la tabla no permite fijar created_at, reintenta sin él.
    delete insert.created_at;
    ({ data, error } = await supabase.from('productos').insert([insert]).select().single());
  }
  if (error) throw error;

  // Copia la relación de material para que la ficha aparezca en los filtros.
  if (materialId && data?.id) {
    const { error: relError } = await supabase
      .from('producto_material')
      .insert([{ producto_id: data.id, material_id: materialId }]);
    if (relError && relError.code !== '23505') {
      console.warn('No se pudo guardar el material de la ficha de portafolio:', relError.message);
    }
  }

  return { ...data, yaExistia: false };
}

// Desde una fila de stock ya existente en Supabase.
export async function crearFichaPortafolioDesdeWeb(row) {
  return insertarFichaPortafolio({
    titulo: row.titulo,
    categoria_id: row.categoria_id,
    material: row.material,
    material_id: row.producto_material?.[0]?.material_id ?? null,
    descripcion: row.descripcion,
    short_description: row.short_description,
    imagen_principal_url: row.imagen_principal_url,
    imagen2_url: row.imagen2_url,
    imagen3_url: row.imagen3_url,
    precio: row.precio_local ?? row.precio,
    price_offer: row.price_offer,
    moneda: row.moneda,
    orden: row.orden,
    is_novedoso: row.is_novedoso,
    activo: row.activo !== false,
    slug: row.slug,
    shipping_info: row.shipping_info,
    payment_info: row.payment_info,
    custom_order_terms: row.custom_order_terms,
    meta_descripcion: row.meta_descripcion,
    palabras_clave: row.palabras_clave,
    weight_grams: row.weight_grams,
    dimensions: row.dimensions,
    process_technique: row.process_technique,
    created_at: row.created_at,
  });
}

// Desde una pieza recién creada en el ERP (aún sin foto ni precio).
export async function crearFichaPortafolioDesdeErp(producto) {
  return insertarFichaPortafolio({
    titulo: producto.nombre,
    categoria: producto.categoria || 'Personalizado',
    material: producto.material,
    precio: Number(producto.precio) || null,
    activo: false,
  });
}

// ── Cola de reintentos (Fase 8) ────────────────────────────
async function encolar(codigo, error) {
  try {
    await sql`
      INSERT INTO web_sync_pendiente (codigo_usuario, accion, ultimo_error)
      VALUES (${codigo}, 'STOCK', ${String(error || '').slice(0, 300)})
    `;
  } catch (queueError) {
    console.warn('No se pudo encolar la sincronización web:', queueError.message);
  }
}

// Actualiza cantidad/estado de una pieza ya publicada.
// No crea publicaciones: eso solo ocurre desde "Enviar a la web".
export async function sincronizarStockPorCodigo(codigo) {
  const [producto] = await sql`
    SELECT codigo_usuario, stock_actual
    FROM productos_externos
    WHERE codigo_usuario = ${codigo}
    LIMIT 1
  `;
  if (!producto) return { skipped: true, motivo: 'sin_producto' };

  const link = await getVinculoPorCodigo(codigo);
  if (!link) return { skipped: true, motivo: 'sin_publicacion' };

  const { data: webRow, error: getError } = await supabase
    .from('productos')
    .select('id, activo')
    .eq('id', link.web_id)
    .maybeSingle();
  if (getError) throw getError;
  if (!webRow) return { skipped: true, motivo: 'web_eliminada' };

  const qty = Number(producto.stock_actual) || 0;
  // Si estaba oculta (borrador o desactivada a mano), se queda oculta.
  const estabaOculta = link.estado_publicacion === 'borrador' || webRow.activo === false;
  const estado = estabaOculta ? 'borrador' : (qty > 0 ? 'publicado' : 'agotado');

  const { error } = await supabase
    .from('productos')
    .update({
      stock_quantity: qty,
      // Sigue siendo stock aunque esté agotado; solo cambia la disponibilidad.
      is_ready_to_ship: true,
      activo: !estabaOculta,
    })
    .eq('id', link.web_id);
  if (error) throw error;

  await sql`
    UPDATE web_producto_vinculo
    SET estado_publicacion = ${estado},
        sincronizado_at = NOW(),
        updated_at = NOW()
    WHERE web_id = ${link.web_id}
  `;

  return { ok: true, cantidad: qty, estado };
}

// Nunca lanza: una venta no debe bloquearse por la web.
export async function sincronizarStockSeguro(codigo) {
  if (!codigo) return { skipped: true };
  try {
    return await sincronizarStockPorCodigo(codigo);
  } catch (error) {
    console.warn(`Sync web falló para ${codigo}:`, error.message);
    await encolar(codigo, error.message);
    return { error: error.message };
  }
}

export async function sincronizarProductoPorId(productoId) {
  try {
    const [producto] = await sql`
      SELECT codigo_usuario FROM productos_externos WHERE id = ${productoId} LIMIT 1
    `;
    if (!producto) return { skipped: true };
    return await sincronizarStockSeguro(producto.codigo_usuario);
  } catch (error) {
    console.warn('Sync web por id falló:', error.message);
    return { error: error.message };
  }
}

// Se llama al abrir el ERP. Reintenta lo que quedó pendiente por caídas de red.
export async function flushWebSyncPendientes() {
  let pendientes = [];
  try {
    pendientes = await sql`
      SELECT id, codigo_usuario, intentos
      FROM web_sync_pendiente
      WHERE resuelto = FALSE
      ORDER BY created_at ASC
      LIMIT 40
    `;
  } catch (error) {
    console.warn('No se pudo leer la cola web:', error.message);
    return 0;
  }

  for (const item of pendientes) {
    try {
      await sincronizarStockPorCodigo(item.codigo_usuario);
      await sql`
        UPDATE web_sync_pendiente
        SET resuelto = TRUE, updated_at = NOW()
        WHERE id = ${item.id}
      `;
    } catch (error) {
      const intentos = Number(item.intentos) + 1;
      await sql`
        UPDATE web_sync_pendiente
        SET intentos = ${intentos},
            ultimo_error = ${String(error.message || '').slice(0, 300)},
            resuelto = ${intentos >= 5},
            updated_at = NOW()
        WHERE id = ${item.id}
      `;
    }
  }
  return pendientes.length;
}

// ── Reconciliación masiva desde la web (Fase 7) ─────────────
// Crea una pieza de inventario por cada fila web sin vínculo y guarda
// el mapa en Neon. No escribe nada en Supabase: ni fotos ni precios.
export function resumirImportacionWeb(rows = []) {
  // Solo piezas de stock. El portafolio nunca se migra a Neon.
  const pendientes = rows.filter((r) => r.is_ready_to_ship === true && !r.codigo_produccion);
  const conStock = pendientes.filter((r) => Number(r.stock_quantity) > 0);
  return {
    total: pendientes.length,
    conStock: conStock.length,
    unidades: pendientes.reduce((sum, r) => sum + (Number(r.stock_quantity) || 0), 0),
    yaVinculados: rows.length - pendientes.length,
  };
}

export async function importarWebLote(rows = []) {
  const pendientes = rows.filter((r) => r.is_ready_to_ship === true && !r.codigo_produccion);
  const resultado = [];
  const TAMANO = 20;

  for (let i = 0; i < pendientes.length; i += TAMANO) {
    const lote = pendientes.slice(i, i + TAMANO);
    const items = lote.map((row) => ({
      categoria: mapCategoriaWeb(row.categorias?.nombre || 'Personalizado'),
      material: row.material || '',
      nombre: row.titulo,
      precio: Number(row.precio_local ?? row.precio) || 0,
      costo: 0,
      cantidad: Number(row.stock_quantity) || 0,
      canal_venta: 'ambos',
      fecha: new Date().toISOString(),
      notas: 'Importado desde catálogo web existente',
    }));

    const creados = await productosExternosDB.crearInventarioInicial(items);

    for (let index = 0; index < creados.length; index += 1) {
      const fila = lote[index];
      const creado = creados[index];
      const estado = estadoDesdeWeb(fila, null);

      await sql`
        INSERT INTO web_producto_vinculo (
          web_id, codigo_usuario, origen, estado_publicacion,
          fecha_publicacion, sincronizado_at
        ) VALUES (
          ${Number(fila.id)}, ${creado.codigo}, 'web_existente', ${estado},
          ${estado === 'publicado' ? new Date().toISOString() : null}, NOW()
        )
        ON CONFLICT (web_id) DO UPDATE SET
          codigo_usuario = EXCLUDED.codigo_usuario,
          origen = EXCLUDED.origen,
          estado_publicacion = EXCLUDED.estado_publicacion,
          fecha_publicacion = COALESCE(web_producto_vinculo.fecha_publicacion, EXCLUDED.fecha_publicacion),
          sincronizado_at = NOW(),
          updated_at = NOW()
      `;

      resultado.push({
        ...creado,
        webId: fila.id,
      });
    }
  }

  return resultado;
}
