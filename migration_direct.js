
import { neon } from '@neondatabase/serverless';

const url = process.env.ADMIN_DATABASE_URL;
if (!url) throw new Error("Falta ADMIN_DATABASE_URL en el entorno");
const sql = neon(url);

async function run() {
    try {
        console.log('Migración Directa...');
        await sql`ALTER TABLE productos_externos ADD COLUMN IF NOT EXISTS material VARCHAR(255)`;
        console.log('Confirmando...');
        const res = await sql`SELECT column_name FROM information_schema.columns WHERE table_name = 'productos_externos' AND column_name = 'material'`;
        if (res.length > 0) console.log('ÉXITO: Columna creada.');
    } catch (err) {
        console.error('ERROR:', err.message);
    } finally {
        process.exit();
    }
}

run();
