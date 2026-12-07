const { neon } = require('@neondatabase/serverless');
const url = process.env.NEON_DATABASE_URL;
if (!url) throw new Error("Falta NEON_DATABASE_URL en el entorno");
const sql = neon(url);

async function check() {
  try {
    const res = await sql`SELECT * FROM productos_externos WHERE codigo_usuario = 'AREC40'`;
    console.log(JSON.stringify(res, null, 2));
    
    // Update it to 22.00
    await sql`UPDATE productos_externos SET costo = 22.00 WHERE codigo_usuario = 'AREC40'`;
    console.log('Update successful');
  } catch (e) {
    console.error(e);
  }
}
check();
