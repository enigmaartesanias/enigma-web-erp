# enigma-terminal

Worker de solo lectura que responde preguntas del ERP en español. Primero usa un
parser local de filtros (sin IA); si no entiende la pregunta, pide a la IA solo un JSON
de filtros que se valida y se convierte en SQL fijo y parametrizado. Solo puede leer
`clientes`, `pedidos`, `detalles_pedido` y `pagos`.

`USAR_SQL_IA = "true"` en `wrangler.toml` reactiva el método anterior (la IA genera SQL);
por defecto está en `"false"`.

## Endpoints

### `GET /health`

```json
{ "ok": true, "service": "enigma-terminal" }
```

### `POST /ask`

Cabeceras:

```text
Content-Type: application/json
Authorization: Bearer <access_token de Supabase>
```

Cuerpo:

```json
{
  "question": "¿Cuánto falta cobrar en total?",
  "history": [
    { "role": "user", "content": "..." },
    { "role": "assistant", "content": "..." }
  ]
}
```

Respuesta con SQL:

```json
{
  "ok": true,
  "tipo": "sql",
  "sql": "SELECT ... LIMIT 200",
  "columns": ["por_cobrar"],
  "rows": [{ "por_cobrar": "71.00" }],
  "rowCount": 1,
  "limit": 200,
  "avisos": [],
  "modelo": "nvidia/nemotron-3-ultra-550b-a55b:free",
  "usuario": "correo@ejemplo.com"
}
```

Respuesta sin datos suficientes:

```json
{
  "ok": true,
  "tipo": "falta",
  "mensaje": "[FALTA DATO]: ¿pendiente de pago o pendiente de entrega?",
  "avisos": []
}
```

Error:

```json
{ "ok": false, "error": { "code": "SQL_INVALID", "message": "..." } }
```

## Modelo

Por defecto usa un modelo gratuito:

```text
nvidia/nemotron-3-ultra-550b-a55b:free
```

`MODEL` acepta una lista separada por comas. Se intenta en orden y se pasa al siguiente
si hay 429, error 5xx o respuesta inválida. Cada modelo se reintenta una vez tras 2 segundos.

```toml
MODEL = "nvidia/nemotron-3-ultra-550b-a55b:free,deepseek/deepseek-v4.1-flash-1017"
```

Límites del plan gratis de OpenRouter: 50 peticiones/día (1.000/día si la cuenta compró
al menos $10 en créditos, una sola vez). El modelo pagado de respaldo cuesta
≈ $0.0003 por pregunta.

## Seguridad

1. **Base de datos:** el rol `erp_lectura` solo tiene `SELECT` sobre las cuatro tablas,
   con `default_transaction_read_only = on` y `statement_timeout = 5s`.
2. **Worker:** exige token de Supabase, acepta un único `SELECT`/`WITH...SELECT`, rechaza
   comentarios, punto y coma intermedio, DDL, escrituras, catálogo del sistema y bloqueos,
   y fuerza `LIMIT 200`.
3. **CORS:** solo los dominios del ERP.

## Secretos

En producción:

```bash
cd worker
npx wrangler secret put DATABASE_URL
npx wrangler secret put OPENROUTER_API_KEY
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_ANON_KEY
```

En local van en `worker/.dev.vars` (ignorado por git):

```text
DATABASE_URL=postgresql://erp_lectura:...@.../neondb?sslmode=require
OPENROUTER_API_KEY=...
SUPABASE_URL=https://....supabase.co
SUPABASE_ANON_KEY=...
```

## Desarrollo local

Sin `wrangler` (útil si la instalación falla por red):

```bash
cd worker
node dev-server.mjs
```

Escucha en `http://localhost:8787`, carga `worker/.dev.vars` y activa
`ALLOW_DEV_ORIGINS=true`, que acepta cualquier `http://localhost:<puerto>` o
`http://127.0.0.1:<puerto>` como origen CORS. En producción esa variable no existe,
así que solo valen los dominios de `ALLOWED_ORIGINS` en `wrangler.toml`.

En el ERP, `.env` debe apuntar al Worker local:

```text
VITE_TERMINAL_URL=http://127.0.0.1:8787
```

## Pruebas

```bash
cd worker
node test/e2e.mjs
```

Cubre: validador de SQL, permisos reales del rol en Neon, preguntas locales comparadas
contra consultas directas a la base, faltas de datos y rechazo de peticiones sin token o
con token inválido. Las pruebas locales no llaman a OpenRouter.

## Despliegue

```bash
cd worker
npm install
npx wrangler login
npx wrangler deploy
```

El nombre del Worker es `enigma-terminal`. El modelo y los orígenes permitidos están en
`wrangler.toml`; los secretos nunca se suben al repositorio.

### Producción

URL pública: `https://enigma-terminal.aldoartesanias.workers.dev`

```bash
cd worker
npx wrangler secret bulk .dev.vars   # sube los 4 secretos
npx wrangler deploy
```

El ERP debe apuntar a esa URL antes de compilar:

```text
VITE_TERMINAL_URL=https://enigma-terminal.aldoartesanias.workers.dev
```

```bash
npm run build
firebase deploy --only hosting
```

La primera vez, la cuenta necesita un subdominio `workers.dev` registrado (se puede
crear por API con `PUT /accounts/{id}/workers/subdomain`).
