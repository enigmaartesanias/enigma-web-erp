// Crea una ficha de portafolio por cada pieza de stock existente.
// Es aditivo: no modifica ni elimina las filas de stock.
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);

const norm = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .toUpperCase();

const { data: stock, error: stockError } = await supabase
  .from('productos')
  .select('*')
  .eq('is_ready_to_ship', true)
  .order('id');
if (stockError) throw stockError;

const { data: portafolio, error: portafolioError } = await supabase
  .from('productos')
  .select('id, titulo, material')
  .eq('is_ready_to_ship', false);
if (portafolioError) throw portafolioError;

const existentes = new Set(
  (portafolio || []).map((p) => `${norm(p.titulo)}|${norm(p.material)}`)
);

let creadas = 0;
let omitidas = 0;

for (const row of stock) {
  const clave = `${norm(row.titulo)}|${norm(row.material)}`;
  if (existentes.has(clave)) {
    console.log(`- Ya existe ficha de portafolio: ${row.titulo}`);
    omitidas += 1;
    continue;
  }

  const precio = row.precio_local ?? row.precio ?? null;
  const insert = {
    titulo: row.titulo,
    descripcion: row.descripcion || '',
    short_description: row.short_description || null,
    imagen_principal_url: row.imagen_principal_url || '',
    imagen2_url: row.imagen2_url || '',
    imagen3_url: row.imagen3_url || '',
    categoria_id: row.categoria_id,
    material: row.material || null,
    precio,
    precio_local: precio,
    price_offer: row.price_offer ?? null,
    moneda: row.moneda || 'USD',
    orden: row.orden ?? 0,
    is_novedoso: Boolean(row.is_novedoso),
    is_ready_to_ship: false,
    stock_quantity: 0,
    activo: row.activo !== false,
    slug: `${row.slug}-portafolio`,
    shipping_info: row.shipping_info || 'Envíos a todo el Perú por Shalom y Olva Courier.',
    payment_info: row.payment_info || 'Aceptamos Yape, Plin y Transferencias BCP / Interbank.',
    custom_order_terms: row.custom_order_terms || 'Piezas bajo encargo: Elaboración con el 80% de adelanto (Tiempo de taller: 4-6 días hábiles).',
    meta_descripcion: row.meta_descripcion || '',
    palabras_clave: row.palabras_clave || '',
    weight_grams: row.weight_grams ?? null,
    dimensions: row.dimensions ?? null,
    process_technique: row.process_technique ?? null,
    created_at: row.created_at,
  };

  let { data, error } = await supabase.from('productos').insert([insert]).select('id, titulo').single();
  if (error && insert.created_at) {
    delete insert.created_at;
    ({ data, error } = await supabase.from('productos').insert([insert]).select('id, titulo').single());
  }
  if (error) {
    console.error(`- Error con "${row.titulo}":`, error.message);
    continue;
  }

  existentes.add(clave);
  creadas += 1;
  console.log(`+ Ficha de portafolio ${data.id}: ${data.titulo}`);
}

const { count: totalPortafolio } = await supabase
  .from('productos')
  .select('id', { count: 'exact', head: true })
  .eq('is_ready_to_ship', false);
const { count: totalStock } = await supabase
  .from('productos')
  .select('id', { count: 'exact', head: true })
  .eq('is_ready_to_ship', true);

console.log(`\nCreadas: ${creadas} · Omitidas: ${omitidas}`);
console.log(`Totales: portafolio=${totalPortafolio} · stock=${totalStock}`);
