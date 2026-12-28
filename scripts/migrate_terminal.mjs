// Migracion del vocabulario/pendientes del terminal local.
// Uso: node scripts/migrate_terminal.mjs
// Lee ADMIN_DATABASE_URL de .env y escribe VOCAB_DATABASE_URL en worker/.dev.vars.

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { neon } from "../worker/node_modules/@neondatabase/serverless/index.mjs";
import { VOCABULARIO_INICIAL } from "../worker/src/catalogo.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const envPath = path.join(root, ".env");
const devVarsPath = path.join(root, "worker", ".dev.vars");
const sqlPath = path.join(here, "terminal_vocabulario.sql");

function parseEnvFile(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  for (const rawLine of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const i = line.indexOf("=");
    if (i <= 0) continue;
    const key = line.slice(0, i).trim();
    let value = line.slice(i + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

function escapeLiteral(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function passwordFromUrl(urlText) {
  if (!urlText) return null;
  try {
    return decodeURIComponent(new URL(urlText).password) || null;
  } catch {
    return null;
  }
}

const env = { ...parseEnvFile(envPath), ...process.env };
const adminUrl = env.ADMIN_DATABASE_URL;
if (!adminUrl) {
  console.error("Falta ADMIN_DATABASE_URL en .env o en el entorno.");
  process.exit(1);
}

const devVars = parseEnvFile(devVarsPath);
const sql = neon(adminUrl);

async function main() {
  const roleRows = await sql.query(
    "SELECT rolname FROM pg_roles WHERE rolname = 'erp_vocab'"
  );
  const existeRol = roleRows.length > 0;

  let password = env.VOCAB_DB_PASSWORD || passwordFromUrl(devVars.VOCAB_DATABASE_URL);
  const debeFijarPassword = !existeRol || Boolean(env.VOCAB_DB_PASSWORD) || !password;
  if (!password) {
    password = crypto.randomBytes(24).toString("hex");
  }

  if (!existeRol) {
    await sql.query(
      `CREATE ROLE erp_vocab LOGIN PASSWORD ${escapeLiteral(password)}`
    );
    console.log("Rol erp_vocab creado.");
  } else if (debeFijarPassword) {
    await sql.query(
      `ALTER ROLE erp_vocab WITH LOGIN PASSWORD ${escapeLiteral(password)}`
    );
    console.log("Password del rol erp_vocab actualizado.");
  } else {
    console.log("Rol erp_vocab ya existe; se conserva su password.");
  }

  const statements = fs.readFileSync(sqlPath, "utf8")
    .replace(/^\s*--.*$/gm, "")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const stmt of statements) {
    await sql.query(stmt);
  }
  console.log("Tablas, indices y permisos aplicados.");

  const filas = VOCABULARIO_INICIAL.map((r) => {
    const sinonimos = Array.isArray(r.sinonimos) ? r.sinonimos : [];
    const arreglo = sinonimos.length
      ? `ARRAY[${sinonimos.map(escapeLiteral).join(", ")}]::text[]`
      : "'{}'::text[]";
    return `(${escapeLiteral(r.palabra)}, ${escapeLiteral(r.tipo)}, ${escapeLiteral(String(r.valor))}, ${arreglo}, 'inicial')`;
  });
  if (filas.length) {
    await sql.query(
      `INSERT INTO public.terminal_vocabulario (palabra, tipo, valor, sinonimos, origen)
       VALUES ${filas.join(", ")}
       ON CONFLICT (palabra) DO NOTHING`
    );
  }
  console.log(`Vocabulario inicial sembrado (${filas.length} entradas).`);

  const baseUrl = devVars.DATABASE_URL;
  if (!baseUrl) {
    console.log("No se encontro DATABASE_URL en worker/.dev.vars; configura VOCAB_DATABASE_URL manualmente.");
    return;
  }

  const url = new URL(baseUrl);
  url.username = "erp_vocab";
  url.password = password;
  const vocabUrl = url.toString();

  let lineas = fs.existsSync(devVarsPath)
    ? fs.readFileSync(devVarsPath, "utf8").split(/\r?\n/)
    : [];
  let reemplazado = false;
  lineas = lineas.map((linea) => {
    if (/^VOCAB_DATABASE_URL=/.test(linea.trim())) {
      reemplazado = true;
      return `VOCAB_DATABASE_URL=${vocabUrl}`;
    }
    return linea;
  });
  if (!reemplazado) {
    while (lineas.length && lineas[lineas.length - 1] === "") lineas.pop();
    lineas.push(`VOCAB_DATABASE_URL=${vocabUrl}`);
  }
  fs.writeFileSync(devVarsPath, `${lineas.join("\n")}\n`, "utf8");
  console.log("worker/.dev.vars actualizado con VOCAB_DATABASE_URL (sin mostrarlo).");
}

main().catch((err) => {
  console.error("Error en la migracion:", err.code || err.message);
  process.exit(1);
});
