# enigma-terminal

Worker del terminal del ERP Enigma. Responde en español con un **motor local de reglas**
(sin IA ni OpenRouter): normaliza el texto, interpreta módulos/filtros, arma SQL fija y
parametrizada y la ejecuta en Neon. Puede leer `clientes`, `pedidos`, `detalles_pedido`,
`pagos`, `produccion_taller`, `terminal_vocabulario` y `terminal_pendientes` con el rol
`erp_lectura`, y escribir vocabulario/pendientes con el rol `erp_vocab`.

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
  "question": "¿Cuánto me deben?",
  "module": "pedidos",
  "contexto": {
    "modulo": "pedidos",
    "filtros": { "intencion": "producto_metricas", "categorias": ["pulsera"], "metales": ["cobre"], "periodo": { "inicio": "2026-12-01", "fin": "2027-01-01", "etiqueta": "diciembre 2026" } }
  }
}
```

`module` es `inicio`, `pedidos`, `clientes` o `produccion`. `contexto` es opcional y se
usa para seguimientos como «¿y de alpaca?»; el frontend reenvía el último `contexto`
recibido. `history` se acepta pero no se usa para interpretar.

Respuesta con SQL:

```json
{
  "ok": true,
  "tipo": "sql",
  "sql": "SELECT ... LIMIT 200",
  "columns": ["pedidos"],
  "rows": [{ "pedidos": 2 }],
  "rowCount": 1,
  "limit": 200,
  "avisos": ["Filtros aplicados: pendientes (no entregados o con saldo)."],
  "modulo": "pedidos",
  "contexto": { "modulo": "pedidos", "filtros": { "intencion": "contar_pedidos" } },
  "usuario": "correo@ejemplo.com"
}
```

Respuesta parcial (faltan datos; incluye botones):

```json
{
  "ok": true,
  "tipo": "parcial",
  "mensaje": "Entendí pulsera, cobre, diciembre 2026 (año asumido). ¿Quieres cantidad, monto cobrado o saldo pendiente?",
  "opciones": [
    { "label": "Cantidad (unidades)", "enviar": "/pedidos pulseras de cobre de diciembre unidades", "mostrar": "Cantidad (unidades)" },
    { "label": "Monto cobrado", "enviar": "/pedidos pulseras de cobre de diciembre monto cobrado", "mostrar": "Monto cobrado" },
    { "label": "Saldo pendiente", "enviar": "/pedidos pulseras de cobre de diciembre saldo pendiente", "mostrar": "Saldo pendiente" }
  ],
  "avisos": ["Mes sin año: se asumió 2026."],
  "modulo": "pedidos"
}
```

Respuesta no reconocida / palabra desconocida:

```json
{
  "ok": true,
  "tipo": "falta",
  "mensaje": "No entendí la consulta. Elige un módulo o escribe /pedidos, /clientes o /produccion.",
  "opciones": [
    { "label": "Pedidos", "enviar": "/pedidos", "mostrar": "Pedidos" },
    { "label": "Clientes", "enviar": "/clientes", "mostrar": "Clientes" },
    { "label": "Producción", "enviar": "/produccion", "mostrar": "Producción" }
  ],
  "avisos": ["Consulta guardada en /pendientes."],
  "modulo": "inicio"
}
```

Otros `tipo`: `palabra` (pregunta qué significa una palabra y guarda el pendiente),
`ayuda`, `home`, `pendientes`, `aprendizaje`, `aprender_tipo`, `aprender_valor`.

Error:

```json
{ "ok": false, "error": { "code": "SQL_INVALID", "message": "..." } }
```

## Reglas del motor

- Normalización: minúsculas, sin tildes, espacios colapsados, singular/plural, typos
  leves (Damerau-Levenshtein) y sinónimos del catálogo (`catalogo.js`).
- Módulos: `/pedidos`, `/clientes`, `/produccion`; `/` o `salir` vuelve a inicio.
- Comandos: `/pendientes`, `/aprender palabra [tipo] [valor]`, `/ignorar palabra`,
  `/descartar id`.
- Las consultas SQL son fijas y parametrizadas por intención (`consultas.js`); el texto
  del usuario nunca se interpola en SQL.
- `validateSql` exige un único `SELECT`/`WITH...SELECT`, prohíbe escrituras, DDL,
  comentarios, catálogos del sistema y bloqueos, y fuerza `LIMIT 200`.
- «Pedidos pendientes» = no entregados o con saldo > 0. `entregado` (columna booleana)
  no se usa; el estado real es `estado_pedido`.
- Totales de producto excluyen envío y usan `detalles_pedido`; agregan fila `TOTAL`
  cuando hay varios grupos.
- Mes sin año = año actual en `America/Lima`, con aviso.

## Seguridad

1. **Base de datos:** `erp_lectura` solo tiene `SELECT` en las tablas permitidas, con
   `default_transaction_read_only = on` y `statement_timeout = 5s`. `erp_vocab` solo
   puede leer/escribir `terminal_vocabulario` y `terminal_pendientes`.
2. **Worker:** exige token de Supabase, límites de cuerpo (20 000 bytes) y pregunta
   (500 caracteres), CORS restringido al ERP.
3. **Sin IA:** no hay llamadas a OpenRouter ni prompts externos.

## Secretos

En producción:

```bash
cd worker
npx wrangler secret put DATABASE_URL        # erp_lectura
npx wrangler secret put VOCAB_DATABASE_URL  # erp_vocab
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_ANON_KEY
```

En local van en `worker/.dev.vars` (ignorado por git):

```text
DATABASE_URL=postgresql://erp_lectura:...@.../neondb?sslmode=require
VOCAB_DATABASE_URL=postgresql://erp_vocab:...@.../neondb?sslmode=require
SUPABASE_URL=https://....supabase.co
SUPABASE_ANON_KEY=...
```

`VOCAB_DATABASE_URL` se genera automáticamente en `worker/.dev.vars` al ejecutar
`node scripts/migrate_terminal.mjs` (desde la raíz), que lee `ADMIN_DATABASE_URL` de
`.env` y no imprime contraseñas.

## Desarrollo local

Sin `wrangler` (útil si la instalación falla por red):

```bash
cd worker
node dev-server.mjs
```

Escucha en `http://localhost:8787`, carga `worker/.dev.vars` y activa
`ALLOW_DEV_ORIGINS=true`, que acepta cualquier `http://localhost:<puerto>` o
`http://127.0.0.1:<puerto>` como origen CORS. En producción esa variable no existe, así
que solo valen los dominios de `ALLOWED_ORIGINS` en `wrangler.toml`.

En el ERP, `.env` debe apuntar al Worker local:

```text
VITE_TERMINAL_URL=http://127.0.0.1:8787
```

## Pruebas

```bash
cd worker
node test/e2e.mjs
```

Cubre: validador de SQL, permisos reales de `erp_lectura`/`erp_vocab` en Neon, parser de
reglas (módulos, typos, parciales, comandos), consultas del motor contra SQL directa,
clientes con duplicados, producción, seguimiento con contexto, flujo de vocabulario y
pendientes, y rechazo de peticiones sin token o con token inválido.

## Despliegue

```bash
cd worker
npm install
npx wrangler login
npx wrangler deploy
```

El nombre del Worker es `enigma-terminal`. Los orígenes permitidos están en
`wrangler.toml`; los secretos nunca se suben al repositorio.

### Producción

URL pública: `https://enigma-terminal.aldoartesanias.workers.dev`

```bash
cd worker
npx wrangler secret bulk .dev.vars   # sube los secretos (sin ALLOW_DEV_ORIGINS)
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
