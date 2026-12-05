import { neon } from '@neondatabase/serverless';

const sql = neon(import.meta.env.VITE_DATABASE_URL);

const round4 = (n) => Math.round((Number(n) || 0) * 10000) / 10000;

const normalizarTexto = (s) => String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();

const aFechaISO = (valor) => {
    if (!valor) return '';
    if (typeof valor === 'string') return valor.substring(0, 10);
    const d = new Date(valor);
    if (Number.isNaN(d.getTime())) return '';
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const hoyISO = () => aFechaISO(new Date());

const factorUnidad = (unidad) => (String(unidad || '').toLowerCase().startsWith('gramo') ? 100 : 1);

const generarCodigo = (prefijo) => {
    const fecha = new Date();
    const y = fecha.getFullYear().toString().slice(-2);
    const m = String(fecha.getMonth() + 1).padStart(2, '0');
    const d = String(fecha.getDate()).padStart(2, '0');
    const rnd = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    return `${prefijo}-${y}${m}${d}-${rnd}`;
};

export const materialesDB = {
    // ============================================================
    // CATÁLOGO
    // ============================================================
    async getMetales(incluirInactivos = false) {
        const rows = incluirInactivos
            ? await sql`
                SELECT id, nombre, unidad, orden, activo, categoria,
                       precio_gramo, precio_100g, costo_promedio_100g,
                       stock_actual, stock_minimo
                FROM materiales
                ORDER BY orden ASC, nombre ASC
            `
            : await sql`
                SELECT id, nombre, unidad, orden, activo, categoria,
                       precio_gramo, precio_100g, costo_promedio_100g,
                       stock_actual, stock_minimo
                FROM materiales
                WHERE activo = true
                ORDER BY orden ASC, nombre ASC
            `;
        return rows.map(normalizarMaterial);
    },

    async getStock() {
        const rows = await sql`
            SELECT id, nombre, unidad, orden, activo, categoria,
                   precio_gramo, precio_100g, costo_promedio_100g,
                   stock_actual, stock_minimo
            FROM materiales
            WHERE activo = true
            ORDER BY categoria ASC, orden ASC, nombre ASC
        `;
        return rows.map((r) => {
            const mat = normalizarMaterial(r);
            const factor = factorUnidad(mat.unidad);
            mat.valor_stock = round4((mat.stock_actual / factor) * mat.costo_promedio_100g);
            return mat;
        });
    },

    async getMaterialByNombre(nombre) {
        const [row] = await sql`
            SELECT id, nombre, unidad, orden, activo, categoria,
                   precio_gramo, precio_100g, costo_promedio_100g,
                   stock_actual, stock_minimo
            FROM materiales
            WHERE UPPER(TRIM(nombre)) = UPPER(TRIM(${nombre}))
            LIMIT 1
        `;
        if (row) return normalizarMaterial(row);

        const todos = await sql`
            SELECT id, nombre, unidad, orden, activo, categoria,
                   precio_gramo, precio_100g, costo_promedio_100g,
                   stock_actual, stock_minimo
            FROM materiales
        `;
        const buscado = normalizarTexto(nombre);
        const encontrado = todos.find((m) => normalizarTexto(m.nombre) === buscado);
        return encontrado ? normalizarMaterial(encontrado) : null;
    },

    async createMetal({ nombre, unidad = 'Gramos', precio_100g = 0, categoria = 'METAL', orden = 99, stock_minimo = 0 }) {
        const nombreNormalizado = String(nombre || '').toUpperCase().trim();
        const [metal] = await sql`
            INSERT INTO materiales (nombre, unidad, precio_gramo, precio_100g, categoria, orden, stock_minimo, activo)
            VALUES (
                ${nombreNormalizado},
                ${unidad},
                ${round4(Number(precio_100g) / 100)},
                ${round4(precio_100g)},
                ${categoria || 'METAL'},
                ${Number(orden) || 99},
                ${round4(stock_minimo)},
                true
            )
            RETURNING *
        `;
        return metal;
    },

    async updateMetal(id, data) {
        const [metal] = await sql`
            UPDATE materiales SET
                nombre = ${String(data.nombre || '').toUpperCase().trim()},
                unidad = ${data.unidad || 'Gramos'},
                categoria = ${data.categoria || 'METAL'},
                precio_100g = ${round4(data.precio_100g)},
                precio_gramo = ${round4(Number(data.precio_100g) / 100)},
                orden = ${Number(data.orden) || 99},
                stock_minimo = ${round4(data.stock_minimo)},
                activo = ${data.activo !== false},
                updated_at = NOW()
            WHERE id = ${id}
            RETURNING *
        `;
        return metal;
    },

    async deleteMetal(id) {
        await sql`UPDATE materiales SET activo = false, updated_at = NOW() WHERE id = ${id}`;
    },

    // ============================================================
    // MOVIMIENTOS
    // ============================================================
    async crearMovimiento({ material_id, tipo, cantidad, precio_100g = 0, fecha, observaciones, codigo, produccion_id }) {
        const material = await this._getMaterialById(material_id);
        if (!material) throw new Error('Material no encontrado');

        const qty = round4(cantidad);
        const price = round4(precio_100g);
        const factor = factorUnidad(material.unidad);

        if (tipo !== 'AJUSTE' && qty <= 0) {
            throw new Error('La cantidad debe ser mayor a 0');
        }
        if (tipo === 'AJUSTE' && qty === 0) {
            throw new Error('El ajuste no puede ser 0');
        }

        if (tipo === 'CONSUMO' || tipo === 'AJUSTE') {
            const stock = Number(material.stock_actual) || 0;
            if (tipo === 'CONSUMO' && qty > stock + 1e-6) {
                throw new Error(`Stock insuficiente de ${material.nombre}: disponible ${stock.toFixed(2)} ${material.unidad}, requiere ${qty.toFixed(2)}`);
            }
            if (tipo === 'AJUSTE' && stock + qty < -1e-6) {
                throw new Error(`El ajuste dejaría stock negativo en ${material.nombre}`);
            }
        }

        const avg = Number(material.costo_promedio_100g) || Number(material.precio_100g) || 0;
        const costoTotal = round4((Math.abs(qty) / factor) * (tipo === 'INICIAL' || tipo === 'COMPRA' ? price : avg));

        const [mov] = await sql`
            INSERT INTO materiales_movimientos
                (material_id, tipo, codigo, fecha, cantidad, precio_100g, costo_total, produccion_id, observaciones)
            VALUES (
                ${material_id},
                ${tipo},
                ${codigo || generarCodigo(tipo.substring(0, 3))},
                ${fecha || hoyISO()},
                ${qty},
                ${price},
                ${costoTotal},
                ${produccion_id || null},
                ${observaciones || null}
            )
            RETURNING *
        `;

        if (tipo === 'INICIAL' || tipo === 'COMPRA') {
            await sql`UPDATE materiales SET updated_at = NOW() WHERE id = ${material_id}`;
        }

        await this.recalcularMaterial(material_id);
        return mov;
    },

    async crearMovimientos(lineas, { tipo, fecha, observaciones } = {}) {
        const resultados = [];
        for (const linea of lineas) {
            resultados.push(await this.crearMovimiento({
                material_id: linea.material_id,
                tipo,
                cantidad: linea.cantidad,
                precio_100g: linea.precio_100g,
                fecha,
                observaciones: linea.observaciones || observaciones,
                codigo: linea.codigo
            }));
        }
        return resultados;
    },

    async getMovimientos({ desde, hasta, tipo, material_id } = {}) {
        const tipoFiltro = tipo || null;
        const materialFiltro = material_id ? Number(material_id) : null;
        const rows = await sql`
            SELECT
                m.*,
                mat.nombre AS material_nombre,
                mat.unidad AS material_unidad
            FROM materiales_movimientos m
            INNER JOIN materiales mat ON mat.id = m.material_id
            WHERE (${desde || null}::date IS NULL OR m.fecha >= ${desde || null}::date)
              AND (${hasta || null}::date IS NULL OR m.fecha <= ${hasta || null}::date)
              AND (${tipoFiltro}::text IS NULL OR m.tipo = ${tipoFiltro})
              AND (${materialFiltro}::int IS NULL OR m.material_id = ${materialFiltro})
            ORDER BY m.fecha DESC, m.created_at DESC, m.id DESC
        `;
        return rows.map((r) => ({
            ...r,
            fecha: aFechaISO(r.fecha),
            cantidad: Number(r.cantidad) || 0,
            precio_100g: Number(r.precio_100g) || 0,
            costo_total: Number(r.costo_total) || 0
        }));
    },

    async anularMovimiento(id) {
        const [mov] = await sql`SELECT * FROM materiales_movimientos WHERE id = ${id}`;
        if (!mov) throw new Error('Movimiento no encontrado');
        if (mov.anulado) return mov;
        if (mov.tipo === 'CONSUMO') {
            throw new Error('El consumo se anula desde la producción, no manualmente');
        }
        await sql`UPDATE materiales_movimientos SET anulado = true WHERE id = ${id}`;
        await this.recalcularMaterial(mov.material_id);
        return mov;
    },

    async actualizarMovimiento(id, { fecha, cantidad, precio_100g, observaciones }) {
        const [mov] = await sql`SELECT * FROM materiales_movimientos WHERE id = ${id}`;
        if (!mov) throw new Error('Movimiento no encontrado');
        if (mov.anulado) throw new Error('El movimiento está anulado');
        if (mov.tipo === 'CONSUMO') throw new Error('El consumo no se edita manualmente');

        const material = await this._getMaterialById(mov.material_id);
        const qty = round4(cantidad);
        const price = round4(precio_100g);
        const factor = factorUnidad(material.unidad);
        const costoTotal = round4((Math.abs(qty) / factor) * price);

        await sql`
            UPDATE materiales_movimientos SET
                fecha = ${fecha || mov.fecha},
                cantidad = ${qty},
                precio_100g = ${price},
                costo_total = ${costoTotal},
                observaciones = ${observaciones || null}
            WHERE id = ${id}
        `;

        if (mov.tipo === 'INICIAL' || mov.tipo === 'COMPRA') {
            await sql`UPDATE materiales SET updated_at = NOW() WHERE id = ${mov.material_id}`;
        }

        await this.recalcularMaterial(mov.material_id);
    },

    // Recalcula stock y costo promedio desde cero usando los movimientos vigentes.
    async recalcularMaterial(materialId) {
        const [material] = await sql`
            SELECT id, unidad FROM materiales WHERE id = ${materialId}
        `;
        if (!material) return;

        const factor = factorUnidad(material.unidad);
        const movs = await sql`
            SELECT tipo, cantidad, precio_100g
            FROM materiales_movimientos
            WHERE material_id = ${materialId} AND anulado = false
            ORDER BY fecha ASC, created_at ASC, id ASC
        `;

        let stock = 0;
        let valor = 0;
        let avg = 0;
        let ultimoPrecio = null;

        for (const m of movs) {
            const qty = Number(m.cantidad) || 0;
            const price = Number(m.precio_100g) || 0;

            if (m.tipo === 'INICIAL' || m.tipo === 'COMPRA') {
                stock += qty;
                valor += (qty / factor) * price;
                avg = stock > 0 ? (valor / stock) * factor : price;
                ultimoPrecio = price;
            } else if (m.tipo === 'CONSUMO') {
                stock -= qty;
                valor -= (qty / factor) * avg;
                if (stock <= 0) {
                    stock = 0;
                    valor = 0;
                }
            } else if (m.tipo === 'REVERSION') {
                stock += qty;
                valor += (qty / factor) * avg;
            } else if (m.tipo === 'AJUSTE') {
                stock += qty;
                if (stock <= 0) {
                    stock = 0;
                    valor = 0;
                } else {
                    valor = (stock / factor) * avg;
                }
            }
        }

        await sql`
            UPDATE materiales SET
                stock_actual = ${round4(stock)},
                costo_promedio_100g = ${round4(avg)},
                precio_100g = COALESCE(${ultimoPrecio === null ? null : round4(ultimoPrecio)}, precio_100g),
                updated_at = NOW()
            WHERE id = ${materialId}
        `;
    },

    // ============================================================
    // PRODUCCIÓN
    // ============================================================
    async registrarConsumoProduccion({ produccionId, materialNombre, pesoGramos, mermaPorcentaje }) {
        const material = await this.getMaterialByNombre(materialNombre);
        if (!material) {
            throw new Error(`El material "${materialNombre}" no existe en el catálogo`);
        }

        const peso = round4(pesoGramos);
        if (peso <= 0) return null;

        const mermaPct = Number(mermaPorcentaje) || 0;
        const factor = factorUnidad(material.unidad);
        const stock = Number(material.stock_actual) || 0;
        const avg = Number(material.costo_promedio_100g) || Number(material.precio_100g) || 0;

        const pesoConMerma = round4(peso * (1 + mermaPct / 100));
        const mermaGramos = round4(pesoConMerma - peso);

        if (pesoConMerma > stock + 1e-6) {
            throw new Error(`Stock insuficiente de ${material.nombre}: disponible ${stock.toFixed(2)} ${material.unidad}, requiere ${pesoConMerma.toFixed(2)}`);
        }

        const costoBase = round4((peso / factor) * avg);
        const costoMerma = round4((mermaGramos / factor) * avg);
        const costoTotal = round4(costoBase + costoMerma);

        await sql`
            INSERT INTO materiales_movimientos
                (material_id, tipo, codigo, fecha, cantidad, precio_100g, costo_total, produccion_id, observaciones)
            VALUES (
                ${material.id}, 'CONSUMO', ${generarCodigo('CON')}, CURRENT_DATE,
                ${pesoConMerma}, ${avg}, ${costoTotal}, ${produccionId},
                ${`Consumo producción #${produccionId} (${peso} g + ${mermaPct}% merma)`}
            )
        `;

        await sql`DELETE FROM produccion_materiales WHERE produccion_id = ${produccionId}`;
        await sql`
            INSERT INTO produccion_materiales
                (produccion_id, material_id, nombre_material, cantidad_gramos,
                 precio_100g, costo_base, merma_porcentaje, merma_gramos, costo_merma, costo_total)
            VALUES (
                ${produccionId}, ${material.id}, ${material.nombre}, ${peso},
                ${avg}, ${costoBase}, ${mermaPct}, ${mermaGramos}, ${costoMerma}, ${costoTotal}
            )
        `;

        await this.recalcularMaterial(material.id);

        return {
            material,
            precio_100g: avg,
            peso,
            merma_porcentaje: mermaPct,
            peso_con_merma: pesoConMerma,
            merma_gramos: mermaGramos,
            costo_base: costoBase,
            costo_merma: costoMerma,
            costo_total: costoTotal
        };
    },

    async revertirConsumoProduccion(produccionId) {
        const movs = await sql`
            SELECT id, material_id
            FROM materiales_movimientos
            WHERE produccion_id = ${produccionId} AND tipo = 'CONSUMO' AND anulado = false
        `;
        if (!movs.length) {
            await sql`DELETE FROM produccion_materiales WHERE produccion_id = ${produccionId}`;
            return;
        }

        await sql`
            UPDATE materiales_movimientos
            SET anulado = true
            WHERE produccion_id = ${produccionId} AND tipo = 'CONSUMO' AND anulado = false
        `;

        await sql`DELETE FROM produccion_materiales WHERE produccion_id = ${produccionId}`;

        const ids = [...new Set(movs.map((m) => m.material_id))];
        for (const id of ids) {
            await this.recalcularMaterial(id);
        }
    },

    async getConsumosProduccion({ desde, hasta } = {}) {
        const rows = await sql`
            SELECT pm.*, pt.nombre_producto, pt.codigo_correlativo
            FROM produccion_materiales pm
            INNER JOIN produccion_taller pt ON pt.id_produccion = pm.produccion_id
            WHERE (${desde || null}::date IS NULL OR pm.created_at::date >= ${desde || null}::date)
              AND (${hasta || null}::date IS NULL OR pm.created_at::date <= ${hasta || null}::date)
            ORDER BY pm.created_at DESC
        `;
        return rows.map((r) => ({
            ...r,
            fecha: aFechaISO(r.created_at),
            cantidad_gramos: Number(r.cantidad_gramos) || 0,
            precio_100g: Number(r.precio_100g) || 0,
            costo_base: Number(r.costo_base) || 0,
            merma_porcentaje: Number(r.merma_porcentaje) || 0,
            merma_gramos: Number(r.merma_gramos) || 0,
            costo_merma: Number(r.costo_merma) || 0,
            costo_total: Number(r.costo_total) || 0
        }));
    },

    async _getMaterialById(id) {
        const [row] = await sql`
            SELECT id, nombre, unidad, orden, activo, categoria,
                   precio_gramo, precio_100g, costo_promedio_100g,
                   stock_actual, stock_minimo
            FROM materiales WHERE id = ${id}
        `;
        return row ? normalizarMaterial(row) : null;
    },

    // ============================================================
    // COMPATIBILIDAD CON EL FLUJO ANTIGUO (sin proveedores)
    // ============================================================
    async getAllItems() {
        return await sql`
            SELECT mi.*, mc.fecha_compra, mc.codigo_compra
            FROM materiales_items mi
            INNER JOIN materiales_compras mc ON mi.compra_id = mc.id
            ORDER BY mc.fecha_compra DESC, mc.fecha_registro DESC
        `;
    },

    async delete(id) {
        await sql`DELETE FROM materiales_compras WHERE id = ${id}`;
    }
};

function normalizarMaterial(r) {
    return {
        ...r,
        precio_gramo: Number(r.precio_gramo) || 0,
        precio_100g: Number(r.precio_100g) || 0,
        costo_promedio_100g: Number(r.costo_promedio_100g) || 0,
        stock_actual: Number(r.stock_actual) || 0,
        stock_minimo: Number(r.stock_minimo) || 0,
        orden: Number(r.orden) || 0
    };
}

// Compatibilidad con el módulo anterior de compras de materiales.
export const materialesItemsDB = {
    async createBatch() {
        throw new Error('El flujo antiguo de compras de materiales fue reemplazado por movimientos.');
    },
    async getByCompraId(compraId) {
        return await sql`SELECT * FROM materiales_items WHERE compra_id = ${compraId} ORDER BY fecha_registro`;
    },
    async deleteByCompraId(compraId) {
        await sql`DELETE FROM materiales_items WHERE compra_id = ${compraId}`;
    }
};

export function generarCodigoMaterial() {
    return generarCodigo('MAT');
}

export function generarCodigoMovimiento(tipo = 'MOV') {
    return generarCodigo(String(tipo).substring(0, 3).toUpperCase());
}
