import { neon } from '@neondatabase/serverless';

const sql = neon(import.meta.env.VITE_DATABASE_URL);

// ─────────────────────────────────────────────────────────────
// Códigos: TIPO-MATERIAL-###  (ej: ARE-ALP-001)
// Sin precio, sin fecha, sin lote. Reutilizable por modelo.
// ─────────────────────────────────────────────────────────────
const abrev = (value, fallback = 'GEN') => {
  const clean = String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]/g, '')
    .trim()
    .toUpperCase();
  return clean ? clean.slice(0, 3) : fallback;
};

const prefixFor = (categoria, material) =>
  `${abrev(categoria, 'PRD')}-${abrev(material, 'GEN')}-`;

const mapProducto = (p) => {
  if (!p) return null;
  return {
    ...p,
    stock_actual: Number(p.stock_actual) || 0,
    costo: Number(p.costo) || 0,
    precio: Number(p.precio) || 0,
  };
};

async function maxSeq(prefix) {
  const rows = await sql`
    SELECT codigo_usuario
    FROM productos_externos
    WHERE codigo_usuario LIKE ${prefix + '%'}
  `;
  return rows.reduce((max, row) => {
    const suffix = String(row.codigo_usuario || '').slice(prefix.length);
    return /^\d+$/.test(suffix) ? Math.max(max, parseInt(suffix, 10)) : max;
  }, 0);
}

// ─────────────────────────────────────────────────────────────
// Ingreso de stock + movimiento, en una sola sentencia atómica.
// Si el código ya existe, suma cantidad y recalcula costo promedio.
// ─────────────────────────────────────────────────────────────
function ingresoQuery(query, data) {
  const cantidad = Math.max(0, parseInt(data.cantidad, 10) || 0);
  const costo = Number(data.costo) || 0;
  const precio = data.precio === '' || data.precio == null ? null : Number(data.precio);
  const fecha = data.fecha || new Date().toISOString();
  // null = no tocar el canal existente; nuevo código usa 'solo_whatsapp'.
  const canal = data.canal_venta ?? data.canalVenta ?? null;

  return query`
    WITH p AS (
      INSERT INTO productos_externos (
        codigo_usuario, nombre, categoria, material, costo, precio,
        stock_actual, origen, imagen_url, produccion_id, tipo_inventario,
        lote, fecha_registro, estado_activo, activo, descripcion, canal_venta
      ) VALUES (
        ${data.codigo}, ${data.nombre || data.codigo}, ${data.categoria || 'Otros'},
        ${data.material || ''}, ${costo}, ${precio || 0}, ${cantidad},
        ${data.origen || 'PRODUCCION'}, NULL, ${data.produccionId || null}, 'Único',
        ${data.lote || null}, ${fecha}, TRUE, TRUE, ${data.descripcion || ''},
        ${canal || 'solo_whatsapp'}
      )
      ON CONFLICT (codigo_usuario) DO UPDATE SET
        stock_actual = productos_externos.stock_actual + EXCLUDED.stock_actual,
        costo = CASE
          WHEN (productos_externos.stock_actual + EXCLUDED.stock_actual) > 0
          THEN ROUND(
            (
              (productos_externos.stock_actual * COALESCE(productos_externos.costo, 0))
              + (EXCLUDED.stock_actual * COALESCE(EXCLUDED.costo, 0))
            ) / (productos_externos.stock_actual + EXCLUDED.stock_actual)
          , 2)
          ELSE EXCLUDED.costo
        END,
        precio = COALESCE(NULLIF(EXCLUDED.precio, 0), productos_externos.precio),
        nombre = COALESCE(NULLIF(EXCLUDED.nombre, ''), productos_externos.nombre),
        categoria = COALESCE(NULLIF(productos_externos.categoria, ''), EXCLUDED.categoria),
        material = COALESCE(NULLIF(productos_externos.material, ''), EXCLUDED.material),
        descripcion = COALESCE(NULLIF(EXCLUDED.descripcion, ''), productos_externos.descripcion),
        lote = COALESCE(NULLIF(productos_externos.lote, ''), EXCLUDED.lote),
        canal_venta = COALESCE(${canal}, productos_externos.canal_venta),
        fecha_registro = EXCLUDED.fecha_registro,
        estado_activo = TRUE,
        activo = TRUE
      RETURNING *
    ), m AS (
      INSERT INTO producto_movimientos (
        producto_id, tipo, cantidad, saldo, costo_unitario, precio_unitario,
        lote, referencia_tipo, referencia_id, notas, fecha
      )
      SELECT
        p.id, ${data.tipo || 'ENTRADA_PRODUCCION'}, ${cantidad}, p.stock_actual,
        ${costo}, ${precio}, ${data.lote || null}, ${data.referenciaTipo || null},
        ${data.referenciaId || null}, ${data.notas || null}, ${fecha}
      FROM p
      RETURNING id
    )
    SELECT p.* FROM p
  `;
}

async function ingresarStock(data) {
  const cantidad = parseInt(data.cantidad, 10) || 0;
  if (cantidad <= 0) throw new Error('La cantidad debe ser mayor a 0.');
  const [row] = await ingresoQuery(sql, data);
  return mapProducto(row);
}

export const productosExternosDB = {
  // ── Consultas ───────────────────────────────────────────────
  async getAll() {
    const productos = await sql`
      SELECT * FROM productos_externos
      WHERE estado_activo = TRUE
      ORDER BY fecha_registro DESC NULLS LAST
    `;
    return productos.map(mapProducto);
  },

  async getAllConsolidated() {
    const productos = await sql`
      SELECT * FROM productos_externos
      WHERE estado_activo = TRUE AND stock_actual > 0
      ORDER BY fecha_registro DESC NULLS LAST, id DESC
    `;
    return productos.map(mapProducto);
  },

  async getById(id) {
    const [producto] = await sql`
      SELECT * FROM productos_externos WHERE id = ${id} LIMIT 1
    `;
    return mapProducto(producto);
  },

  async getByCodigo(codigo) {
    if (!codigo) return null;
    const [producto] = await sql`
      SELECT * FROM productos_externos
      WHERE UPPER(codigo_usuario) = UPPER(${String(codigo).trim()})
      LIMIT 1
    `;
    return mapProducto(producto);
  },

  async getByCodigoConsolidated(codigo) {
    if (!codigo) return null;
    const value = String(codigo).trim();
    const [producto] = await sql`
      SELECT * FROM productos_externos
      WHERE estado_activo = TRUE
        AND (
          UPPER(codigo_usuario) = UPPER(${value})
          OR id::text = ${value}
        )
      LIMIT 1
    `;
    return mapProducto(producto);
  },

  async search(query) {
    const term = `%${String(query || '').toLowerCase()}%`;
    const rows = await sql`
      SELECT * FROM productos_externos
      WHERE estado_activo = TRUE
        AND stock_actual > 0
        AND (
          LOWER(nombre) LIKE ${term}
          OR LOWER(codigo_usuario) LIKE ${term}
        )
      ORDER BY fecha_registro DESC
      LIMIT 10
    `;
    return rows.map(mapProducto);
  },

  async buscarPorCategoriaMaterial(categoria, material, limite = 8) {
    const rows = await sql`
      SELECT * FROM productos_externos
      WHERE estado_activo = TRUE
        AND UPPER(categoria) = UPPER(${categoria || ''})
        AND UPPER(material) = UPPER(${material || ''})
      ORDER BY fecha_registro DESC
      LIMIT ${limite}
    `;
    return rows.map(mapProducto);
  },

  // ── Códigos ─────────────────────────────────────────────────
  async getNextCodigo(categoria, material) {
    const prefix = prefixFor(categoria, material);
    const seq = (await maxSeq(prefix)) + 1;
    return { prefix, seq, codigo: `${prefix}${String(seq).padStart(3, '0')}` };
  },

  // compatibilidad con llamadas antiguas
  async getNextLote(tipoProducto, material) {
    const data = await this.getNextCodigo(tipoProducto, material);
    return { prefix: data.prefix, nextLote: null, codigoUnico: data.codigo, seq: data.seq };
  },

  async checkCodigo(codigo) {
    const [p] = await sql`
      SELECT id, stock_actual, nombre, precio, categoria, material
      FROM productos_externos
      WHERE codigo_usuario = ${String(codigo || '').toUpperCase()}
        AND estado_activo = TRUE
      LIMIT 1
    `;
    return p
      ? {
          exists: true,
          id: p.id,
          stockActual: Number(p.stock_actual) || 0,
          precio: Number(p.precio) || 0,
          nombre: p.nombre,
          categoria: p.categoria,
          material: p.material,
        }
      : { exists: false, stockActual: 0, precio: null, nombre: null };
  },

  // ── Ingresos ────────────────────────────────────────────────
  // Inventario inicial en lote (una fila por producto)
  async crearInventarioInicial(items) {
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('Agrega al menos un producto.');
    }

    const counters = {};
    const prepared = [];

    for (const item of items) {
      const prefix = prefixFor(item.categoria, item.material);
      if (counters[prefix] === undefined) {
        counters[prefix] = await maxSeq(prefix);
      }
      counters[prefix] += 1;

      prepared.push({
        ...item,
        codigo: `${prefix}${String(counters[prefix]).padStart(3, '0')}`,
        tipo: 'INICIAL',
        origen: 'INVENTARIO_INICIAL',
        referenciaTipo: 'MANUAL',
        notas: item.notas || 'Inventario inicial',
      });
    }

    await sql.transaction(prepared.map((item) => ingresoQuery(sql, item)));
    return prepared.map((item) => ({ codigo: item.codigo, nombre: item.nombre }));
  },

  // Ingreso desde producción (o reposición)
  async enviarAStock(data) {
    return ingresarStock({
      ...data,
      tipo: data.tipo || 'ENTRADA_PRODUCCION',
      referenciaTipo: data.referenciaTipo || 'PRODUCCION',
      referenciaId: data.referenciaId || data.produccionId || null,
      origen: data.origen || 'PRODUCCION',
    });
  },

  // Alta simple (compatibilidad con formularios existentes)
  async create(data) {
    const cantidad = parseInt(data.stock_actual ?? data.cantidad, 10) || 0;
    if (cantidad > 0) {
      return ingresarStock({
        codigo: data.codigo_usuario || data.codigo,
        nombre: data.nombre,
        categoria: data.categoria,
        material: data.material,
        costo: data.costo,
        precio: data.precio,
        cantidad,
        tipo: data.tipoMovimiento || 'INICIAL',
        origen: data.origen || 'INVENTARIO_INICIAL',
        lote: data.lote,
        canal_venta: data.canal_venta || data.canalVenta || null,
        referenciaTipo: 'MANUAL',
        notas: data.notas || null,
      });
    }

    const [producto] = await sql`
      INSERT INTO productos_externos (
        codigo_usuario, nombre, categoria, material, costo, precio,
        stock_actual, origen, imagen_url, tipo_inventario, lote,
        estado_activo, activo, descripcion, canal_venta
      ) VALUES (
        ${data.codigo_usuario || data.codigo}, ${data.nombre}, ${data.categoria || 'Otros'},
        ${data.material || ''}, ${Number(data.costo) || 0}, ${Number(data.precio) || 0},
        0, ${data.origen || 'INVENTARIO_INICIAL'}, NULL, 'Único',
        ${data.lote || null}, TRUE, TRUE, ${data.descripcion || ''},
        ${data.canal_venta || 'solo_whatsapp'}
      )
      RETURNING *
    `;
    return mapProducto(producto);
  },

  // Compatibilidad: recibía stock_actual y agrupaba por precio.
  // Ahora suma stock al código indicado y registra ENTRADA_COMPRA.
  async upsertGrupal(data) {
    return ingresarStock({
      codigo: data.codigo_usuario || data.codigo,
      nombre: data.nombre,
      categoria: data.categoria,
      material: data.material,
      costo: data.costo,
      precio: data.precio,
      cantidad: parseInt(data.stock_actual ?? data.cantidad, 10) || 0,
      tipo: 'ENTRADA_COMPRA',
      origen: data.origen || 'COMPRA',
      canal_venta: data.canal_venta || data.canalVenta || null,
      referenciaTipo: 'COMPRA',
      notas: data.descripcion || null,
    });
  },

  // ── Ajustes y salidas ───────────────────────────────────────
  async ajustarStock(id, cantidad, motivo) {
    const delta = parseInt(cantidad, 10);
    if (!delta) throw new Error('El ajuste no puede ser 0.');

    const [row] = await sql`
      WITH p AS (
        UPDATE productos_externos
        SET stock_actual = stock_actual + ${delta}
        WHERE id = ${id} AND stock_actual + ${delta} >= 0
        RETURNING *
      ), m AS (
        INSERT INTO producto_movimientos (
          producto_id, tipo, cantidad, saldo, costo_unitario, precio_unitario,
          notas, fecha
        )
        SELECT id, 'AJUSTE', ${delta}, stock_actual, costo, precio,
               ${motivo || 'Ajuste manual'}, NOW()
        FROM p
        RETURNING id
      )
      SELECT * FROM p
    `;

    if (!row) {
      throw new Error('El ajuste dejaría el stock en negativo o el producto no existe.');
    }
    return mapProducto(row);
  },

  async registrarSalida(productoId, cantidad, precioUnitario, referenciaId) {
    const qty = parseInt(cantidad, 10) || 0;
    if (qty <= 0) throw new Error('La cantidad debe ser mayor a 0.');

    const [row] = await sql`
      WITH p AS (
        UPDATE productos_externos
        SET stock_actual = stock_actual - ${qty}
        WHERE id = ${productoId} AND stock_actual >= ${qty}
        RETURNING *
      ), m AS (
        INSERT INTO producto_movimientos (
          producto_id, tipo, cantidad, saldo, costo_unitario, precio_unitario,
          referencia_tipo, referencia_id, fecha
        )
        SELECT id, 'SALIDA_VENTA', ${-qty}, stock_actual, costo, ${precioUnitario},
               'VENTA', ${referenciaId || null}, NOW()
        FROM p
        RETURNING id
      )
      SELECT * FROM p
    `;

    if (!row) throw new Error('Stock insuficiente.');
    return mapProducto(row);
  },

  async registrarDevolucion(productoId, cantidad, referenciaId) {
    const qty = parseInt(cantidad, 10) || 0;
    if (qty <= 0) throw new Error('La cantidad debe ser mayor a 0.');

    const [row] = await sql`
      WITH p AS (
        UPDATE productos_externos
        SET stock_actual = stock_actual + ${qty}
        WHERE id = ${productoId}
        RETURNING *
      ), m AS (
        INSERT INTO producto_movimientos (
          producto_id, tipo, cantidad, saldo, costo_unitario, precio_unitario,
          referencia_tipo, referencia_id, fecha
        )
        SELECT id, 'DEVOLUCION', ${qty}, stock_actual, costo, precio,
               'VENTA', ${referenciaId || null}, NOW()
        FROM p
        RETURNING id
      )
      SELECT * FROM p
    `;

    if (!row) throw new Error('Producto no encontrado.');
    return mapProducto(row);
  },

  async getMovimientos(productoId, limite = 100) {
    return await sql`
      SELECT * FROM producto_movimientos
      WHERE producto_id = ${productoId}
      ORDER BY fecha DESC, id DESC
      LIMIT ${limite}
    `;
  },

  // ── Edición / baja ──────────────────────────────────────────
  async update(id, data) {
    const [producto] = await sql`
      UPDATE productos_externos SET
        codigo_usuario = ${data.codigo_usuario},
        nombre = ${data.nombre},
        categoria = ${data.categoria},
        material = ${data.material || ''},
        costo = ${Number(data.costo) || 0},
        precio = ${Number(data.precio) || 0},
        descripcion = ${data.descripcion || ''},
        precio_adicional = ${data.precio_adicional || null},
        lote = ${data.lote || null},
        canal_venta = ${data.canal_venta || 'solo_whatsapp'},
        imagen_url = NULL
      WHERE id = ${id}
      RETURNING *
    `;
    return mapProducto(producto);
  },

  async setCanalVenta(id, canal) {
    const permitidos = ['solo_whatsapp', 'web', 'ambos'];
    if (!permitidos.includes(canal)) {
      throw new Error('Canal de venta inválido.');
    }
    const [producto] = await sql`
      UPDATE productos_externos
      SET canal_venta = ${canal}
      WHERE id = ${id}
      RETURNING *
    `;
    return mapProducto(producto);
  },

  async archivar(id) {
    const [producto] = await sql`
      UPDATE productos_externos
      SET estado_activo = FALSE, activo = FALSE
      WHERE id = ${id}
      RETURNING *
    `;
    return mapProducto(producto);
  },

  async delete(id) {
    try {
      return await sql`DELETE FROM productos_externos WHERE id = ${id} RETURNING *`;
    } catch (error) {
      if (String(error.message || '').includes('foreign key')) {
        throw new Error('No se puede borrar: el producto tiene ventas asociadas. Archívalo en su lugar.');
      }
      throw error;
    }
  },

  async incrementStock(id, cantidad) {
    return this.ajustarStock(id, cantidad, 'Incremento manual');
  },
};
