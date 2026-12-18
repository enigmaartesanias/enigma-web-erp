// Verificación de solo lectura del vínculo ERP (Neon) ↔ Web (Supabase).
// No escribe ni modifica datos.
import 'dotenv/config';
import { neon } from '@neondatabase/serverless';
import { createClient } from '@supabase/supabase-js';

const sql = neon(process.env.VITE_DATABASE_URL);
const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);

const columnas = await sql.query(
  `SELECT column_name, data_type
   FROM information_schema.columns
   WHERE table_name = 'web_producto_vinculo'
   ORDER BY ordinal_position`
);

const [{ total: totalLinks }] = await sql`SELECT COUNT(*)::int AS total FROM web_producto_vinculo`;
const colaLinks = await sql`SELECT * FROM web_producto_vinculo ORDER BY web_id LIMIT 5`;

const [privilegios] = await sql`
  SELECT
    current_user AS rol,
    has_table_privilege(current_user, 'web_producto_vinculo', 'INSERT') AS vinculo_insert,
    has_table_privilege(current_user, 'web_producto_vinculo', 'UPDATE') AS vinculo_update,
    has_table_privilege(current_user, 'web_sync_pendiente', 'INSERT') AS cola_insert,
    has_table_privilege(current_user, 'web_sync_pendiente', 'UPDATE') AS cola_update
`;

const { count: totalWeb, error: webError } = await supabase
  .from('productos')
  .select('id', { count: 'exact', head: true });
if (webError) throw webError;

const { data: webRows, error: rowsError } = await supabase
  .from('productos')
  .select('id, titulo, activo, is_ready_to_ship, stock_quantity, precio, precio_local, price_offer, material, categorias(nombre)')
  .order('id', { ascending: true });
if (rowsError) throw rowsError;

const links = await sql`SELECT web_id, codigo_usuario FROM web_producto_vinculo`;
const linkedIds = new Set(links.map((l) => Number(l.web_id)));

const erp = await sql`
  SELECT codigo_usuario, nombre, canal_venta, stock_actual, precio
  FROM productos_externos
  WHERE estado_activo = TRUE
`;
const erpCodes = new Set(erp.map((p) => String(p.codigo_usuario || '').toUpperCase()));
const linkCodes = new Set(links.map((l) => String(l.codigo_usuario || '').toUpperCase()));

const erpSinWeb = erp.filter(
  (p) => ['web', 'ambos'].includes(p.canal_venta) && !linkCodes.has(String(p.codigo_usuario).toUpperCase())
);
const webStock = webRows.filter((r) => r.is_ready_to_ship === true);
const webPortafolio = webRows.filter((r) => r.is_ready_to_ship !== true);
const webSinVinculo = webStock.filter((r) => !linkedIds.has(Number(r.id)));
const huerfanos = links.filter((l) => !erpCodes.has(String(l.codigo_usuario).toUpperCase()));

const diferencias = [];
for (const link of links) {
  const row = webRows.find((r) => Number(r.id) === Number(link.web_id));
  const p = erp.find((e) => String(e.codigo_usuario).toUpperCase() === String(link.codigo_usuario).toUpperCase());
  if (row && p && Number(row.stock_quantity || 0) !== Number(p.stock_actual || 0)) {
    diferencias.push({ codigo: link.codigo_usuario, web: row.stock_quantity, erp: p.stock_actual });
  }
}

const activos = webRows.filter((r) => r.activo !== false).length;
const conStock = webRows.filter((r) => Number(r.stock_quantity) > 0).length;

console.log('=== web_producto_vinculo ===');
console.log('columnas:', columnas.map((c) => `${c.column_name}:${c.data_type}`).join(', '));
console.log('filas:', totalLinks);
console.log('permisos app:', privilegios);
console.log('muestra:', colaLinks);

console.log('\n=== Supabase productos ===');
console.log('total:', totalWeb, '| portafolio:', webPortafolio.length, '| stock:', webStock.length);
console.log('stock sin vínculo:', webSinVinculo.length);
console.log('muestra stock sin vínculo:', webSinVinculo.slice(0, 5).map((r) => ({
  id: r.id,
  titulo: r.titulo,
  activo: r.activo,
  stock: r.stock_quantity,
  categoria: r.categorias?.nombre || null,
})));

console.log('\n=== ERP ===');
console.log('piezas activas:', erp.length);
console.log('canal web/ambos sin vínculo:', erpSinWeb.length);
console.log('muestra:', erpSinWeb.slice(0, 5).map((p) => ({
  codigo: p.codigo_usuario,
  nombre: p.nombre,
  canal: p.canal_venta,
  stock: p.stock_actual,
})));

console.log('\n=== Comparación ===');
console.log('códigos huérfanos:', huerfanos.length);
console.log('diferencias de cantidad:', diferencias.length);
if (diferencias.length) console.log(diferencias.slice(0, 10));
