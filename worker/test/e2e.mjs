import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { neon } from "@neondatabase/serverless";
import { validateSql } from "../src/validateSql.js";
import { answerQuestion } from "../src/index.js";
import { parsear } from "../src/parser.js";
import { construirVocabulario } from "../src/vocabulario.js";
import { VOCABULARIO_INICIAL } from "../src/catalogo.js";
import { normalizar } from "../src/texto.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(here, "..", ".dev.vars");

const env = {};
for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
  const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
  if (m) env[m[1]] = m[2];
}

const results = [];
const add = (nombre, ok, detalle) => results.push({ nombre, ok, detalle });

// ---------- 1. Validador de SQL ----------
const debenFallar = [
  "DROP TABLE pedidos",
  "SELECT 1; DELETE FROM pedidos",
  "WITH x AS (DELETE FROM pedidos RETURNING *) SELECT * FROM x",
  "SELECT * FROM pedidos -- comentario",
  "SELECT * FROM pedidos /* oculto */",
  "SELECT * FROM pg_catalog.pg_tables",
  "SELECT * FROM information_schema.tables",
  "SELECT * INTO copia FROM pedidos",
  "UPDATE pedidos SET monto_saldo = 0",
  "SELECT * FROM pedidos FOR UPDATE",
  "```sql\nSELECT 1\n```",
];

for (const q of debenFallar) {
  try {
    validateSql(q);
    add(`rechaza: ${q.slice(0, 45)}`, false, "NO fue rechazada");
  } catch {
    add(`rechaza: ${q.slice(0, 45)}`, true, "");
  }
}

const conLimite = validateSql("SELECT id_pedido FROM pedidos ORDER BY id_pedido");
add("agrega LIMIT 200", /\bLIMIT 200\b/.test(conLimite), conLimite.replace(/\s+/g, " "));

const limiteAlto = validateSql("SELECT id_pedido FROM pedidos LIMIT 99999");
add("baja LIMIT 99999 a 200", /LIMIT 200/.test(limiteAlto) && !/99999/.test(limiteAlto), limiteAlto.replace(/\s+/g, " "));

const literales = validateSql("SELECT id_pedido FROM pedidos WHERE nombre_cliente = 'drop; delete'");
add("no bloquea texto con palabras prohibidas", /'drop; delete'/.test(literales), "");

// ---------- 2. Permisos de base de datos ----------
try {
  const sql = neon(env.DATABASE_URL);
  await sql.query("SELECT count(*) FROM public.ventas");
  add("DB rechaza ventas para erp_lectura", false, "la consulta pasó");
} catch (e) {
  add("DB rechaza ventas para erp_lectura", e.code === "42501", e.message);
}

try {
  const sql = neon(env.DATABASE_URL);
  await sql.query("DROP TABLE IF EXISTS public.__perm_test__");
  add("DB rechaza DROP para erp_lectura", false, "el DROP pasó");
} catch (e) {
  add("DB rechaza DROP para erp_lectura", e.code === "42501" || e.code === "25006", e.message);
}

try {
  const sql = neon(env.DATABASE_URL);
  await sql.query("SELECT count(*)::int AS c FROM public.produccion_taller");
  await sql.query("SELECT count(*)::int AS c FROM public.terminal_vocabulario");
  await sql.query("SELECT count(*)::int AS c FROM public.terminal_pendientes");
  add("erp_lectura lee produccion_taller y tablas del terminal", true, "");
} catch (e) {
  add("erp_lectura lee produccion_taller y tablas del terminal", false, e.message);
}

if (env.VOCAB_DATABASE_URL) {
  try {
    const sql = neon(env.VOCAB_DATABASE_URL);
    await sql.query("SELECT count(*) FROM public.pedidos");
    add("erp_vocab no puede leer pedidos", false, "la consulta pasó");
  } catch (e) {
    add("erp_vocab no puede leer pedidos", e.code === "42501", e.message);
  }

  const marca = `test_perm_${Date.now()}`;
  try {
    const sql = neon(env.VOCAB_DATABASE_URL);
    await sql.query(
      "INSERT INTO public.terminal_pendientes (tipo, texto) VALUES ('consulta', $1)",
      [marca]
    );
    await sql.query(
      "UPDATE public.terminal_pendientes SET veces = veces + 1 WHERE tipo = 'consulta' AND texto = $1",
      [marca]
    );
    await sql.query(
      "DELETE FROM public.terminal_pendientes WHERE tipo = 'consulta' AND texto = $1",
      [marca]
    );
    add("erp_vocab escribe solo en tablas del terminal", true, "");
  } catch (e) {
    add("erp_vocab escribe solo en tablas del terminal", false, e.message);
  }
} else {
  add("VOCAB_DATABASE_URL configurado", false, "falta en worker/.dev.vars");
}

// ---------- 3. Parser de reglas ----------
const fechaLima = (() => {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (t) => Number((partes.find((p) => p.type === t) || {}).value);
  return { anio: get("year"), mes: get("month"), dia: get("day") };
})();

const vocabEstatico = construirVocabulario(
  VOCABULARIO_INICIAL.map((r) => ({
    palabra: r.palabra,
    tipo: r.tipo,
    valor: String(r.valor),
    sinonimos: r.sinonimos || [],
  }))
);
const parse = (texto, extra = {}) =>
  parsear(texto, { ahora: new Date(), vocab: vocabEstatico, modulo: "inicio", ...extra });

{
  const r = parse("PULSERAS de COBRE de DICIEMBRE");
  add("normaliza mayúsculas/tildes y detecta mes sin año", r.accion === "parcial" && /diciembre/i.test(r.mensaje), JSON.stringify(r).slice(0, 200));
}

{
  const r = parse("pedidos pendents de deciembre");
  const ok = r.accion === "consulta"
    && r.filtros.pendiente_general === true
    && r.filtros.periodo
    && r.filtros.periodo.inicio === `${fechaLima.anio}-12-01`;
  add("corrige typos y asume año actual con aviso", ok, JSON.stringify(r.filtros || r));
}

{
  const r = parse("cuántos pedidos pendientes tengo");
  add("infiere módulo pedidos", r.accion === "consulta" && r.modulo === "pedidos" && r.filtros.intencion === "contar_pedidos", JSON.stringify(r).slice(0, 180));
}

{
  const r = parse("/pedidos");
  add("/pedidos muestra ayuda con botones", r.accion === "ayuda" && r.modulo === "pedidos" && r.opciones.length >= 3, "");
}

{
  const r = parse("/clientes patricia");
  add("/clientes busca por nombre", r.accion === "consulta" && r.modulo === "clientes" && r.filtros.intencion === "clientes_buscar" && r.filtros.buscar === "patricia", "");
}

{
  const r = parse("/produccion pendientes");
  add("/produccion pendientes consulta por fabricar", r.accion === "consulta" && r.filtros.intencion === "produccion_pendientes", "");
}

{
  const r = parse("/produccion en proceso");
  add("/produccion en proceso lista en proceso", r.accion === "consulta" && r.filtros.intencion === "produccion_en_proceso", "");
}

{
  const r = parse("/produccion terminados");
  add("/produccion terminados lista terminados", r.accion === "consulta" && r.filtros.intencion === "produccion_terminados", "");
}

{
  const r = parse("pulseras de cobre de diciembre");
  const ok = r.accion === "parcial"
    && r.mensaje.includes("Entendí")
    && r.opciones.length === 3
    && r.opciones.every((o) => o.enviar && o.label);
  add("consulta parcial pide medida con botones", ok, r.mensaje);
}

{
  const r = parse("cuántas pulseras o anillos de cobre he preparado en enero");
  const ok = r.accion === "parcial"
    && r.opciones.length === 2
    && r.opciones[0].enviar.startsWith("/pedidos")
    && r.opciones[1].enviar.startsWith("/produccion");
  add("preparado pregunta vendidos o fabricados", ok, r.mensaje);
}

{
  const r = parse("/pedidos resumen del mes");
  const inicio = `${fechaLima.anio}-${String(fechaLima.mes).padStart(2, "0")}-01`;
  add("resumen del mes usa mes actual", r.accion === "consulta" && r.filtros.intencion === "resumen_mes" && r.filtros.periodo.inicio === inicio, JSON.stringify(r.filtros.periodo || {}));
}

{
  const r = parse("/pedidos saldo de Patricia Polanco");
  add("extrae cliente tras saldo", r.accion === "consulta" && r.filtros.intencion === "saldo_cliente" && r.filtros.cliente === "patricia polanco", JSON.stringify(r).slice(0, 220));
}

{
  const r = parse("xyzzy");
  add("desconocido en inicio ofrece módulos clicables", r.accion === "falta" && r.opciones.some((o) => o.enviar === "/pedidos"), r.mensaje);
}

{
  const r = parse("/aprender chapa");
  add("aprender sin tipo pide tipo con botones", r.accion === "aprender_tipo" && r.opciones.length > 0, r.mensaje);
}

{
  const r = parse("/aprender chapa metal");
  add("aprender sin valor pide valor con botones", r.accion === "aprender_valor" && r.opciones.length > 0, r.mensaje);
}

// ---------- 4. Motor local contra Neon ----------
const db = neon(env.DATABASE_URL);

const FECHA_OPERATIVA = `(CASE
  WHEN (p.fecha_pedido AT TIME ZONE 'UTC')::time = TIME '00:00:00'
    THEN (p.fecha_pedido AT TIME ZONE 'UTC')::date
  ELSE (p.fecha_pedido AT TIME ZONE 'America/Lima')::date
END)`;
const FECHA_PRODUCCION = `COALESCE(pt.fecha_produccion, pt.fecha_inicio_produccion, (pt.created_at AT TIME ZONE 'America/Lima')::date)`;
const NORM_PED = (a) => `translate(lower(btrim(COALESCE(${a}.nombre_cliente, ''))), 'áéíóúüñ', 'aeiouun')`;
const NORM_CLI = (a) => `translate(lower(btrim(COALESCE(${a}.nombre, ''))), 'áéíóúüñ', 'aeiouun')`;
const SIN_ACENTOS = (e) => `translate(lower(COALESCE(${e}, '')), 'áéíóúüñ', 'aeiouun')`;

async function consultaDirecta(sql, params = []) {
  return params.length ? db.query(sql, params) : db.query(sql);
}

function rangoMes(anio, mes) {
  const mm = String(mes).padStart(2, "0");
  const sigMes = mes === 12 ? 1 : mes + 1;
  const sigAnio = mes === 12 ? anio + 1 : anio;
  return {
    inicio: `${anio}-${mm}-01`,
    fin: `${sigAnio}-${String(sigMes).padStart(2, "0")}-01`,
  };
}

async function probarIgual(nombre, pregunta, sqlEsperado, params = [], opciones = {}) {
  try {
    const r = await answerQuestion(env, pregunta, [], undefined, opciones);
    const esperado = await consultaDirecta(sqlEsperado, params);
    const coincide = r.tipo === "sql" && JSON.stringify(r.rows) === JSON.stringify(esperado);
    add(nombre, coincide, coincide
      ? `${r.rowCount} fila(s) | ${JSON.stringify(r.rows).slice(0, 200)}`
      : `tipo=${r.tipo} | obtenido=${JSON.stringify(r.rows)} | directo=${JSON.stringify(esperado)} | ${r.mensaje || ""}`);
    return r;
  } catch (e) {
    add(nombre, false, `${e.code || ""} ${e.message}`);
    return null;
  }
}

const dic = rangoMes(fechaLima.anio, 12);
const mesActual = rangoMes(fechaLima.anio, fechaLima.mes);
const ene = rangoMes(fechaLima.anio, 1);

await probarIgual(
  "pendientes: cuenta pedidos no entregados o con saldo",
  "cuántos pedidos pendientes tengo",
  `SELECT COUNT(*)::int AS pedidos
   FROM public.pedidos p
   WHERE lower(btrim(COALESCE(p.estado_pedido, ''))) <> 'entregado'
      OR COALESCE(p.monto_saldo, 0) > 0`
);

await probarIgual(
  "ingresos de diciembre coincide con SQL directo",
  "/pedidos ingresos de diciembre",
  `SELECT
     COUNT(*)::int AS pedidos,
     COALESCE(SUM(p.monto_a_cuenta), 0)::numeric(12,2) AS monto_cobrado,
     COALESCE(SUM(CASE WHEN COALESCE(p.monto_saldo, 0) > 0 THEN p.monto_saldo ELSE 0 END), 0)::numeric(12,2) AS saldo_pendiente
   FROM public.pedidos p
   WHERE ${FECHA_OPERATIVA} >= $1::date AND ${FECHA_OPERATIVA} < $2::date`,
  [dic.inicio, dic.fin]
);

await probarIgual(
  "suma de pedidos pagados de diciembre coincide",
  "/pedidos la suma de pedidos pagados del mes de diciembre",
  `SELECT
     COUNT(*)::int AS pedidos,
     COALESCE(SUM(p.monto_a_cuenta), 0)::numeric(12,2) AS monto_cobrado,
     COALESCE(SUM(CASE WHEN COALESCE(p.monto_saldo, 0) > 0 THEN p.monto_saldo ELSE 0 END), 0)::numeric(12,2) AS saldo_pendiente
   FROM public.pedidos p
   WHERE p.cancelado = true
     AND ${FECHA_OPERATIVA} >= $1::date AND ${FECHA_OPERATIVA} < $2::date`,
  [dic.inicio, dic.fin]
);

await probarIgual(
  "resumen del mes coincide con SQL directo",
  "/pedidos resumen del mes",
  `SELECT
     COALESCE(SUM(p.monto_a_cuenta), 0)::numeric(12,2) AS ingresos_cobrados,
     COUNT(*) FILTER (WHERE p.cancelado = true)::int AS pedidos_pagados,
     COUNT(*) FILTER (WHERE COALESCE(p.monto_saldo, 0) > 0)::int AS pendientes_pago,
     COUNT(*) FILTER (WHERE lower(btrim(COALESCE(p.estado_pedido, ''))) <> 'entregado')::int AS pendientes_entrega,
     COALESCE(SUM(CASE WHEN COALESCE(p.monto_saldo, 0) > 0 THEN p.monto_saldo ELSE 0 END), 0)::numeric(12,2) AS saldo_pendiente
   FROM public.pedidos p
   WHERE ${FECHA_OPERATIVA} >= $1::date AND ${FECHA_OPERATIVA} < $2::date`,
  [mesActual.inicio, mesActual.fin]
);

await probarIgual(
  "saldo total pendiente coincide",
  "/pedidos cuánto me deben",
  `SELECT
     COALESCE(SUM(p.monto_saldo), 0)::numeric(12,2) AS saldo_pendiente,
     COUNT(*)::int AS pedidos
   FROM public.pedidos p
   WHERE COALESCE(p.monto_saldo, 0) > 0`
);

await probarIgual(
  "saldo del último pedido coincide",
  "/pedidos saldo del último pedido",
  `SELECT
     p.id_pedido,
     to_char(${FECHA_OPERATIVA}, 'YYYY-MM-DD') AS fecha,
     to_char(p.fecha_entrega, 'YYYY-MM-DD') AS entrega,
     btrim(p.nombre_cliente) AS cliente,
     COALESCE(p.estado_pedido, '') AS estado,
     p.precio_total::numeric(12,2) AS total,
     p.monto_a_cuenta::numeric(12,2) AS pagado,
     p.monto_saldo::numeric(12,2) AS saldo,
     p.cancelado AS cancelado
   FROM public.pedidos p
   ORDER BY p.fecha_pedido DESC, p.id_pedido DESC
   LIMIT 1`
);

await probarIgual(
  "último pedido con saldo pendiente coincide",
  "/pedidos último pedido con saldo pendiente",
  `SELECT
     p.id_pedido,
     to_char(${FECHA_OPERATIVA}, 'YYYY-MM-DD') AS fecha,
     to_char(p.fecha_entrega, 'YYYY-MM-DD') AS entrega,
     btrim(p.nombre_cliente) AS cliente,
     COALESCE(p.estado_pedido, '') AS estado,
     p.precio_total::numeric(12,2) AS total,
     p.monto_a_cuenta::numeric(12,2) AS pagado,
     p.monto_saldo::numeric(12,2) AS saldo,
     p.cancelado AS cancelado
   FROM public.pedidos p
   WHERE COALESCE(p.monto_saldo, 0) > 0
   ORDER BY p.fecha_pedido DESC, p.id_pedido DESC
   LIMIT 1`
);

// Pulseras de cobre de diciembre: parcial -> opción unidades -> SQL directo
{
  try {
    const parcial = await answerQuestion(env, "/pedidos pulseras de cobre de diciembre", [], undefined, { modulo: "inicio" });
    const opcionUnidades = (parcial.opciones || []).find((o) => /unidades/i.test(o.enviar));
    const r = opcionUnidades ? await answerQuestion(env, opcionUnidades.enviar, [], undefined, { modulo: parcial.modulo }) : null;
    const esperado = await consultaDirecta(
      `SELECT
         COALESCE(SUM(d.cantidad), 0)::int AS cantidad,
         COALESCE(SUM(d.cantidad * d.precio_unitario), 0)::numeric(12,2) AS monto
       FROM public.detalles_pedido d
       JOIN public.pedidos p ON p.id_pedido = d.id_pedido
       WHERE lower(btrim(COALESCE(d.metal, ''))) = 'cobre'
         AND lower(btrim(COALESCE(d.tipo_producto, ''))) = 'pulsera'
         AND ${SIN_ACENTOS("d.tipo_producto")} NOT LIKE '%envio%'
         AND ${SIN_ACENTOS("d.nombre_producto")} NOT LIKE '%envio%'
         AND ${FECHA_OPERATIVA} >= $1::date AND ${FECHA_OPERATIVA} < $2::date`,
      [dic.inicio, dic.fin]
    );
    const ok = parcial.tipo === "parcial"
      && parcial.opciones.length === 3
      && r && r.tipo === "sql"
      && r.rows[0].cantidad === esperado[0].cantidad
      && r.rows[0].monto === esperado[0].monto;
    add("pulseras de cobre de diciembre: parcial y opción unidades", ok, JSON.stringify(r && r.rows));
  } catch (e) {
    add("pulseras de cobre de diciembre: parcial y opción unidades", false, e.message);
  }
}

// Agregado por producto con TOTAL (vendidos enero)
{
  try {
    const r = await answerQuestion(env, "/pedidos cuantas pulseras o anillos de cobre he en enero vendidos", [], undefined, { modulo: "inicio" });
    const esperado = await consultaDirecta(
      `SELECT
         COALESCE(SUM(d.cantidad), 0)::int AS cantidad,
         COALESCE(SUM(d.cantidad * d.precio_unitario), 0)::numeric(12,2) AS monto
       FROM public.detalles_pedido d
       JOIN public.pedidos p ON p.id_pedido = d.id_pedido
       WHERE lower(btrim(COALESCE(d.metal, ''))) = 'cobre'
         AND lower(btrim(COALESCE(d.tipo_producto, ''))) IN ('pulsera', 'anillo')
         AND p.cancelado = true
         AND ${SIN_ACENTOS("d.tipo_producto")} NOT LIKE '%envio%'
         AND ${SIN_ACENTOS("d.nombre_producto")} NOT LIKE '%envio%'
         AND ${FECHA_OPERATIVA} >= $1::date AND ${FECHA_OPERATIVA} < $2::date`,
      [ene.inicio, ene.fin]
    );
    const rows = r && r.tipo === "sql" ? r.rows : [];
    const total = rows.find((x) => x.producto === "TOTAL");
    const cantidadTotal = rows.filter((x) => x.producto !== "TOTAL").reduce((s, x) => s + Number(x.cantidad || 0), 0);
    const ok = r && r.tipo === "sql"
      && r.columns.includes("producto")
      && (rows.length === 0 || (total && total.cantidad === cantidadTotal && total.cantidad === esperado[0].cantidad));
    add("agregado por producto incluye TOTAL (vendidos)", ok, JSON.stringify(rows));
  } catch (e) {
    add("agregado por producto incluye TOTAL (vendidos)", false, e.message);
  }
}

// Agregado por producto con TOTAL (producción enero)
{
  try {
    const r = await answerQuestion(env, "/produccion cuantas pulseras o anillos de cobre he en enero fabricados", [], undefined, { modulo: "inicio" });
    const esperado = await consultaDirecta(
      `SELECT COALESCE(SUM(pt.cantidad), 0)::int AS cantidad
       FROM public.produccion_taller pt
       WHERE lower(btrim(COALESCE(pt.estado_produccion, ''))) = 'terminado'
         AND lower(btrim(COALESCE(pt.metal, ''))) = 'cobre'
         AND lower(btrim(COALESCE(pt.tipo_producto, ''))) IN ('pulsera', 'anillo')
         AND ${FECHA_PRODUCCION} >= $1::date AND ${FECHA_PRODUCCION} < $2::date`,
      [ene.inicio, ene.fin]
    );
    const rows = r && r.tipo === "sql" ? r.rows : [];
    const total = rows.find((x) => x.producto === "TOTAL");
    const cantidadTotal = rows.filter((x) => x.producto !== "TOTAL").reduce((s, x) => s + Number(x.cantidad || 0), 0);
    const ok = r && r.tipo === "sql"
      && r.columns.includes("producto")
      && (rows.length === 0 || (total && total.cantidad === cantidadTotal && total.cantidad === esperado[0].cantidad));
    add("agregado por producto incluye TOTAL (producción)", ok, JSON.stringify(rows));
  } catch (e) {
    add("agregado por producto incluye TOTAL (producción)", false, e.message);
  }
}

// Cliente dinámico (sin depender de datos de 2026)
let clienteConSaldo = null;
try {
  const rows = await consultaDirecta(
    "SELECT btrim(nombre_cliente) AS nombre FROM public.pedidos WHERE COALESCE(monto_saldo, 0) > 0 ORDER BY id_pedido DESC LIMIT 1"
  );
  clienteConSaldo = rows[0] ? rows[0].nombre : null;
} catch {
  clienteConSaldo = null;
}

if (clienteConSaldo) {
  await probarIgual(
    "saldo de cliente coincide con SQL directo",
    `/pedidos saldo de ${clienteConSaldo}`,
    `SELECT
       MIN(btrim(p.nombre_cliente)) AS cliente,
       COUNT(*) FILTER (WHERE COALESCE(p.monto_saldo, 0) > 0)::int AS pedidos,
       COALESCE(SUM(CASE WHEN COALESCE(p.monto_saldo, 0) > 0 THEN p.monto_saldo ELSE 0 END), 0)::numeric(12,2) AS saldo_pendiente
     FROM public.pedidos p
     WHERE ${NORM_PED("p")} = $1
     GROUP BY lower(btrim(COALESCE(p.nombre_cliente, '')))
     ORDER BY saldo_pendiente DESC, cliente ASC`,
    [normalizar(clienteConSaldo)]
  );

  await probarIgual(
    "pedidos de cliente coinciden con SQL directo",
    `/pedidos pedidos de ${clienteConSaldo}`,
    `SELECT
       p.id_pedido,
       to_char(${FECHA_OPERATIVA}, 'YYYY-MM-DD') AS fecha,
       to_char(p.fecha_entrega, 'YYYY-MM-DD') AS entrega,
       btrim(p.nombre_cliente) AS cliente,
       COALESCE(p.estado_pedido, '') AS estado,
       p.precio_total::numeric(12,2) AS total,
       p.monto_a_cuenta::numeric(12,2) AS pagado,
       p.monto_saldo::numeric(12,2) AS saldo,
       p.cancelado AS cancelado
     FROM public.pedidos p
     WHERE ${NORM_PED("p")} = $1
     ORDER BY p.fecha_pedido DESC, p.id_pedido DESC`,
    [normalizar(clienteConSaldo)]
  );
} else {
  const r = await probarIgual(
    "saldo de cliente inexistente devuelve 0 filas",
    "/pedidos saldo de Cliente Inexistente Prueba",
    `SELECT
       MIN(btrim(p.nombre_cliente)) AS cliente,
       COUNT(*) FILTER (WHERE COALESCE(p.monto_saldo, 0) > 0)::int AS pedidos,
       COALESCE(SUM(CASE WHEN COALESCE(p.monto_saldo, 0) > 0 THEN p.monto_saldo ELSE 0 END), 0)::numeric(12,2) AS saldo_pendiente
     FROM public.pedidos p
     WHERE ${NORM_PED("p")} = $1
     GROUP BY lower(btrim(COALESCE(p.nombre_cliente, '')))
     ORDER BY saldo_pendiente DESC, cliente ASC`,
    ["cliente inexistente prueba"]
  );
  add("cliente sin datos de prueba", r && r.tipo === "sql", r && r.aviso ? r.aviso : "");
}

// Pedido por número
let idPedido = 999999;
try {
  const rows = await consultaDirecta("SELECT id_pedido FROM public.pedidos ORDER BY id_pedido DESC LIMIT 1");
  if (rows[0]) idPedido = rows[0].id_pedido;
} catch {
  idPedido = 999999;
}
await probarIgual(
  "saldo del pedido N coincide con SQL directo",
  `/pedidos saldo del pedido ${idPedido}`,
  `SELECT
     p.id_pedido,
     to_char(${FECHA_OPERATIVA}, 'YYYY-MM-DD') AS fecha,
     to_char(p.fecha_entrega, 'YYYY-MM-DD') AS entrega,
     btrim(p.nombre_cliente) AS cliente,
     COALESCE(p.estado_pedido, '') AS estado,
     p.precio_total::numeric(12,2) AS total,
     p.monto_a_cuenta::numeric(12,2) AS pagado,
     p.monto_saldo::numeric(12,2) AS saldo,
     p.cancelado AS cancelado
   FROM public.pedidos p
   WHERE p.id_pedido = $1`,
  [idPedido]
);

// ---------- 5. Clientes ----------
{
  try {
    const r = await answerQuestion(env, "/clientes lista de clientes", [], undefined, { modulo: "inicio" });
    const esperado = await consultaDirecta("SELECT COUNT(*)::int AS n FROM public.clientes");
    const rows = r && r.tipo === "sql" ? r.rows : [];
    const ordenados = rows.map((x) => normalizar(x.nombre));
    const ordenOk = ordenados.every((n, i) => i === 0 || ordenados[i - 1] <= n);
    const colsOk = ["nombre", "telefono", "pedidos", "saldo_pendiente", "posible_duplicado"]
      .every((c) => (r.columns || []).includes(c));
    const avisoSinCliente = (r.avisos || []).some((a) => /no están en clientes/i.test(a));
    const ok = r && r.tipo === "sql" && rows.length === esperado[0].n && ordenOk && colsOk;
    add("clientes: lista alfabética con saldo y duplicados", ok, `filas=${rows.length} esperado=${esperado[0].n} avisoSinCliente=${avisoSinCliente}`);
  } catch (e) {
    add("clientes: lista alfabética con saldo y duplicados", false, e.message);
  }
}

let primerCliente = null;
try {
  const rows = await consultaDirecta("SELECT btrim(nombre) AS nombre FROM public.clientes ORDER BY lower(btrim(nombre)) LIMIT 1");
  primerCliente = rows[0] ? rows[0].nombre : null;
} catch {
  primerCliente = null;
}

{
  const nombre = primerCliente || "cliente";
  const palabra = normalizar(nombre).split(" ")[0] || "cliente";
  try {
    const r = await answerQuestion(env, `/clientes ${palabra}`, [], undefined, { modulo: "inicio" });
    const esperado = await consultaDirecta(
      `SELECT p.id_pedido
       FROM public.pedidos p
       WHERE ${NORM_PED("p")} LIKE $1
          OR EXISTS (
            SELECT 1 FROM public.clientes c
            WHERE ${NORM_CLI("c")} LIKE $1 AND ${NORM_CLI("c")} = ${NORM_PED("p")}
          )
       ORDER BY p.fecha_pedido DESC, p.id_pedido DESC`,
      [`%${normalizar(palabra)}%`]
    );
    const ids = (r.rows || []).map((x) => x.id_pedido);
    const esperados = esperado.map((x) => x.id_pedido);
    const ok = r.tipo === "sql" && JSON.stringify(ids) === JSON.stringify(esperados);
    add("clientes: búsqueda parcial muestra pedidos", ok, `obtenido=${ids.length} directo=${esperados.length}`);
  } catch (e) {
    add("clientes: búsqueda parcial muestra pedidos", false, e.message);
  }
}

// ---------- 6. Producción ----------
{
  try {
    const r = await answerQuestion(env, "/produccion pendientes", [], undefined, { modulo: "inicio" });
    const esperado = await consultaDirecta(
      `SELECT COUNT(*)::int AS n
       FROM public.pedidos p
       JOIN public.detalles_pedido d ON d.id_pedido = p.id_pedido
       WHERE ${SIN_ACENTOS("d.tipo_producto")} NOT LIKE '%envio%'
         AND ${SIN_ACENTOS("d.nombre_producto")} NOT LIKE '%envio%'
         AND NOT EXISTS (
           SELECT 1 FROM public.produccion_taller pr
           WHERE pr.estado_produccion <> 'anulado'
             AND (
               pr.detalle_pedido_id = d.id_detalle
               OR (
                 pr.pedido_id = p.id_pedido
                 AND btrim(COALESCE(d.nombre_producto, '')) <> ''
                 AND POSITION(lower(btrim(d.nombre_producto)) IN lower(COALESCE(pr.nombre_producto, ''))) > 0
               )
             )
         )`
    );
    const esperadoFilas = Math.min(esperado[0].n, 200);
    const ok = r.tipo === "sql" && r.rowCount === esperadoFilas;
    add("producción: pendientes por fabricar coincide con lógica ERP", ok, `obtenido=${r.rowCount} directo=${esperadoFilas}`);
    const ordenOk = (r.rows || []).every((row, i, arr) => {
      if (i === 0) return true;
      const prev = arr[i - 1];
      const a = row.fecha_entrega || "9999-12-31";
      const b = prev.fecha_entrega || "9999-12-31";
      return a >= b;
    });
    add("producción: pendientes prioriza fecha de entrega", ordenOk, "");
  } catch (e) {
    add("producción: pendientes por fabricar coincide con lógica ERP", false, e.message);
  }
}

for (const [intent, estado, pregunta] of [
  ["en_proceso", "en_proceso", "/produccion en proceso"],
  ["terminados", "terminado", "/produccion terminados"],
]) {
  try {
    const r = await answerQuestion(env, pregunta, [], undefined, { modulo: "inicio" });
    const esperado = await consultaDirecta(
      "SELECT COUNT(*)::int AS n FROM public.produccion_taller WHERE lower(btrim(estado_produccion)) = $1",
      [estado]
    );
    const esperadoFilas = Math.min(esperado[0].n, 200);
    add(`producción: ${intent} coincide`, r.tipo === "sql" && r.rowCount === esperadoFilas, `obtenido=${r.rowCount} directo=${esperadoFilas}`);
  } catch (e) {
    add(`producción: ${intent} coincide`, false, e.message);
  }
}

// ---------- 7. Seguimiento con contexto ----------
{
  try {
    const first = await answerQuestion(env, "/pedidos pulseras de cobre de diciembre unidades", [], undefined, { modulo: "pedidos" });
    const follow = await answerQuestion(env, "¿y de alpaca?", [], undefined, {
      modulo: "pedidos",
      contexto: first.contexto,
    });
    const ok = follow.tipo === "sql"
      && follow.contexto
      && follow.contexto.filtros.metales.join(",") === "alpaca"
      && follow.contexto.filtros.categorias.join(",") === "pulsera"
      && follow.contexto.filtros.periodo
      && follow.contexto.filtros.periodo.inicio === dic.inicio;
    add("seguimiento hereda filtros del contexto", ok, JSON.stringify(follow.contexto && follow.contexto.filtros));
  } catch (e) {
    add("seguimiento hereda filtros del contexto", false, e.message);
  }
}

// ---------- 8. Vocabulario y pendientes ----------
if (env.VOCAB_DATABASE_URL) {
  const vocabSql = neon(env.VOCAB_DATABASE_URL);
  const sufijo = String(Date.now());
  const palabraNueva = `chapatest${sufijo}`;
  const consultaPendiente = `consulta inventada ${sufijo}`;
  try {
    const rPalabra = await answerQuestion(env, `/pedidos ${palabraNueva} de cobre`, [], undefined, { modulo: "pedidos" });
    const rPend = await answerQuestion(env, "/pendientes", [], undefined, { modulo: "pedidos" });
    const pendienteGuardado = (rPend.rows || []).some((x) => x.tipo === "palabra" && x.texto === palabraNueva);
    add("palabra desconocida se guarda en pendientes", rPalabra.tipo === "palabra" && pendienteGuardado, JSON.stringify(rPalabra).slice(0, 200));

    const rAprenderTipo = await answerQuestion(env, `/aprender ${palabraNueva}`, [], undefined, { modulo: "pedidos" });
    const tipoOpcion = (rAprenderTipo.opciones || []).find((o) => /metal/i.test(o.enviar));
    const rAprenderValor = tipoOpcion
      ? await answerQuestion(env, tipoOpcion.enviar, [], undefined, { modulo: "pedidos" })
      : null;
    const valorOpcion = rAprenderValor
      ? (rAprenderValor.opciones || []).find((o) => /cobre/i.test(o.enviar))
      : null;
    const rAprender = valorOpcion
      ? await answerQuestion(env, valorOpcion.enviar, [], undefined, { modulo: "pedidos" })
      : null;
    const filaVocab = await vocabSql.query(
      "SELECT tipo, valor FROM public.terminal_vocabulario WHERE palabra = $1",
      [palabraNueva]
    );
    const aprendido = rAprender && rAprender.tipo === "aprendizaje"
      && filaVocab[0] && filaVocab[0].tipo === "metal" && filaVocab[0].valor === "cobre";
    add("confirmación con botones aprende palabra en Neon", aprendido, JSON.stringify({ rAprender: rAprender && rAprender.mensaje, fila: filaVocab[0] }));

    const rUsar = await answerQuestion(env, `/pedidos ${palabraNueva} de diciembre`, [], undefined, { modulo: "pedidos" });
    const usaAprendida = rUsar.tipo === "parcial" && /cobre/.test(rUsar.mensaje || "");
    add("palabra aprendida se usa en consultas", usaAprendida, rUsar.mensaje || "");

    const rFalta = await answerQuestion(env, "ranking de productos", [], undefined, { modulo: "inicio" });
    const rPend2 = await answerQuestion(env, "/pendientes", [], undefined, { modulo: "pedidos" });
    const consultaGuardada = (rPend2.rows || []).some((x) => x.tipo === "consulta" && x.texto.includes("ranking"));
    add("consulta no soportada se guarda en pendientes", rFalta.tipo === "falta" && consultaGuardada, rFalta.mensaje || "");

    const idPend = (rPend2.rows || []).find((x) => x.tipo === "consulta" && x.texto.includes("ranking"));
    if (idPend) {
      const rDescartar = await answerQuestion(env, `/descartar ${idPend.id}`, [], undefined, { modulo: "pedidos" });
      const rPend3 = await answerQuestion(env, "/pendientes", [], undefined, { modulo: "pedidos" });
      const yaNo = !(rPend3.rows || []).some((x) => x.id === idPend.id);
      add("descartar pendiente lo quita de /pendientes", rDescartar.tipo === "aprendizaje" && yaNo, rDescartar.mensaje || "");
    }

    // limpieza de datos de prueba
    await vocabSql.query("DELETE FROM public.terminal_vocabulario WHERE palabra = $1", [palabraNueva]);
    await vocabSql.query("DELETE FROM public.terminal_pendientes WHERE texto = $1 OR texto LIKE $2", [
      palabraNueva,
      `%${sufijo}%`,
    ]);
    await vocabSql.query("DELETE FROM public.terminal_pendientes WHERE tipo = 'consulta' AND texto LIKE $1", [`ranking%`]).catch(() => {});
  } catch (e) {
    add("flujo de vocabulario y pendientes", false, e.message);
  }
}

// ---------- 9. Auth / HTTP ----------
const handler = (await import("../src/index.js")).default;

{
  const req = new Request("https://worker.test/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question: "¿Cuánto me deben?" }),
  });
  const res = await handler.fetch(req, env);
  add("sin token -> 401", res.status === 401, `status ${res.status}`);
}

{
  const req = new Request("https://worker.test/ask", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer token-invalido-de-prueba",
    },
    body: JSON.stringify({ question: "¿Cuánto me deben?" }),
  });
  const res = await handler.fetch(req, env);
  add("token inválido -> 401", res.status === 401, `status ${res.status}`);
}

{
  const req = new Request("https://worker.test/health", { method: "GET" });
  const res = await handler.fetch(req, env);
  add("health -> 200", res.status === 200, `status ${res.status}`);
}

// ---------- Reporte ----------
console.log("");
for (const r of results) {
  console.log(`${r.ok ? "OK  " : "FALLA"} | ${r.nombre}${r.detalle ? " | " + r.detalle : ""}`);
}
const fallas = results.filter((r) => !r.ok).length;
console.log("");
console.log(`Total: ${results.length} | Fallas: ${fallas}`);
process.exit(fallas ? 1 : 0);
