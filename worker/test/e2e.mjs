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

// ---------- 4. Auth ----------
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
