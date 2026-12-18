// Verificación de solo lectura de la separación portafolio / stock.
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import { esPortafolio, esStockInmediato } from '../src/utils/webPublic.js';

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);

const { data, error } = await supabase
  .from('productos')
  .select('id, titulo, activo, is_ready_to_ship, stock_quantity, imagen_principal_url')
  .order('id');
if (error) throw error;

const rows = data || [];
const portafolio = rows.filter(esPortafolio);
const stockInmediato = rows.filter(esStockInmediato);
const stockTotal = rows.filter((r) => r.is_ready_to_ship === true);

console.log('Total:', rows.length);
console.log('Portafolio visible en catálogo:', portafolio.length);
console.log('Stock total (flag):', stockTotal.length);
console.log('Stock disponible (Stock Actual):', stockInmediato.length);

const solapados = rows.filter((r) => r.is_ready_to_ship === true && esPortafolio(r));
const portafolioEnStock = rows.filter((r) => r.is_ready_to_ship !== true && esStockInmediato(r));

console.log('Stock que se colaría en portafolio:', solapados.length);
console.log('Portafolio que se colaría en stock:', portafolioEnStock.length);

const copias = rows.filter((r) => r.is_ready_to_ship !== true && [233, 234, 235, 236, 237, 238, 239].includes(r.id));
console.log('Fichas de portafolio creadas (233-239):', copias.length);
console.log(copias.map((r) => `${r.id}:${r.titulo}${r.imagen_principal_url ? ' (con foto)' : ' (sin foto)'}`).join('\n'));
