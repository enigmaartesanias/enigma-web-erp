// Copia la relación de material de las 7 piezas de stock a sus fichas de portafolio.
// Idempotente: solo inserta las relaciones que falten.
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);
const norm = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();

const { data: stock, error: stockError } = await supabase
  .from('productos')
  .select('id, titulo, material, producto_material(material_id)')
  .eq('is_ready_to_ship', true);
if (stockError) throw stockError;

const { data: copias, error: copiasError } = await supabase
  .from('productos')
  .select('id, titulo, material')
  .eq('is_ready_to_ship', false)
  .gte('id', 233);
if (copiasError) throw copiasError;

const copiaIds = copias.map((c) => c.id);
const { data: existentes, error: relError } = await supabase
  .from('producto_material')
  .select('producto_id, material_id')
  .in('producto_id', copiaIds);
if (relError) throw relError;

const yaTiene = new Set((existentes || []).map((r) => `${r.producto_id}:${r.material_id}`));
const filas = [];

for (const s of stock) {
  const materialId = s.producto_material?.[0]?.material_id;
  if (!materialId) continue;
  const copia = copias.find(
    (c) => norm(c.titulo) === norm(s.titulo) && norm(c.material) === norm(s.material)
  );
  if (!copia) continue;
  const clave = `${copia.id}:${materialId}`;
  if (yaTiene.has(clave)) continue;
  filas.push({ producto_id: copia.id, material_id: materialId });
  yaTiene.add(clave);
}

if (filas.length) {
  const { error } = await supabase.from('producto_material').insert(filas);
  if (error) throw error;
}

const { count } = await supabase
  .from('producto_material')
  .select('producto_id', { count: 'exact', head: true })
  .in('producto_id', copiaIds);

console.log(`Relaciones insertadas: ${filas.length}`);
console.log(`Total relaciones en fichas ${copiaIds[0]}-${copiaIds[copiaIds.length - 1]}: ${count}`);
