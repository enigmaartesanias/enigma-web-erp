// Crea la pieza de inventario (Neon) y el vínculo web para cada pieza de stock
// que aún no tenga código ERP. No modifica Supabase ni borra nada.
import 'dotenv/config';
import { neon } from '@neondatabase/serverless';
import { createClient } from '@supabase/supabase-js';

const sql = neon(process.env.ADMIN_DATABASE_URL);
const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);

const abrev = (value, fallback = 'GEN') => {
  const clean = String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]/g, '')
    .trim()
    .toUpperCase();
  return clean ? clean.slice(0, 3) : fallback;
};

const { data: stock, error } = await supabase
  .from('productos')
  .select('id, titulo, categoria_id, material, precio, precio_local, stock_quantity, descripcion, categorias(nombre)')
  .eq('is_ready_to_ship', true)
  .order('id');
if (error) throw error;

const links = await sql`SELECT web_id FROM web_producto_vinculo`;
const yaVinculados = new Set(links.map((l) => Number(l.web_id)));
const counters = {};

let creados = 0;
let omitidos = 0;

for (const row of stock) {
  if (yaVinculados.has(Number(row.id))) {
    console.log(`- Ya vinculada: ${row.titulo}`);
    omitidos += 1;
    continue;
  }

  const categoria = row.categorias?.nombre || 'Otros';
  const material = row.material || '';
  const prefix = `${abrev(categoria, 'PRD')}-${abrev(material, 'GEN')}-`;

  if (counters[prefix] === undefined) {
    const existentes = await sql`
      SELECT codigo_usuario FROM productos_externos
      WHERE codigo_usuario LIKE ${prefix + '%'}
    `;
    counters[prefix] = existentes.reduce((max, r) => {
      const suffix = String(r.codigo_usuario || '').slice(prefix.length);
      return /^\d+$/.test(suffix) ? Math.max(max, parseInt(suffix, 10)) : max;
    }, 0);
  }
  counters[prefix] += 1;
  const codigo = `${prefix}${String(counters[prefix]).padStart(3, '0')}`;

  const precio = Number(row.precio_local ?? row.precio) || 0;
  const cantidad = Number(row.stock_quantity) || 0;

  const [erp] = await sql`
    INSERT INTO productos_externos (
      codigo_usuario, nombre, categoria, material, costo, precio,
      stock_actual, origen, imagen_url, produccion_id, tipo_inventario,
      lote, fecha_registro, estado_activo, activo, descripcion, canal_venta
    ) VALUES (
      ${codigo}, ${row.titulo}, ${categoria}, ${material},
      0, ${precio}, ${cantidad}, 'INVENTARIO_INICIAL', NULL, NULL, 'Único',
      NULL, NOW(), TRUE, TRUE, ${row.descripcion || ''}, 'ambos'
    )
    RETURNING id, codigo_usuario, stock_actual
  `;

  await sql`
    INSERT INTO web_producto_vinculo (
      web_id, codigo_usuario, origen, estado_publicacion,
      fecha_publicacion, sincronizado_at
    ) VALUES (
      ${row.id}, ${codigo}, 'web_existente', 'publicado', NOW(), NOW()
    )
    ON CONFLICT (web_id) DO NOTHING
  `;

  creados += 1;
  console.log(`+ ${codigo} · ${row.titulo} · qty ${erp.stock_actual}`);
}

const [{ total: totalLinks }] = await sql`SELECT COUNT(*)::int AS total FROM web_producto_vinculo`;
const [{ total: totalErp }] = await sql`SELECT COUNT(*)::int AS total FROM productos_externos`;

console.log(`\nCreados: ${creados} · Omitidos: ${omitidos}`);
console.log(`Neon: productos_externos=${totalErp} · vínculos=${totalLinks}`);
