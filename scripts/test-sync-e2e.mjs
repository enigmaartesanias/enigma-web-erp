// Prueba E2E controlada y autolimpiante del flujo de cantidad ERP (Neon) -> Web (Supabase).
// Crea una pieza temporal, simula ventas y verifica que ambas cantidades coincidan.
// Al final elimina la pieza, el vínculo y la fila web de prueba.
import 'dotenv/config';
import { neon } from '@neondatabase/serverless';
import { createClient } from '@supabase/supabase-js';

const sql = neon(process.env.ADMIN_DATABASE_URL);
const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);

const CODE = `TEST-SYNC-${Date.now().toString().slice(-6)}`;
const { data: categorias, error: catError } = await supabase
  .from('categorias')
  .select('id, nombre');
if (catError) throw catError;
const categoria = categorias.find((c) => String(c.nombre).toUpperCase().startsWith('PERSONALIZADO'))
  || categorias[0];

let webId = null;
let creada = false;

const leerWeb = async () => {
  const { data, error } = await supabase
    .from('productos')
    .select('stock_quantity, is_ready_to_ship, activo')
    .eq('id', webId)
    .single();
  if (error) throw error;
  return data;
};

const leerErp = async () => {
  const [p] = await sql`
    SELECT stock_actual FROM productos_externos WHERE codigo_usuario = ${CODE}
  `;
  return Number(p?.stock_actual) || 0;
};

const sincronizar = async () => {
  const qty = await leerErp();
  const [link] = await sql`
    SELECT estado_publicacion FROM web_producto_vinculo WHERE web_id = ${webId}
  `;
  const estabaOculta = link?.estado_publicacion === 'borrador';
  const estado = estabaOculta ? 'borrador' : (qty > 0 ? 'publicado' : 'agotado');

  const { error } = await supabase
    .from('productos')
    .update({ stock_quantity: qty, is_ready_to_ship: qty > 0, activo: !estabaOculta })
    .eq('id', webId);
  if (error) throw error;

  await sql`
    UPDATE web_producto_vinculo
    SET estado_publicacion = ${estado}, sincronizado_at = NOW(), updated_at = NOW()
    WHERE web_id = ${webId}
  `;

  const web = await leerWeb();
  return { qty, estado, web };
};

try {
  const { data: webRow, error: webError } = await supabase
    .from('productos')
    .insert([{
      titulo: `__TEST_SYNC__ ${CODE}`,
      categoria_id: categoria.id,
      slug: `test-sync-${CODE.toLowerCase()}`,
      descripcion: '',
      imagen_principal_url: '',
      imagen2_url: '',
      imagen3_url: '',
      activo: false,
      moneda: 'USD',
      orden: 0,
      is_novedoso: false,
      stock_quantity: 0,
      is_ready_to_ship: false,
      shipping_info: 'Envíos a todo el Perú por Shalom y Olva Courier.',
      payment_info: 'Aceptamos Yape, Plin y Transferencias BCP / Interbank.',
      custom_order_terms: 'Piezas bajo encargo: Elaboración con el 80% de adelanto (Tiempo de taller: 4-6 días hábiles).',
      meta_descripcion: '',
      palabras_clave: '',
    }])
    .select('id')
    .single();
  if (webError) throw webError;
  webId = webRow.id;

  const [erp] = await sql`
    INSERT INTO productos_externos (
      codigo_usuario, nombre, categoria, material, costo, precio,
      stock_actual, origen, imagen_url, produccion_id, tipo_inventario,
      lote, fecha_registro, estado_activo, activo, descripcion, canal_venta
    ) VALUES (
      ${CODE}, ${`Pieza test ${CODE}`}, 'Anillo', 'Plata', 0, 100,
      3, 'PRODUCCION', NULL, NULL, 'Único',
      NULL, NOW(), TRUE, TRUE, '', 'ambos'
    )
    RETURNING id, codigo_usuario, stock_actual
  `;
  creada = true;

  await sql`
    INSERT INTO web_producto_vinculo (
      web_id, codigo_usuario, origen, estado_publicacion,
      fecha_publicacion, sincronizado_at
    ) VALUES (
      ${webId}, ${CODE}, 'produccion', 'publicado', NOW(), NOW()
    )
  `;

  const inicial = await sincronizar();
  console.log('Inicio   ', { erp: await leerErp(), ...inicial });

  await sql`UPDATE productos_externos SET stock_actual = stock_actual - 1 WHERE codigo_usuario = ${CODE}`;
  const venta1 = await sincronizar();
  console.log('Venta 1  ', { erp: await leerErp(), ...venta1 });

  await sql`UPDATE productos_externos SET stock_actual = stock_actual - 2 WHERE codigo_usuario = ${CODE}`;
  const venta2 = await sincronizar();
  console.log('Venta 2  ', { erp: await leerErp(), ...venta2 });

  const [linkFinal] = await sql`
    SELECT estado_publicacion FROM web_producto_vinculo WHERE web_id = ${webId}
  `;

  const ok =
    inicial.web.stock_quantity === 3 && inicial.estado === 'publicado' &&
    venta1.web.stock_quantity === 2 && venta1.estado === 'publicado' &&
    venta2.web.stock_quantity === 0 && venta2.estado === 'agotado' &&
    venta2.web.activo === true && venta2.web.is_ready_to_ship === false &&
    linkFinal.estado_publicacion === 'agotado';

  console.log(ok ? '\nRESULTADO: OK · cantidades iguales y estado agotado correcto.' : '\nRESULTADO: FALLÓ');
  if (!ok) process.exitCode = 1;
} finally {
  try {
    if (creada) {
      await sql`DELETE FROM producto_movimientos WHERE producto_id IN (
        SELECT id FROM productos_externos WHERE codigo_usuario = ${CODE}
      )`;
      await sql`DELETE FROM web_producto_vinculo WHERE codigo_usuario = ${CODE}`;
      await sql`DELETE FROM productos_externos WHERE codigo_usuario = ${CODE}`;
    }
  } catch (cleanupError) {
    console.error('Error limpiando Neon:', cleanupError.message);
    process.exitCode = 1;
  }

  if (webId !== null) {
    const { error } = await supabase.from('productos').delete().eq('id', webId);
    if (error) {
      console.error('Error limpiando Supabase:', error.message);
      process.exitCode = 1;
    }
  }

  const [{ total: erpRestante }] = await sql`
    SELECT COUNT(*)::int AS total FROM productos_externos WHERE codigo_usuario = ${CODE}
  `;
  const { count: webTotal } = await supabase
    .from('productos')
    .select('id', { count: 'exact', head: true });
  console.log('Limpieza  ', { piezaTestRestante: erpRestante, totalWeb: webTotal });
}
