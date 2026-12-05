import { neon } from '@neondatabase/serverless';
import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';

dotenv.config();

const sql = neon(process.env.VITE_DATABASE_URL);

const file = path.join(process.cwd(), 'scripts', 'materiales_produccion_v2.sql');
const raw = fs.readFileSync(file, 'utf8');

// Quitar comentarios de línea y dividir por punto y coma.
const cleaned = raw
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');

const statements = cleaned
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

async function run() {
    console.log(`Ejecutando ${statements.length} sentencias...`);
    for (let i = 0; i < statements.length; i++) {
        const stmt = statements[i];
        try {
            await sql.query(stmt);
            console.log(`  OK ${i + 1}/${statements.length}`);
        } catch (error) {
            console.error(`  ERROR en sentencia ${i + 1}:`, error.message);
            console.error(stmt.substring(0, 200));
            throw error;
        }
    }
    console.log('Migración aplicada correctamente.');
}

run().catch((e) => {
    console.error('Migración fallida:', e.message);
    process.exit(1);
});
