import { neon } from "@neondatabase/serverless";
import { validateSql, ValidationError, MAX_ROWS } from "./validateSql.js";
import { parsear } from "./parser.js";
import { construirConsulta } from "./consultas.js";
import { normalizar, distancia } from "./texto.js";
import {
  cargarVocabulario,
  registrarPendiente,
  listarPendientes,
  obtenerPendientePalabra,
  guardarAprendizaje,
  marcarPendiente,
} from "./vocabulario.js";

const MAX_QUESTION_CHARS = 500;
const MAX_BODY_BYTES = 20000;
const AUTH_TIMEOUT_MS = 8000;
const SQL_TIMEOUT_MS = 10000;
const REQUEST_DEADLINE_MS = 20000;

const DEFAULT_ORIGINS = [
  "https://artesaniasenigma.com",
  "https://www.artesaniasenigma.com",
  "https://aldoartesanias.web.app",
  "https://aldoartesanias.firebaseapp.com",
];

const MODULOS_VALIDOS = new Set(["pedidos", "clientes", "produccion"]);

function allowedOrigins(env) {
  const raw = env && env.ALLOWED_ORIGINS;
  if (!raw) return DEFAULT_ORIGINS;
  return raw.split(",").map((s) => s.trim()).filter(Boolean);
}

function corsHeaders(origin, env) {
  const allowed = allowedOrigins(env);
  const value = isAllowedOrigin(origin, env) && origin ? origin : allowed[0];
  return {
    "Access-Control-Allow-Origin": value,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function jsonResponse(data, status, origin, env) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...corsHeaders(origin, env),
    },
  });
}

function fail(code, message, status, origin, env, extra) {
  return jsonResponse(
    { ok: false, error: { code, message, ...(extra || {}) } },
    status,
    origin,
    env
  );
}

function isDevOrigin(origin) {
  return /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);
}

function isAllowedOrigin(origin, env) {
  if (!origin) return true;
  if (env && env.ALLOW_DEV_ORIGINS === "true" && isDevOrigin(origin)) return true;
  return allowedOrigins(env).includes(origin);
}

function bearerToken(request) {
  const header = request.headers.get("Authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : "";
}

async function verifySupabaseToken(token, env) {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    return { ok: false, code: "CONFIG", message: "Faltan SUPABASE_URL o SUPABASE_ANON_KEY" };
  }
  const base = String(env.SUPABASE_URL).replace(/\/+$/, "");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AUTH_TIMEOUT_MS);
  try {
    const res = await fetch(`${base}/auth/v1/user`, {
      headers: {
        apikey: env.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`,
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, code: "AUTH", message: "Token de Supabase inválido o expirado" };
    }
    const user = await res.json();
    if (!user || !user.id) {
      return { ok: false, code: "AUTH", message: "Token de Supabase sin usuario" };
    }
    return { ok: true, user };
  } catch {
    return { ok: false, code: "AUTH", message: "No se pudo validar el token" };
  } finally {
    clearTimeout(timer);
  }
}

async function executeSql(env, query, deadline, params = []) {
  if (!env.DATABASE_URL) {
    const err = new Error("Falta DATABASE_URL");
    err.code = "CONFIG";
    throw err;
  }

  const restante = deadline ? deadline - Date.now() : SQL_TIMEOUT_MS;
  if (restante < 1000) {
    const err = new Error("La consulta tardó demasiado. Intenta de nuevo.");
    err.code = "TIMEOUT";
    throw err;
  }

  const sql = neon(env.DATABASE_URL);
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    Math.max(1000, Math.min(SQL_TIMEOUT_MS, restante))
  );
  try {
    const rows = await Promise.race([
      params.length ? sql.query(query, params) : sql.query(query),
      new Promise((_, reject) => {
        controller.signal.addEventListener("abort", () => {
          const err = new Error("La consulta a la base de datos tardó demasiado. Intenta de nuevo.");
          err.code = "TIMEOUT";
          reject(err);
        });
      }),
    ]);
    return Array.isArray(rows) ? rows : [];
  } finally {
    clearTimeout(timer);
  }
}

function marcarDuplicados(rows) {
  const items = rows.map((row, idx) => ({
    idx,
    nombre: normalizar(row.nombre),
    original: String(row.nombre || "").trim(),
    tel: String(row.telefono || "").replace(/\D/g, ""),
  }));
  const motivos = rows.map(() => new Set());

  const porNombre = new Map();
  const porTelefono = new Map();
  for (const it of items) {
    if (it.nombre) {
      if (!porNombre.has(it.nombre)) porNombre.set(it.nombre, []);
      porNombre.get(it.nombre).push(it);
    }
    if (it.tel.length >= 6) {
      if (!porTelefono.has(it.tel)) porTelefono.set(it.tel, []);
      porTelefono.get(it.tel).push(it);
    }
  }
  for (const grupo of porNombre.values()) {
    if (grupo.length > 1) {
      for (const it of grupo) motivos[it.idx].add("nombre repetido");
    }
  }
  for (const grupo of porTelefono.values()) {
    if (grupo.length > 1) {
      for (const it of grupo) motivos[it.idx].add("mismo teléfono");
    }
  }

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      if (!a.nombre || !b.nombre) continue;
      if (Math.min(a.nombre.length, b.nombre.length) < 3) continue;
      if (Math.abs(a.nombre.length - b.nombre.length) > 2) continue;
      if (distancia(a.nombre, b.nombre) <= 2) {
        motivos[a.idx].add(`similar a «${b.original}»`);
        motivos[b.idx].add(`similar a «${a.original}»`);
      }
    }
  }

  return rows.map((row, idx) => {
    const lista = [...motivos[idx]];
    return {
      ...row,
      posible_duplicado: lista.length ? `posible duplicado (${lista.join("; ")})` : null,
    };
  });
}

async function nombresPedidosSinCliente(env, deadline) {
  const rawSql = `SELECT DISTINCT btrim(p.nombre_cliente) AS nombre
FROM public.pedidos p
WHERE btrim(COALESCE(p.nombre_cliente, '')) <> ''
  AND NOT EXISTS (
    SELECT 1 FROM public.clientes c
    WHERE translate(lower(btrim(COALESCE(c.nombre, ''))), 'áéíóúüñ', 'aeiouun')
        = translate(lower(btrim(COALESCE(p.nombre_cliente, ''))), 'áéíóúüñ', 'aeiouun')
  )
ORDER BY 1`;
  try {
    const sql = validateSql(rawSql);
    const rows = await executeSql(env, sql, deadline);
    return rows.map((r) => r.nombre).filter(Boolean);
  } catch {
    return [];
  }
}

function mensajeBase(parsed, extra = {}) {
  return {
    tipo: parsed.accion,
    mensaje: parsed.mensaje || "",
    opciones: Array.isArray(parsed.opciones) ? parsed.opciones : [],
    avisos: Array.isArray(parsed.avisos) ? parsed.avisos : [],
    modulo: parsed.modulo || "inicio",
    ...extra,
  };
}

export async function answerQuestion(env, question, history, deadline, options = {}) {
  const limite = deadline || Date.now() + REQUEST_DEADLINE_MS;
  const ahora = new Date();
  const modulo = MODULOS_VALIDOS.has(options.modulo) ? options.modulo : "inicio";
  const inicio = Date.now();

  const vocab = await cargarVocabulario(env);
  const parsed = parsear(question, {
    ahora,
    vocab,
    modulo,
    contexto: options.contexto,
  });

  switch (parsed.accion) {
    case "consulta": {
      const filtros = parsed.filtros;
      const consulta = construirConsulta(filtros);
      const finalSql = validateSql(consulta.sql);
      const sqlInicio = Date.now();
      let rows = await executeSql(env, finalSql, limite, consulta.params);
      const sqlMs = Date.now() - sqlInicio;
      const avisos = [...(parsed.avisos || []), ...(consulta.avisos || [])];

      if (filtros.intencion === "clientes_listar") {
        rows = marcarDuplicados(rows);
      }

      if (filtros.intencion === "clientes_listar" || filtros.intencion === "clientes_buscar") {
        const sinCliente = await nombresPedidosSinCliente(env, limite);
        if (sinCliente.length) {
          const muestra = sinCliente.slice(0, 4).map((n) => `«${n}»`).join(", ");
          avisos.push(
            `Hay ${sinCliente.length} nombre(s) de pedidos que no están en clientes: ${muestra}${sinCliente.length > 4 ? "…" : ""}.`
          );
        }
      }

      if (filtros.cliente && rows.length) {
        const nombres = [...new Set(rows.map((r) => r.cliente).filter(Boolean))];
        if (nombres.length > 1) {
          avisos.push(`El nombre coincide con varios clientes: ${nombres.slice(0, 5).join(", ")}.`);
        }
      }
      if (filtros.intencion === "clientes_buscar" && rows.length === 0) {
        avisos.push(`No se encontraron pedidos para «${filtros.buscar || filtros.cliente || ""}».`);
      }
      if (filtros.cliente && rows.length === 0 && filtros.intencion !== "clientes_buscar") {
        avisos.push(`No se encontraron resultados para «${filtros.cliente}».`);
      }

      if (avisos.length > 8) avisos.length = 8;
      const columns = rows.length ? Object.keys(rows[0]) : [];
      console.log(JSON.stringify({
        event: "timing",
        tipo: "sql",
        sqlMs,
        parserMs: sqlInicio - inicio,
        totalMs: Date.now() - inicio,
        rowCount: rows.length,
        intencion: filtros.intencion,
      }));

      return {
        tipo: "sql",
        sql: finalSql,
        columns,
        rows,
        rowCount: rows.length,
        limit: MAX_ROWS,
        avisos,
        modulo: parsed.modulo,
        contexto: {
          modulo: parsed.modulo,
          filtros: JSON.parse(JSON.stringify(filtros)),
        },
      };
    }

    case "pendientes": {
      const items = await listarPendientes(env);
      const rows = items.map((r) => ({
        id: r.id,
        tipo: r.tipo,
        texto: r.texto,
        modulo: r.modulo,
        veces: r.veces,
        estado: r.estado,
      }));
      return {
        tipo: "sql",
        sql: null,
        columns: rows.length ? Object.keys(rows[0]) : [],
        rows,
        rowCount: rows.length,
        limit: MAX_ROWS,
        avisos: rows.length
          ? ["Pendientes guardados. Usa /aprender palabra tipo valor o /descartar id."]
          : ["No hay pendientes guardados."],
        modulo: parsed.modulo || "inicio",
        opciones: [],
      };
    }

    case "palabra": {
      const palabras = Array.isArray(parsed.palabras) && parsed.palabras.length
        ? parsed.palabras
        : [parsed.palabra];
      for (const palabra of palabras) {
        await registrarPendiente(env, {
          tipo: "palabra",
          texto: palabra,
          textoOriginal: question,
          modulo: parsed.modulo,
          contexto: question,
        });
      }
      return mensajeBase(parsed);
    }

    case "falta": {
      let avisos = Array.isArray(parsed.avisos) ? [...parsed.avisos] : [];
      if (parsed.guardarPendiente) {
        const texto = normalizar(question) || String(question || "").trim();
        const guardado = await registrarPendiente(env, {
          tipo: "consulta",
          texto,
          textoOriginal: question,
          modulo: parsed.modulo,
          contexto: options.contexto ? JSON.stringify(options.contexto).slice(0, 500) : null,
        });
        if (guardado.ok) {
          avisos = [...avisos, "Consulta guardada en /pendientes."];
        }
      }
      return mensajeBase(parsed, { avisos });
    }

    case "aprender": {
      const resultado = await guardarAprendizaje(env, parsed);
      if (resultado.ok) {
        return {
          tipo: "aprendizaje",
          mensaje: `Aprendí: «${parsed.palabra}» → ${parsed.tipo}: ${parsed.valor}.`,
          opciones: [
            { label: "Ver pendientes", enviar: "/pendientes", mostrar: "/pendientes" },
          ],
          avisos: [],
          modulo: parsed.modulo || "inicio",
        };
      }
      return {
        tipo: "aprendizaje",
        mensaje: "No se pudo guardar el aprendizaje en el vocabulario.",
        opciones: parsed.opciones || [],
        avisos: [],
        modulo: parsed.modulo || "inicio",
      };
    }

    case "ignorar": {
      if (parsed.palabra) {
        const pend = await obtenerPendientePalabra(env, parsed.palabra);
        if (pend) await marcarPendiente(env, pend.id, "descartada");
      }
      return {
        tipo: "aprendizaje",
        mensaje: parsed.palabra
          ? `Se ignoró «${parsed.palabra}»; ya no se preguntará.`
          : "Indica la palabra a ignorar: /ignorar palabra.",
        opciones: [
          { label: "Ver pendientes", enviar: "/pendientes", mostrar: "/pendientes" },
        ],
        avisos: [],
        modulo: parsed.modulo || "inicio",
      };
    }

    case "descartar": {
      const ok = Number.isInteger(parsed.id) && parsed.id > 0
        ? await marcarPendiente(env, parsed.id, "descartada")
        : { ok: false };
      return {
        tipo: "aprendizaje",
        mensaje: ok.ok
          ? `Pendiente #${parsed.id} descartado.`
          : "Indica un id válido: /descartar 12.",
        opciones: [
          { label: "Ver pendientes", enviar: "/pendientes", mostrar: "/pendientes" },
        ],
        avisos: [],
        modulo: parsed.modulo || "inicio",
      };
    }

    case "parcial":
    case "ayuda":
    case "home":
    case "aprender_tipo":
    case "aprender_valor":
    case "ayuda_aprender":
    default:
      return mensajeBase(parsed, {
        modulo: parsed.modulo || modulo,
      });
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const inicio = Date.now();

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin, env) });
    }

    if (!isAllowedOrigin(origin, env)) {
      return fail("ORIGIN", "Origen no permitido", 403, origin, env);
    }

    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return jsonResponse({ ok: true, service: "enigma-terminal" }, 200, origin, env);
    }

    if (request.method !== "POST") {
      return fail("METHOD", "Método no permitido", 405, origin, env);
    }

    if (url.pathname !== "/" && url.pathname !== "/ask") {
      return fail("NOT_FOUND", "Ruta no encontrada", 404, origin, env);
    }

    const token = bearerToken(request);
    if (!token) {
      return fail("AUTH", "Falta el token de Supabase", 401, origin, env);
    }

    const authInicio = Date.now();
    const auth = await verifySupabaseToken(token, env);
    const authMs = Date.now() - authInicio;
    if (!auth.ok) {
      return fail(auth.code, auth.message, auth.code === "CONFIG" ? 500 : 401, origin, env);
    }

    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) {
      return fail("BODY", "Cuerpo de la petición demasiado grande", 413, origin, env);
    }

    let body;
    try {
      body = JSON.parse(raw || "{}");
    } catch {
      return fail("BODY", "JSON inválido", 400, origin, env);
    }

    const question = typeof body.question === "string" ? body.question.trim() : "";
    if (!question) {
      return fail("QUESTION", "Falta la pregunta", 400, origin, env);
    }
    if (question.length > MAX_QUESTION_CHARS) {
      return fail("QUESTION", `La pregunta supera ${MAX_QUESTION_CHARS} caracteres`, 400, origin, env);
    }

    const opciones = {
      modulo: typeof body.module === "string" ? body.module : undefined,
      contexto: body.contexto && typeof body.contexto === "object" ? body.contexto : undefined,
    };

    try {
      const deadline = Date.now() + REQUEST_DEADLINE_MS;
      const result = await answerQuestion(env, question, [], deadline, opciones);
      console.log(JSON.stringify({
        event: "request",
        ok: true,
        authMs,
        totalMs: Date.now() - inicio,
      }));
      return jsonResponse(
        { ok: true, ...result, usuario: auth.user.email || null },
        200,
        origin,
        env
      );
    } catch (err) {
      const code = err instanceof ValidationError ? "SQL_INVALID" : (err.code || "INTERNAL");
      console.log(JSON.stringify({
        event: "request",
        ok: false,
        authMs,
        totalMs: Date.now() - inicio,
        code,
      }));
      if (err instanceof ValidationError) {
        return fail("SQL_INVALID", err.message, 422, origin, env);
      }
      const status = code === "CONFIG" ? 500 : (code === "TIMEOUT" ? 504 : 502);
      return fail(code, err.message || "Error interno", status, origin, env);
    }
  },
};
