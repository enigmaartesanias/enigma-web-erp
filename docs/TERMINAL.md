# Terminal ERP — guía del proyecto

Terminal de consultas para el ERP de Enigma. El usuario escribe una pregunta en español
o usa un módulo (`/pedidos`, `/clientes`, `/produccion`) y recibe una tabla o un número
calculado por SQL fija y parametrizada. **No usa IA ni servicios externos de lenguaje**:
todo el motor es local y basado en reglas.

- Sitio: `https://artesaniasenigma.com/terminal`
- Worker: `https://enigma-terminal.aldoartesanias.workers.dev`
- Alcance actual: pedidos, clientes, producción, resumen mensual y vocabulario aprendido.

## Arquitectura

```text
Teléfono / navegador
  └─ React (PWA) ── POST /ask + token Supabase ──▶ Cloudflare Worker
                                                   ├─ valida token (Supabase)
                                                   ├─ normaliza texto (tildes, mayúsculas, typos, plurales)
                                                   ├─ parser de reglas + vocabulario (Neon / estático)
                                                   ├─ consultas fijas parametrizadas + validateSql
                                                   ├─ lee el ERP en Neon (rol erp_lectura, solo SELECT)
                                                   └─ aprende palabras / guarda pendientes (rol erp_vocab)
                                                        └─ JSON: tablas, mensajes, avisos, botones y contexto
```

## Flujo de una consulta

1. El usuario escribe la consulta o toca un botón de ejemplo/opción. El prompt muestra
   el módulo actual (`pedidos >`, `clientes >`, `producción >`, `inicio >`).
2. El frontend envía `POST /ask` con `question`, `module` y `contexto` (últimos filtros),
   con `Authorization: Bearer <token Supabase>`.
3. El Worker verifica el token contra `SUPABASE_URL/auth/v1/user`.
4. Carga el vocabulario estático + lo aprendido en `terminal_vocabulario` y ejecuta el
   parser local (`worker/src/parser.js`). Antes de interpretar normaliza: minúsculas,
   sin tildes, espacios colapsados, singular/plural, typos leves y sinónimos.
5. Según el resultado hay tres estados:
   - **Completa (`tipo: "sql"`)**: filtros claros → `consultas.js` arma SQL fija y
     parametrizada → `validateSql` → ejecución en Neon.
   - **Parcial (`tipo: "parcial"`)**: entiende algunos filtros pero falta una medida o
     precisión; muestra lo entendido y botones para completar (por ejemplo, cantidad,
     monto cobrado o saldo pendiente).
   - **No reconocida (`tipo: "falta"` / `tipo: "palabra"`)**: muestra ejemplos clicables
     del módulo actual o pregunta qué significa una palabra desconocida. Las palabras
     desconocidas y las consultas no soportadas se guardan en `terminal_pendientes`.
6. Cada respuesta real incluye `avisos` con los filtros aplicados (por ejemplo, el mes y
   año asumidos) y, cuando corresponde, `contexto` para seguimientos como «¿y de alpaca?».
7. `validateSql` exige un único `SELECT`/`WITH...SELECT`, rechaza escrituras, DDL,
   comentarios, catálogos del sistema y bloqueos, y fuerza `LIMIT 200`.

No existe respaldo con IA, prompts, claves de OpenRouter ni botón «Reintentar».

## Módulos y comandos

| Entrada | Efecto |
|---|---|
| `/pedidos`, `/clientes`, `/produccion` | Activa el módulo y muestra ayuda con ejemplos clicables |
| `/` o `salir` | Vuelve a inicio |
| `/pendientes` | Lista palabras y consultas pendientes guardadas |
| `/aprender palabra tipo valor` | Aprende una palabra (con pasos guiados por botones si faltan datos) |
| `/ignorar palabra` | Descarta una palabra pendiente |
| `/descartar id` | Descarta una consulta o palabra pendiente |

Sin módulo activo, el motor infiere `pedidos`, `clientes` o `produccion` por las palabras
de la consulta; si no puede, pregunta con botones de módulo.

### Pedidos

- Medidas: cantidad/unidades, conteo de pedidos, monto cobrado
  (`SUM(pedidos.monto_a_cuenta)`) y saldo pendiente (`SUM(monto_saldo)` donde es > 0).
- Estados de pago: pagado (`cancelado = true`) y pendiente de pago (`monto_saldo > 0`).
- Estados de entrega: entregado (`estado_pedido = 'entregado'`) y pendiente de entrega
  (`estado_pedido <> 'entregado'`). La columna booleana `entregado` está siempre en
  `false` y no se usa.
- Totales por producto/categoría/metal usan `detalles_pedido` (`metal`,
  `tipo_producto`, `cantidad`, `precio_unitario`) y excluyen envío. Si hay varios
  productos o metales se agrupa y se agrega una fila `TOTAL`.
- «Pedidos pendientes» a secas = no entregados **o** con `monto_saldo > 0`.
  «Pendientes de pago» y «pendientes de entrega» son filtros separados.
- Período en `America/Lima`. Un mes sin año usa el año actual y lo avisa.
- «Preparado» es ambiguo: pregunta si son pedidos vendidos o productos fabricados.
- Ejemplos: `cuántos pedidos pendientes tengo`, `ingresos de diciembre`,
  `la suma de pedidos pagados del mes de diciembre`, `pulseras de cobre de diciembre`,
  `pedidos de Patricia Polanco`, `resumen del mes`, `saldo del último pedido`,
  `cuánto me deben`, `saldo de Patricia Polanco`, `saldo del pedido 129`,
  `último pedido con saldo pendiente`.
- `resumen del mes` devuelve una fila con ingresos cobrados, pedidos pagados,
  pendientes de pago, pendientes de entrega y saldo pendiente.
- `cuántas pulseras o anillos de cobre he preparado en enero` muestra botones para
  elegir «pedidos vendidos» o «productos fabricados en el taller».

### Clientes

- Lista alfabética completa con nombre, teléfono, cantidad de pedidos y saldo pendiente.
- Detecta posibles duplicados por nombre normalizado exacto, mismo teléfono o nombre
  muy similar (Levenshtein ≤ 2) y lo marca en la columna `posible_duplicado`; no fusiona
  ni borra registros.
- Búsqueda parcial por nombre que muestra los pedidos del cliente.
- Al listar o buscar avisa de nombres de pedidos que no existen en `clientes`.
- Solo lectura por ahora.

### Producción

- `pendientes` / `por fabricar`: líneas de pedido activas sin una producción no anulada
  que coincida por `detalle_pedido_id` o por `pedido_id` + nombre de producto contenido
  en la producción. Ordena por fecha de entrega y luego fecha de pedido.
- `en proceso` y `terminados`: listas de `produccion_taller` por estado.
- Agregados por producto/metal/período con `produccion_taller` (estado `terminado` o
  `en_proceso`) y fila `TOTAL` cuando hay varios grupos.

## Vocabulario y pendientes

Se crearon solo dos tablas nuevas (migración aditiva e idempotente):

- `terminal_vocabulario` (`palabra`, `tipo`, `valor`, `sinonimos`, `origen`, fechas).
- `terminal_pendientes` (`tipo` = `palabra`|`consulta`, `texto`, `texto_original`,
  `modulo`, `contexto`, `veces`, `estado`, fechas).

Al confirmar una palabra con `/aprender`, se guarda en el vocabulario y se usa en las
siguientes consultas. El vocabulario inicial se siembra desde `worker/src/catalogo.js`.

Migración:

```bash
node scripts/migrate_terminal.mjs
```

El script lee `ADMIN_DATABASE_URL` de `.env`, crea el rol `erp_vocab` si no existe con
permisos solo sobre las dos tablas del terminal, aplica `scripts/terminal_vocabulario.sql`,
siembra el vocabulario inicial y actualiza `VOCAB_DATABASE_URL` en `worker/.dev.vars` sin
mostrar secretos.

## Roles de base de datos

| Rol | Dónde se usa | Permisos |
|---|---|---|
| `neondb_owner` | Administración (`ADMIN_DATABASE_URL` en `.env`) | DDL y DML |
| `erp_app` | Navegador del ERP (`VITE_DATABASE_URL`) | DML en tablas de la app; sin DDL |
| `erp_lectura` | Worker del terminal (consultas del ERP) | Solo `SELECT` en `clientes`, `pedidos`, `detalles_pedido`, `pagos`, `produccion_taller`, `terminal_vocabulario`, `terminal_pendientes` |
| `erp_vocab` | Worker del terminal (vocabulario/pendientes) | `SELECT/INSERT/UPDATE/DELETE` solo en `terminal_vocabulario` y `terminal_pendientes` |

Reglas de negocio ya codificadas:

- `cancelado = true` significa pagado/cerrado, no anulado.
- `estado_pedido` es el estado real de entrega; `entregado` siempre es `false`.
- Dinero cobrado = `pedidos.monto_a_cuenta`; `monto_saldo = precio_total - monto_a_cuenta`.
- Valor de productos = `SUM(detalles_pedido.cantidad * precio_unitario)`, sin envío;
  `pedidos.precio_total` incluye el envío.
- Fechas en `America/Lima`, salvo `fecha_pedido` exactamente a las 00:00 UTC.
- Sin FK `pedidos → clientes`: los nombres se comparan normalizados; los homónimos se
  listan, no se suman.

## Seguridad

1. **Auth:** sin token de Supabase válido no se ejecuta nada (401).
2. **Origen:** CORS solo para los dominios del ERP; en desarrollo se habilita con
   `ALLOW_DEV_ORIGINS=true` (nunca en producción).
3. **SQL:** nunca se construye a partir del texto del usuario; las consultas son fijas y
   parametrizadas, y `validateSql` permite una sola lectura con `LIMIT 200`.
4. **Base de datos:** cada rol solo tiene permisos sobre lo que necesita.
5. **Límites:** el Worker corta la petición a los 20 s (SQL con timeout de 10 s), el
   frontend a los 30 s. La pregunta se limita a 500 caracteres y el cuerpo a 20 000 bytes.

## Frontend

| Archivo | Función |
|---|---|
| `src/pages/Terminal/Terminal.jsx` | Pantalla completa: mensajes, opciones clicables, tablas, avisos, módulo y contexto |
| `src/pages/Terminal/terminal.css` | Tema oscuro monoespaciado, prompt por módulo, estilos de TOTAL y posibles duplicados |
| `src/App.jsx` | Ruta `/terminal` dentro de `PrivateRoute`; oculta header/footer del sitio |
| `src/pages/DashboardMaster.jsx` | Tarjeta de acceso a la Terminal |

Detalles de la UI:

- Pantalla completa real (100 % de `visualViewport`), sin barra de comandos inferior
  dentro de la respuesta; solo botones de respuesta.
- Sin botón «Reintentar»: los errores se muestran como mensaje.
- Historial en memoria; al recargar se pierde el hilo (el contexto se envía en cada
  petición).
- El prompt indica el módulo actual.
- `visualViewport` ajusta la altura y oculta la barra de navegación cuando aparece el
  teclado. Navegación inferior: Terminal, Pedidos, ERP, Inicio.
- Con `?debug=1` se muestra el SQL ejecutado en un desplegable.

## Worker

| Archivo | Función |
|---|---|
| `worker/src/index.js` | Auth, CORS, acciones, contexto, duplicados, ejecución en Neon |
| `worker/src/catalogo.js` | Metales, categorías, meses, estados, medidas y vocabulario inicial |
| `worker/src/texto.js` | Normalización, tokenización, distancia y corrección de typos |
| `worker/src/parser.js` | Parser de reglas, módulos, filtros, parciales y comandos |
| `worker/src/vocabulario.js` | Carga/caché del vocabulario y gestión de pendientes en Neon |
| `worker/src/consultas.js` | SQL fija y parametrizada por intención, avisos y totales |
| `worker/src/validateSql.js` | Validación del SQL y `LIMIT 200` |
| `worker/dev-server.mjs` | Servidor local en `localhost:8787` sin wrangler |
| `worker/wrangler.toml` | Nombre, orígenes permitidos, `workers_dev` |
| `worker/test/e2e.mjs` | Pruebas de validador, permisos, parser, motor local, vocabulario y auth |

Variables y secretos (nunca en el repositorio): `DATABASE_URL` (rol `erp_lectura`),
`VOCAB_DATABASE_URL` (rol `erp_vocab`), `SUPABASE_URL`, `SUPABASE_ANON_KEY`. En local van
en `worker/.dev.vars`; en producción, como secretos del Worker.

## Desarrollo local

```bash
# terminal 1 — Worker local en http://localhost:8787
cd worker
node dev-server.mjs

# terminal 2 — ERP en http://127.0.0.1:5173
npx vite --host 127.0.0.1 --port 5173

# pruebas del Worker (leen worker/.dev.vars)
cd worker
node test/e2e.mjs

# build del ERP
npm run build
```

Para detenerlos: `Ctrl+C` en cada ventana. El Worker de producción no corre en la laptop.

## Despliegue

```bash
# 1. Migración de tablas/rol/vocabulario (una vez o si cambia el SQL)
node scripts/migrate_terminal.mjs

# 2. Worker (backend)
cd worker
npx wrangler secret bulk .dev.vars   # incluye DATABASE_URL y VOCAB_DATABASE_URL
npx wrangler deploy

# 3. ERP (frontend)
cd ..
npm run build
firebase deploy --only hosting
```

Antes de compilar, `.env` debe tener:

```text
VITE_TERMINAL_URL=https://enigma-terminal.aldoartesanias.workers.dev
```

Los cambios del Worker se ven tras `wrangler deploy`. Los del frontend requieren
`build` + `firebase deploy`; en el teléfono la PWA puede necesitar cerrarse y abrirse
dos veces para actualizar el service worker.

## Límites conocidos y pendientes

- Reinicio 2027: los datos de 2026 se limpiarán; el motor y las pruebas usan el año
  actual dinámicamente, sin depender de conteos ni nombres de 2026.
- No hay tabla de historial de consultas (`terminal_consultas`) ni constructor «Nueva
  consulta» en esta etapa.
- Las acciones de escritura del ERP aún no existen; el diseño de vocabulario/pendientes
  queda preparado para pedir confirmación previa antes de escribir.
- Migración aplicada en Neon y despliegue realizado el 28/12/2026: Worker en Cloudflare
  (`enigma-terminal`) y frontend en Firebase Hosting (`aldoartesanias`), con el secreto
  antiguo `OPENROUTER_API_KEY` eliminado del Worker.
- El ERP ya no usa `neondb_owner` en el navegador: usa `erp_app` (DML sin DDL).
- Los scripts de administración deben usar `ADMIN_DATABASE_URL`; `VITE_DATABASE_URL`
  ahora es `erp_app` y no puede crear ni alterar tablas.
- Pendiente a futuro: migrar las consultas del navegador al Worker para que el navegador
  no tenga ninguna credencial de base de datos.
- `start_url` del PWA sigue en `/dashboard-master`; se puede cambiar a `/terminal` si se
  quiere que la app abra directo en la terminal.

## Archivos clave

```text
worker/src/index.js             Worker: auth, acciones, ejecución
worker/src/parser.js            reglas, módulos, parciales, comandos
worker/src/texto.js             normalización y typos
worker/src/vocabulario.js       vocabulario aprendido y pendientes
worker/src/consultas.js         SQL fija y parametrizada
worker/src/validateSql.js       validación y LIMIT
worker/dev-server.mjs           servidor local
worker/wrangler.toml            configuración de Cloudflare
worker/test/e2e.mjs             pruebas de extremo a extremo
scripts/terminal_vocabulario.sql tablas, permisos y roles del vocabulario
scripts/migrate_terminal.mjs     aplica la migración y siembra el vocabulario
src/pages/Terminal/             pantalla de la terminal
src/App.jsx                     ruta /terminal
src/pages/DashboardMaster.jsx   tarjeta de acceso
```
