import { neon } from "@neondatabase/serverless";
import { SCHEMA_PROMPT, promptFiltros } from "./prompt.js";
import { validateSql, ValidationError, MAX_ROWS } from "./validateSql.js";
import { parsearPregunta, validarFiltrosIA, fechaActualLima, motivoFalta } from "./parser.js";
import { construirConsulta } from "./consultas.js";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_MODEL = "nvidia/nemotron-3-ultra-550b-a55b:free";
const MAX_QUESTION_CHARS = 500;
const MAX_HISTORY_MESSAGES = 6;
const MAX_HISTORY_CHARS = 800;
const MAX_BODY_BYTES = 20000;
const AUTH_TIMEOUT_MS = 8000;
const MODEL_TIMEOUT_MS = 30000;
const SQL_TIMEOUT_MS = 10000;
const REQUEST_DEADLINE_MS = 45000;
const MIN_MODEL_MS = 5000;
const MIN_SQL_MS = 2000;
const MODEL_ATTEMPTS = 2;
const MODEL_RETRY_DELAY_MS = 1000;

const DEFAULT_ORIGINS = [
  "https://artesaniasenigma.com",
  "https://www.artesaniasenigma.com",
  "https://aldoartesanias.web.app",
  "https://aldoartesanias.firebaseapp.com",
];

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
  } catch (err) {
    return { ok: false, code: "AUTH", message: "No se pudo validar el token", detail: String(err) };
  } finally {
    clearTimeout(timer);
  }
}

function sanitizeHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .slice(-MAX_HISTORY_MESSAGES)
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_HISTORY_CHARS) }));
}

function extractJson(text) {
  let s = String(text == null ? "" : text).trim();
  s = s.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) {
    throw new Error("El modelo no devolvió JSON");
  }
  return JSON.parse(s.slice(start, end + 1));
}

function normalizeAvisos(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v) => typeof v === "string" && v.trim())
    .slice(0, 5)
    .map((v) => v.trim().slice(0, 200));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function modelList(env) {
  const raw = (env && env.MODEL) || DEFAULT_MODEL;
  const list = raw.split(",").map((s) => s.trim()).filter(Boolean);
  return list.length ? list : [DEFAULT_MODEL];
}

async function requestModel(env, model, messages, maxTokens, timeoutMs = MODEL_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(1000, timeoutMs));
  try {
    const res = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://artesaniasenigma.com",
        "X-Title": "Enigma Terminal",
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0,
        max_tokens: maxTokens,
        response_format: { type: "json_object" },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      const err = new Error(`OpenRouter ${res.status}: ${detail.slice(0, 300)}`);
      err.status = res.status;
      err.code = res.status === 429
        ? "RATE_LIMIT"
        : (res.status === 401 || res.status === 403 ? "MODEL_AUTH" : "MODEL");
      throw err;
    }

    const data = await res.json();
    const choice = (data && data.choices && data.choices[0]) || {};
    return {
      content: choice.message ? choice.message.content : "",
      finish: choice.finish_reason || "",
    };
  } finally {
    clearTimeout(timer);
  }
}

function isRetryable(err) {
  return Boolean(
    err && (err.retryable || err.status === 429 || err.status >= 500)
  );
}

async function callModel(env, question, history, deadline, systemPrompt = SCHEMA_PROMPT) {
  if (!env.OPENROUTER_API_KEY) {
    const err = new Error("Falta OPENROUTER_API_KEY");
    err.code = "CONFIG";
    throw err;
  }

  const limite = deadline || Date.now() + REQUEST_DEADLINE_MS;
  const messages = [
    { role: "system", content: systemPrompt },
    ...history,
    { role: "user", content: question },
  ];

  let lastError = null;

  for (const model of modelList(env)) {
    for (let attempt = 1; attempt <= MODEL_ATTEMPTS; attempt++) {
      const restante = limite - Date.now();
      if (restante < MIN_MODEL_MS + MIN_SQL_MS) {
        const err = new Error("La consulta tardó demasiado. Intenta de nuevo.");
        err.code = "TIMEOUT";
        throw err;
      }

      try {
        let result = await requestModel(
          env,
          model,
          messages,
          1500,
          Math.min(MODEL_TIMEOUT_MS, restante - MIN_SQL_MS)
        );

        if (result.finish === "length") {
          const restante2 = limite - Date.now();
          if (restante2 < MIN_MODEL_MS + MIN_SQL_MS) {
            const err = new Error("La consulta tardó demasiado. Intenta de nuevo.");
            err.code = "TIMEOUT";
            throw err;
          }
          result = await requestModel(
            env,
            model,
            messages,
            4000,
            Math.min(MODEL_TIMEOUT_MS, restante2 - MIN_SQL_MS)
          );
        }

        if (result.finish === "length") {
          const err = new Error("El modelo truncó la respuesta");
          err.code = "MODEL";
          throw err;
        }

        try {
          return { parsed: extractJson(result.content), model };
        } catch (parseErr) {
          parseErr.retryable = true;
          throw parseErr;
        }
      } catch (err) {
        lastError = err;

        // Un timeout del modelo no se reintenta: solo alargaría la espera.
        if (err && err.name === "AbortError") {
          const timeoutErr = new Error("La consulta tardó demasiado. Intenta de nuevo.");
          timeoutErr.code = "TIMEOUT";
          throw timeoutErr;
        }

        const restante3 = limite - Date.now();
        if (
          attempt < MODEL_ATTEMPTS &&
          isRetryable(err) &&
          restante3 > MIN_MODEL_MS + MIN_SQL_MS + MODEL_RETRY_DELAY_MS
        ) {
          await sleep(MODEL_RETRY_DELAY_MS);
          continue;
        }
        break;
      }
    }
  }

  throw lastError || new Error("Ningún modelo respondió");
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

function contextoPrevio(history, ahora) {
  let contexto = null;
  for (const mensaje of history || []) {
    if (!mensaje || mensaje.role !== "user" || typeof mensaje.content !== "string") continue;
    contexto = parsearPregunta(mensaje.content, { ahora, previo: contexto });
  }
  return contexto;
}

function fechaLimaTexto(ahora) {
  const { anio, mes, dia } = fechaActualLima(ahora);
  const mm = String(mes).padStart(2, "0");
  const dd = String(dia).padStart(2, "0");
  return `${anio}-${mm}-${dd}`;
}

async function ejecutarFiltros(env, filtros, model, limite, extra = {}) {
  const consulta = construirConsulta(filtros);
  const finalSql = validateSql(consulta.sql);
  const sqlInicio = Date.now();
  const rows = await executeSql(env, finalSql, limite, consulta.params);
  const sqlMs = Date.now() - sqlInicio;
  const columns = rows.length ? Object.keys(rows[0]) : [];
  const avisos = [...consulta.avisos];

  if (filtros.intencion === "pedidos_cliente" && rows.length) {
    const clientes = [...new Set(rows.map((r) => r.cliente).filter(Boolean))];
    if (clientes.length > 1) {
      avisos.push(`El nombre coincide con varios clientes: ${clientes.slice(0, 5).join(", ")}.`);
    }
  }
  if (avisos.length > 5) avisos.length = 5;

  const timing = {
    event: "timing",
    tipo: "sql",
    modelo: model,
    sqlMs,
    rowCount: rows.length,
  };
  if (extra.parserMs != null) timing.parserMs = extra.parserMs;
  if (extra.modeloMs != null) timing.modeloMs = extra.modeloMs;
  console.log(JSON.stringify(timing));

  return {
    tipo: "sql",
    sql: finalSql,
    columns,
    rows,
    rowCount: rows.length,
    limit: MAX_ROWS,
    avisos,
    modelo: model,
  };
}

export async function answerQuestion(env, question, history, deadline) {
  const limite = deadline || Date.now() + REQUEST_DEADLINE_MS;
  const ahora = new Date();
  const parserInicio = Date.now();
  const previo = contextoPrevio(history, ahora);
  const filtros = parsearPregunta(question, { ahora, previo });
  const parserMs = Date.now() - parserInicio;

  if (filtros) {
    return ejecutarFiltros(env, filtros, "local", limite, { parserMs });
  }

  const usarSqlIA = String(env.USAR_SQL_IA || "").trim().toLowerCase() === "true";

  if (!usarSqlIA) {
    const motivo = motivoFalta(question);
    if (motivo) {
      console.log(JSON.stringify({ event: "timing", tipo: "falta", modelo: "local", parserMs }));
      return { tipo: "falta", mensaje: motivo, avisos: [], modelo: "local" };
    }

    const modeloInicio = Date.now();
    const { parsed, model } = await callModel(
      env,
      question,
      history,
      limite,
      promptFiltros(fechaLimaTexto(ahora))
    );
    const modeloMs = Date.now() - modeloInicio;
    const filtrosIA = validarFiltrosIA(parsed, { ahora });

    if (!filtrosIA) {
      console.log(JSON.stringify({ event: "timing", tipo: "falta", modeloMs, model }));
      return {
        tipo: "falta",
        mensaje: "[FALTA DATO]: la pregunta no coincide con una consulta disponible. Reformula o sé más específico.",
        avisos: [],
        modelo: model,
      };
    }

    if (filtrosIA.falta) {
      console.log(JSON.stringify({ event: "timing", tipo: "falta", modeloMs, model }));
      return { tipo: "falta", mensaje: filtrosIA.falta, avisos: [], modelo: model };
    }

    return ejecutarFiltros(env, filtrosIA, model, limite, { modeloMs });
  }

  const modeloInicio = Date.now();
  const { parsed, model } = await callModel(env, question, history, limite);
  const modeloMs = Date.now() - modeloInicio;
  const avisos = normalizeAvisos(parsed && parsed.avisos);

  if (parsed && parsed.tipo === "falta") {
    console.log(JSON.stringify({ event: "timing", tipo: "falta", modeloMs, model }));
    const mensaje = typeof parsed.mensaje === "string" && parsed.mensaje.trim()
      ? parsed.mensaje.trim()
      : "[FALTA DATO]: la pregunta no se puede responder con los datos disponibles";
    return { tipo: "falta", mensaje, avisos, modelo: model };
  }

  if (!parsed || parsed.tipo !== "sql" || typeof parsed.sql !== "string") {
    const err = new Error("Respuesta del modelo sin SQL válido");
    err.code = "MODEL";
    throw err;
  }

  const finalSql = validateSql(parsed.sql);
  const sqlInicio = Date.now();
  const rows = await executeSql(env, finalSql, limite);
  const sqlMs = Date.now() - sqlInicio;
  const columns = rows.length ? Object.keys(rows[0]) : [];

  console.log(JSON.stringify({
    event: "timing",
    tipo: "sql",
    modeloMs,
    sqlMs,
    rowCount: rows.length,
    model,
  }));

  return {
    tipo: "sql",
    sql: finalSql,
    columns,
    rows,
    rowCount: rows.length,
    limit: MAX_ROWS,
    avisos,
    modelo: model,
  };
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

    const history = sanitizeHistory(body.history);

    try {
      const deadline = Date.now() + REQUEST_DEADLINE_MS;
      const result = await answerQuestion(env, question, history, deadline);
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
      const status = code === "CONFIG"
        ? 500
        : code === "TIMEOUT"
          ? 504
          : code === "RATE_LIMIT"
            ? 429
            : 502;
      return fail(code, err.message || "Error interno", status, origin, env);
    }
  },
};
