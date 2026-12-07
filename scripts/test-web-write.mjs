// Prueba controlada del camino de escritura de la web:
// crea un borrador temporal, simula publicación/sync y lo elimina.
// No toca fotos, precios, pedidos ni el resto del catálogo.
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);

const { data: categorias, error: catError } = await supabase
  .from('categorias')
  .select('id, nombre');
if (catError) throw catError;
const categoria = categorias.find((c) => String(c.nombre).toUpperCase().startsWith('PERSONALIZADO'))
  || categorias[0];

const slug = `test-sync-${Date.now()}`;
const payload = {
  titulo: '__TEST_SYNC__',
  stock_quantity: 0,
  is_ready_to_ship: false,
  material: 'PLATA',
  categoria_id: categoria.id,
  slug,
  descripcion: '',
  imagen_principal_url: '',
  imagen2_url: '',
  imagen3_url: '',
  activo: false,
  moneda: 'USD',
  orden: 0,
  is_novedoso: false,
  shipping_info: 'Envíos a todo el Perú por Shalom y Olva Courier.',
  payment_info: 'Aceptamos Yape, Plin y Transferencias BCP / Interbank.',
  custom_order_terms: 'Piezas bajo encargo: Elaboración con el 80% de adelanto (Tiempo de taller: 4-6 días hábiles).',
  meta_descripcion: '',
  palabras_clave: '',
};

let id = null;
try {
  const { data: creado, error: insertError } = await supabase
    .from('productos')
    .insert([payload])
    .select('id, titulo, activo, stock_quantity')
    .single();
  if (insertError) throw insertError;
  id = creado.id;
  console.log('1. borrador creado:', creado);

  const { data: publicado, error: updateError } = await supabase
    .from('productos')
    .update({ stock_quantity: 1, is_ready_to_ship: true, activo: true })
    .eq('id', id)
    .select('id, activo, stock_quantity, is_ready_to_ship')
    .single();
  if (updateError) throw updateError;
  console.log('2. publicado/sync:', publicado);

  const { data: agotado, error: agotadoError } = await supabase
    .from('productos')
    .update({ stock_quantity: 0, is_ready_to_ship: false, activo: true })
    .eq('id', id)
    .select('id, activo, stock_quantity, is_ready_to_ship')
    .single();
  if (agotadoError) throw agotadoError;
  console.log('3. agotado:', agotado);
} finally {
  if (id !== null) {
    const { error: deleteError } = await supabase.from('productos').delete().eq('id', id);
    if (deleteError) {
      console.error('NO SE PUDO LIMPIAR la fila de prueba', id, deleteError.message);
      process.exitCode = 1;
    } else {
      const { count } = await supabase
        .from('productos')
        .select('id', { count: 'exact', head: true });
      console.log('4. fila de prueba eliminada. Total productos:', count);
    }
  }
}
