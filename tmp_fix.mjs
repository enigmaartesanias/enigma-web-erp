import { neon } from '@neondatabase/serverless';
const url = process.env.ADMIN_DATABASE_URL;
if (!url) throw new Error("Falta ADMIN_DATABASE_URL en el entorno");
const sql = neon(url);

async function check() {
  try {
    // Update it to 22.00
    const res = await sql`UPDATE productos_externos SET costo = 22.00 WHERE codigo_usuario = 'AREC40' RETURNING *`;
    console.log('Update successful:', JSON.stringify(res, null, 2));
  } catch (e) {
    console.error(e);
  }
}
check();
