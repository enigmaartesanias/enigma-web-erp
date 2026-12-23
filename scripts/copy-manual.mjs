import { copyFileSync, existsSync, mkdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

const src = resolve(root, 'docs/MANUAL_PEDIDOS_PRODUCCION.md');
const destDir = resolve(root, 'public');
const dest = resolve(destDir, 'manual-pedidos-produccion.md');

if (!existsSync(src)) {
  console.error('❌  No existe docs/MANUAL_PEDIDOS_PRODUCCION.md');
  process.exit(1);
}

if (!existsSync(destDir)) mkdirSync(destDir, { recursive: true });
copyFileSync(src, dest);
console.log('✅  Manual copiado a public/manual-pedidos-produccion.md');
