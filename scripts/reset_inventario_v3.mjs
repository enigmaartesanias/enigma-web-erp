import { neon } from '@neondatabase/serverless';
import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';

dotenv.config();

const sql = neon(process.env.VITE_DATABASE_URL);

const file = path.join(process.cwd(), 'scripts', 'inventario_v3.sql');
const raw = fs.readFileSync(file, 'utf8');

const cleaned = raw
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');

const statements = cleaned
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

async function migrate() {
    console.log(`Migración: ${statements.length} sentencias...`);
    for (let i = 0; i < statements.length; i++) {
        try {
            await sql.query(statements[i]);
            console.log(`  OK ${i + 1}/${statements.length}`);
        } catch (error) {
            console.error(`  ERROR sentencia ${i + 1}:`, error.message);
            throw error;
        }
    }
}

async function main() {
    await migrate();

    // 1. Respaldo antes de borrar
    const productos = await sql.query('SELECT * FROM productos_externos ORDER BY fecha_registro');
    const dir = path.join(process.cwd(), 'scripts', 'backups');
    fs.mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = path.join(dir, `inventario_${stamp}.json`);
    fs.writeFileSync(
        backupPath,
        JSON.stringify({ fecha: new Date().toISOString(), total: productos.length, productos }, null, 2),
        'utf8'
    );
    console.log(`\nRespaldo guardado: ${backupPath}`);
    console.log(`Productos respaldados: ${productos.length}`);

    // 2. Borrado limpio (historial de ventas intacto)
    const [ventasRef] = await sql.query(
        'SELECT COUNT(*)::int AS n FROM detalles_venta WHERE producto_id IS NOT NULL'
    );
    const [produccionRef] = await sql.query(
        'SELECT COUNT(*)::int AS n FROM produccion_taller WHERE producto_externo_id IS NOT NULL'
    );

    await sql.transaction([
        sql`UPDATE detalles_venta SET producto_id = NULL WHERE producto_id IS NOT NULL`,
        sql`UPDATE produccion_taller SET producto_externo_id = NULL WHERE producto_externo_id IS NOT NULL`,
        sql`DELETE FROM productos_externos`,
    ]);

    const [restantes] = await sql.query('SELECT COUNT(*)::int AS n FROM productos_externos');
    const [movimientos] = await sql.query('SELECT COUNT(*)::int AS n FROM producto_movimientos');

    console.log(`\nVentas desvinculadas: ${ventasRef.n} líneas (conservan nombre y código)`);
    console.log(`Producciones desvinculadas: ${produccionRef.n}`);
    console.log(`Productos restantes: ${restantes.n}`);
    console.log(`Movimientos existentes: ${movimientos.n}`);
    console.log('\nInventario en cero. Listo para cargar piezas físicas.');
}

main().catch((error) => {
    console.error('\nProceso fallido:', error.message);
    process.exit(1);
});
