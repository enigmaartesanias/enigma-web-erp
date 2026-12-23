# Terminal ERP — guía del proyecto

Terminal de consultas en lenguaje natural para el ERP de Enigma. El usuario escribe una
pregunta en español y recibe una tabla o un número calculado por SQL. No es un chat: no
redacta explicaciones, no inventa cifras y no completa datos vacíos.

- Sitio: `https://artesaniasenigma.com/terminal`
- Worker: `https://enigma-terminal.aldoartesanias.workers.dev`
- Alcance actual: pedidos, clientes, detalles de pedido y pagos.

## Arquitectura

```text
Teléfono / navegador
  └─ React (PWA)  ── POST /ask + token Supabase ──▶  Cloudflare Worker
                                                      ├─ valida token (Supabase)
                                                      ├─ parser local de filtros (sin IA)
                                                      ├─ si no entiende: IA devuelve solo filtros JSON
                                                      ├─ consultas fijas parametrizadas + validateSql
                                                      └─ ejecuta en Neon (rol lectura)
                                                            └─ JSON: columnas, filas, avisos
```

## Flujo de una consulta

1. El usuario escribe la pregunta en la terminal y pulsa enviar.
2. El frontend toma la sesión de Supabase y llama `POST /ask` con `Authorization: Bearer`.
3. El Worker verifica el token contra `SUPABASE_URL/auth/v1/user`.
4. El Worker intenta el parser local de filtros (sin IA). Si lo entiende, usa
   `consultas.js` con SQL fija y parametrizada.
5. Si no lo entiende, pide a OpenRouter únicamente un JSON de filtros (nunca SQL), lo
   valida contra el catálogo y lo pasa por `consultas.js`. Si no encaja en una intención
   permitida, responde `tipo: "falta"`.
6. `validateSql` rechaza todo lo que no sea un único `SELECT`/`WITH...SELECT`, prohíbe
   escrituras, DDL, comentarios, catálogos del sistema y fuerza `LIMIT 200`.
7. El SQL se ejecuta en Neon con el rol `erp_lectura` (solo `SELECT`, timeout 5 s).
8. La respuesta vuelve como `{ columns, rows, rowCount, avisos, sql, modelo }`. La UI
   muestra el dato, el número de filas y los avisos si falta información.
9. Las preguntas ambiguas o fuera de las intenciones permitidas responden `tipo: falta`
   y la UI muestra `[FALTA DATO]: ...`.

Para volver al método anterior (la IA genera SQL), poner `USAR_SQL_IA = "true"` en
`worker/wrangler.toml`; por defecto está en `"false"`.

## Servicios utilizados

| Servicio | Para qué | Plan |
|---|---|---|
| **Cloudflare Workers** | Ejecuta el Worker `enigma-terminal` con HTTPS | Gratis (100k req/día) |
| **OpenRouter** | Respaldo: traduce preguntas no reconocidas solo a filtros JSON (o SQL si `USAR_SQL_IA=true`) | Gratis: `nvidia/nemotron-3-ultra-550b-a55b:free` |
| **Neon (PostgreSQL 17)** | Base de datos del ERP, consultada en solo lectura | El que ya usa el ERP |
| **Supabase** | Login del ERP y validación del token | El que ya usa el ERP |
| **Firebase Hosting** | Publica el build del ERP (incluida `/terminal`) | El que ya usa el ERP |

OpenRouter: 50 peticiones/día gratis; al comprar $10 una vez queda en 1.000/día. El
respaldo pagado (DeepSeek) cuesta ~$0.0003 por pregunta y está comentado en
`worker/wrangler.toml`.

## Frontend

| Archivo | Función |
|---|---|
| `src/pages/Terminal/Terminal.jsx` | Pantalla completa: estado de mensajes, envío, errores, tabla, avisos |
| `src/pages/Terminal/terminal.css` | Tema oscuro monoespaciado, barra fija, tablas con scroll horizontal |
| `src/App.jsx` | Ruta `/terminal` dentro de `PrivateRoute`; oculta header/footer del sitio |
| `src/pages/DashboardMaster.jsx` | Tarjeta de acceso a la Terminal |

Detalles de la UI:

- Historial solo en memoria: al recargar se pierde.
- Sin preguntas de ejemplo ni nombre del modelo; solo dato, filas y avisos.
- Prompt fijo abajo, botones de 44 px, input de 16 px (evita zoom en iOS).
- `visualViewport` ajusta la altura y oculta la barra de navegación cuando aparece el teclado.
- Navegación inferior: Terminal, Pedidos (`/admin/pedidos`), ERP (`/inventario-home`),
  Inicio (`/dashboard-master`).

## Worker

| Archivo | Función |
|---|---|
| `worker/src/index.js` | Auth, CORS, parser local, respaldo IA de filtros, ejecución en Neon |
| `worker/src/catalogo.js` | Metales, categorías, sinónimos, meses y estados reales |
| `worker/src/parser.js` | Parser local puro y validación de filtros de la IA |
| `worker/src/consultas.js` | SQL fija y parametrizada por intención, avisos de filtros |
| `worker/src/prompt.js` | Prompt de filtros y prompt legado (si `USAR_SQL_IA=true`) |
| `worker/src/validateSql.js` | Validación del SQL y `LIMIT 200` |
| `worker/dev-server.mjs` | Servidor local en `localhost:8787` sin wrangler |
| `worker/wrangler.toml` | Nombre, modelo, orígenes permitidos, `workers_dev` |
| `worker/test/e2e.mjs` | 33 pruebas: validador, permisos, parser local contra base, faltas, auth |

Variables y secretos (nunca en el repositorio): `DATABASE_URL` (rol `erp_lectura`),
`OPENROUTER_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`. En local van en
`worker/.dev.vars`; en producción, como secretos del Worker.

## Base de datos

Tablas autorizadas y filas actuales:

| Tabla | Filas |
|---|---|
| `clientes` | 72 |
| `pedidos` | 77 |
| `detalles_pedido` | 109 |
| `pagos` | 96 |

Rol `erp_lectura`: `SELECT` solo en esas cuatro tablas, `default_transaction_read_only=on`,
`statement_timeout=5s`, `idle_in_transaction_session_timeout=10s`. Se recrea con
`scripts/fase1_rol_lectura.sql`.

Reglas de negocio que el prompt ya conoce:

- `cancelado = true` significa pagado/cerrado, no anulado; es la marca de venta concretada.
- Un pedido con `cancelado = false` aún no es venta y no cuenta en totales de venta ni de productos.
- El estado real de entrega es `estado_pedido`; `entregado` siempre es `false`.
- Dinero pagado = `pedidos.monto_a_cuenta`; `monto_saldo = precio_total - monto_a_cuenta`.
- "Vendida/pagada" = `cancelado = true` (equivale a `COALESCE(monto_saldo, 0) <= 0`).
- Valor de productos = `SUM(detalles_pedido.cantidad * precio_unitario)`; no incluye envío.
  `pedidos.precio_total` incluye el envío: solo se usa si piden explícitamente "con envío".
- Fechas en `America/Lima`, salvo `fecha_pedido` exactamente a las 00:00 UTC.
- Nombres de cliente se buscan en `pedidos.nombre_cliente` con `lower(btrim(...))`;
  no hay FK `pedidos → clientes`. Si hay homónimos, se listan, no se suman.
- "Pendiente" a secas devuelve `[FALTA DATO]: ¿pendiente de pago o pendiente de entrega?`.

## Seguridad (capas)

1. **Auth:** sin token de Supabase válido no se ejecuta nada (401).
2. **Origen:** CORS solo para los dominios del ERP; en desarrollo se habilita con
   `ALLOW_DEV_ORIGINS=true` (nunca en producción).
3. **SQL:** una sola consulta de lectura, sin comentarios, sin DDL ni escrituras.
4. **Base de datos:** el rol no tiene permisos sobre otras tablas, aunque el SQL las nombre.
5. **Límites:** `LIMIT 200` y timeout de 5 s.

### Roles de base de datos

| Rol | Dónde se usa | Permisos |
|---|---|---|
| `neondb_owner` | Solo administración (`ADMIN_DATABASE_URL` en `.env`) | Dueño: DDL y DML |
| `erp_app` | Navegador del ERP (`VITE_DATABASE_URL`) | DML en tablas de la app; sin DDL ni `TRUNCATE` |
| `erp_lectura` | Worker del terminal | Solo `SELECT` en 4 tablas |

La contraseña de `neondb_owner` fue rotada el 7/12/2026 porque su cadena estuvo expuesta
en el bundle público. Pendiente: mover las ~190 consultas del navegador al Worker para
que el navegador no tenga ninguna credencial de base de datos.

## Despliegue y actualización

```bash
# Worker (backend)
cd worker
npx wrangler secret bulk .dev.vars   # solo la primera vez o al cambiar secretos
npx wrangler deploy

# ERP (frontend)
cd ..
npm run build
firebase deploy --only hosting
```

Antes de compilar, `.env` debe tener:

```text
VITE_TERMINAL_URL=https://enigma-terminal.aldoartesanias.workers.dev
```

Los cambios del Worker se ven al instante tras `wrangler deploy`. Los del frontend
requieren `build` + `firebase deploy`; en el teléfono la PWA puede necesitar cerrarse y
abrirse dos veces para actualizar el service worker.

## Desarrollo local

```bash
# terminal 1 — Worker local en http://localhost:8787
cd worker
node dev-server.mjs

# terminal 2 — ERP en http://127.0.0.1:5173
npx vite --host 127.0.0.1 --port 5173
```

Para detenerlos: `Ctrl+C` en cada ventana. El Worker de producción no corre en la laptop.

## Cómo extenderlo a otros módulos

El Worker no está atado a "pedidos": todo depende del esquema y las reglas del prompt. Para
agregar, por ejemplo, producción o inventario:

1. **Permisos:** dar `SELECT` al rol `erp_lectura` solo sobre las tablas nuevas
   (`GRANT SELECT ON ... TO erp_lectura;`). Sin esto, el SQL fallará aunque el prompt las
   mencione.
2. **Esquema:** añadir tablas, columnas, relaciones y campos vacíos en
   `worker/src/prompt.js`.
3. **Reglas:** documentar en el prompt qué significa cada estado y qué campos son
   autoritativos, igual que se hizo con pedidos.
4. **Pruebas:** agregar preguntas reales en `worker/test/e2e.mjs` y correr
   `node test/e2e.mjs`.
5. **Desplegar:** `npx wrangler deploy`.
6. **UI (opcional):** una tarjeta o acceso directo; la terminal es la misma.

Recomendación: empezar por un módulo pequeño, con 2–3 tablas y preguntas concretas, y
ampliar después.

## Límites conocidos y pendientes

- **Modelo gratuito de OpenRouter:** permite 50 consultas al día. Al agotarse, la terminal
  muestra "Se alcanzó el límite de consultas del modelo gratuito" y el límite se
  restablece a las 00:00 UTC (19:00 de Lima). Con 10 créditos de OpenRouter el límite
  sube a 1000 consultas diarias, sin cambiar de modelo.
- **Tiempos de espera:** la terminal cancela la petición a los 60 s y el Worker corta el
  procesamiento a los 45 s. Si ocurre, aparece un botón "Reintentar" con la misma
  pregunta. Los errores de red ya no muestran "Failed to fetch".
- Fechas: el parser local devuelve `YYYY-MM-DD` en pedidos por cliente; el modo legado
  (`USAR_SQL_IA=true`) depende del prompt y puede devolver `fecha_pedido` con hora.
- Fase 3 completada: `worker/test/e2e.mjs` compara las preguntas locales contra consultas
  directas a la base. Pendiente: desplegar el Worker cuando se confirme.
- El ERP ya no usa `neondb_owner` en el navegador: desde el 7/12/2026 usa `erp_app`
  (DML sin DDL). La clave del owner fue rotada. Pendiente: migrar las consultas al Worker
  para que el navegador no tenga ninguna credencial.
- Los scripts de administración deben usar `ADMIN_DATABASE_URL`; `VITE_DATABASE_URL`
  ahora es `erp_app` y no puede crear ni alterar tablas.
- Rotar la clave de OpenRouter usada durante el desarrollo y actualizar el secreto:
  ```bash
  cd worker
  npx wrangler secret put OPENROUTER_API_KEY
  ```
- La rama Neon `fase0` vence el 6 de diciembre de 2026; conviene quitarle la expiración.
- `start_url` del PWA sigue en `/dashboard-master`; se puede cambiar a `/terminal` si se
  quiere que la app abra directo en la terminal.

## Archivos clave

```text
worker/src/index.js          Worker: auth, modelo, ejecución
worker/src/prompt.js         esquema y reglas de negocio
worker/src/validateSql.js    validación y LIMIT
worker/dev-server.mjs        servidor local
worker/wrangler.toml         configuración de Cloudflare
worker/test/e2e.mjs          pruebas de extremo a extremo
scripts/fase1_rol_lectura.sql rol de solo lectura
src/pages/Terminal/          pantalla de la terminal
src/App.jsx                  ruta /terminal
src/pages/DashboardMaster.jsx tarjeta de acceso
```
