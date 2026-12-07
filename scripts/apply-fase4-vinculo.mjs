import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';

const url = process.env.ADMIN_DATABASE_URL;
if (!url) {
  console.error('Falta ADMIN_DATABASE_URL');
  process.exit(1);
}

const raw = readFileSync(new URL('./fase4_vinculo_web_neon.sql', import.meta.url), 'utf8');
const statements = raw
  .split(/;\s*(?:\r?\n|$)/)
  .map((s) => s.trim())
  .filter((s) => s && !s.split('\n').every((line) => line.trim().startsWith('--')));

const sql = neon(url);
for (const statement of statements) {
  await sql.query(statement);
  console.log('OK:', statement.split('\n')[0].slice(0, 70));
}
console.log('Fase 4-B aplicada en Neon.');
