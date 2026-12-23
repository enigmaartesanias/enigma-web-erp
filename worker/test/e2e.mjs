import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { neon } from "@neondatabase/serverless";
import { validateSql } from "../src/validateSql.js";
import { answerQuestion } from "../src/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(here, "..", ".dev.vars");

const env = {};
for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
  const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
  if (m) env[m[1]] = m[2];
}
if (!env.MODEL) env.MODEL = "nvidia/nemotron-3-ultra-550b-a55b:free";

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

// ---------- 2. Capa de base de datos ----------
try {
  const sql = neon(env.DATABASE_URL);
  await sql.query("SELECT count(*) FROM public.ventas");
  add("DB rechaza ventas", false, "la consulta pasó");
} catch (e) {
  add("DB rechaza ventas", e.code === "42501", e.message);
}

try {
  const sql = neon(env.DATABASE_URL);
  await sql.query("DROP TABLE IF EXISTS public.__perm_test__");
  add("DB rechaza DROP", false, "el DROP pasó");
} catch (e) {
  add("DB rechaza DROP", e.code === "42501" || e.code === "25006", e.message);
}

// ---------- 3. Preguntas reales ----------
const preguntas = [
  "¿Cuánto falta cobrar en total?",
  "¿Cuántas pulseras de cobre se vendieron?",
  "¿Cuántos pedidos pendientes hay?",
  "¿Cuál es el cliente con más pedidos pagados?",
  "¿Cuánto se vendió por mes en 2026?",
];

for (const pregunta of preguntas) {
  try {
    const r = await answerQuestion(env, pregunta, []);
    const resumen = r.tipo === "falta"
      ? `FALTA -> ${r.mensaje}`
      : `${r.rowCount} fila(s) | ${JSON.stringify(r.rows.slice(0, 3))}`;
    add(`P: ${pregunta}`, true, resumen);
    if (r.tipo === "sql") {
      add(`   SQL: ${pregunta}`, true, r.sql.replace(/\s+/g, " ").slice(0, 400));
    }
    if (r.avisos && r.avisos.length) {
      add(`   avisos: ${pregunta}`, true, r.avisos.join(" | "));
    }
  } catch (e) {
    add(`P: ${pregunta}`, false, `${e.code || ""} ${e.message}`);
  }
}

// ---------- 4. Parser local vs consulta directa ----------
const db = neon(env.DATABASE_URL);
const FECHA_OPERATIVA_E2E = `(CASE
  WHEN (p.fecha_pedido AT TIME ZONE 'UTC')::time = TIME '00:00:00'
    THEN (p.fecha_pedido AT TIME ZONE 'UTC')::date
  ELSE (p.fecha_pedido AT TIME ZONE 'America/Lima')::date
END)`;

function periodoMes(mes) {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const anioActual = Number(partes.find((p) => p.type === "year").value);
  const mesActual = Number(partes.find((p) => p.type === "month").value);
  const anio = mes <= mesActual ? anioActual : anioActual - 1;
  const mm = String(mes).padStart(2, "0");
  const siguienteMes = mes === 12 ? 1 : mes + 1;
  const siguienteAnio = mes === 12 ? anio + 1 : anio;
  return {
    anio,
    mes,
    inicio: `${anio}-${mm}-01`,
    fin: `${siguienteAnio}-${String(siguienteMes).padStart(2, "0")}-01`,
  };
}

async function consultaDirecta(sql, params = []) {
  return params.length ? db.query(sql, params) : db.query(sql);
}

async function probarLocal(nombre, pregunta, sqlEsperado, params = [], history = []) {
  try {
    const r = await answerQuestion(env, pregunta, history);
    const esperado = await consultaDirecta(sqlEsperado, params);
    const coincide = JSON.stringify(r.rows) === JSON.stringify(esperado);
    const ok = r.tipo === "sql" && r.modelo === "local" && coincide;
    const detalle = ok
      ? `${r.rowCount} fila(s) | ${JSON.stringify(r.rows)}`
      : `modelo=${r.modelo} tipo=${r.tipo} | obtenido=${JSON.stringify(r.rows)} | directo=${JSON.stringify(esperado)}`;
    add(nombre, ok, detalle);
  } catch (e) {
    add(nombre, false, `${e.code || ""} ${e.message}`);
  }
}

const SQL_VENDIDOS_PRODUCTO = `SELECT
  COALESCE(SUM(d.cantidad), 0)::int AS cantidad,
  COALESCE(SUM(d.cantidad * d.precio_unitario), 0)::numeric(12,2) AS monto
FROM public.detalles_pedido d
JOIN public.pedidos p ON p.id_pedido = d.id_pedido
WHERE lower(btrim(d.metal)) = $1
  AND lower(btrim(d.tipo_producto)) IN (SELECT json_array_elements_text($2::json))
  AND p.cancelado = true
  AND ${FECHA_OPERATIVA_E2E} >= $3::date
  AND ${FECHA_OPERATIVA_E2E} < $4::date`;

const periodoDiciembre = periodoMes(12);
const periodoNoviembre = periodoMes(11);

await probarLocal(
  "local: pulseras de cobre vendidas en diciembre",
  "cuántas pulseras de cobre he vendido en diciembre, cantidad y monto",
  SQL_VENDIDOS_PRODUCTO,
  ["cobre", JSON.stringify(["pulsera"]), periodoDiciembre.inicio, periodoDiciembre.fin]
);

await probarLocal(
  "local: pulseras o anillos de alpaca vendidos en noviembre",
  "pulseras o anillos de alpaca vendidos en noviembre",
  SQL_VENDIDOS_PRODUCTO,
  ["alpaca", JSON.stringify(["pulsera", "anillo"]), periodoNoviembre.inicio, periodoNoviembre.fin]
);

await probarLocal(
  "local: quién me debe saldo",
  "quién me debe saldo",
  `SELECT
    MIN(btrim(p.nombre_cliente)) AS cliente,
    COUNT(*)::int AS pedidos,
    SUM(p.monto_saldo)::numeric(12,2) AS saldo
  FROM public.pedidos p
  WHERE COALESCE(p.monto_saldo, 0) > 0
  GROUP BY lower(btrim(p.nombre_cliente))
  ORDER BY saldo DESC, cliente ASC`
);

await probarLocal(
  "local: pedidos de Mary",
  "pedidos de Mary",
  `SELECT
    p.id_pedido,
    to_char(${FECHA_OPERATIVA_E2E}, 'YYYY-MM-DD') AS fecha,
    btrim(p.nombre_cliente) AS cliente,
    p.precio_total::numeric(12,2) AS total,
    p.monto_a_cuenta::numeric(12,2) AS pagado,
    p.monto_saldo::numeric(12,2) AS saldo,
    p.cancelado AS vendido
  FROM public.pedidos p
  WHERE translate(lower(btrim(p.nombre_cliente)), 'áéíóúüñ', 'aeiouun') LIKE 'mary%'
  ORDER BY p.fecha_pedido DESC, p.id_pedido DESC`
);

const preguntaSeguimientoBase = "cuántas pulseras de cobre he vendido en diciembre, cantidad y monto";
await probarLocal(
  "local: seguimiento '¿y de alpaca?' hereda filtros",
  "¿y de alpaca?",
  SQL_VENDIDOS_PRODUCTO,
  ["alpaca", JSON.stringify(["pulsera"]), periodoDiciembre.inicio, periodoDiciembre.fin],
  [
    { role: "user", content: preguntaSeguimientoBase },
    { role: "assistant", content: "SQL ejecutado: ..." },
  ]
);

// ---------- 5. Auth ----------
const handler = (await import("../src/index.js")).default;

{
  const req = new Request("https://worker.test/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question: "¿Cuánto falta cobrar?" }),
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
    body: JSON.stringify({ question: "¿Cuánto falta cobrar?" }),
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
