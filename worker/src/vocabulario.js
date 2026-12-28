import { neon } from "@neondatabase/serverless";
import {
  VOCABULARIO_INICIAL,
  VALORES,
  MESES,
  ETIQUETA_VALOR,
} from "./catalogo.js";
import { normalizar, variantesEspanol } from "./texto.js";

export const TIPOS_APRENDIBLES = [
  "categoria",
  "metal",
  "estado_pago",
  "estado_entrega",
  "medida",
  "mes",
  "pendiente",
  "preparado",
  "fabricado",
];

let cache = { key: null, at: 0, vocab: null };
const CACHE_MS = 15000;

export function invalidarCacheVocabulario() {
  cache = { key: null, at: 0, vocab: null };
}

function filasBase() {
  return VOCABULARIO_INICIAL.map((r) => ({
    palabra: r.palabra,
    tipo: r.tipo,
    valor: String(r.valor),
    sinonimos: Array.isArray(r.sinonimos) ? r.sinonimos : [],
    origen: "inicial",
  }));
}

export function construirVocabulario(filas) {
  const porPalabra = new Map();
  for (const row of filas) {
    const palabra = normalizar(row.palabra);
    if (!palabra) continue;
    porPalabra.set(palabra, {
      palabra,
      etiqueta: row.palabra,
      tipo: row.tipo,
      valor: String(row.valor),
      sinonimos: Array.isArray(row.sinonimos) ? row.sinonimos : [],
    });
  }

  const terminos = new Map();
  const candidatos = new Set();
  const agregar = (texto, info) => {
    const norm = normalizar(texto);
    if (!norm) return;
    if (!terminos.has(norm)) terminos.set(norm, info);
    if (!norm.includes(" ")) candidatos.add(norm);
  };

  for (const row of porPalabra.values()) {
    const info = { tipo: row.tipo, valor: row.valor, palabra: row.palabra };
    agregar(row.palabra, info);
    for (const sin of row.sinonimos) agregar(sin, info);
    for (const variante of variantesEspanol(row.palabra)) agregar(variante, info);
    for (const sin of row.sinonimos) {
      for (const variante of variantesEspanol(sin)) agregar(variante, info);
    }
  }

  const frases = [];
  for (const [termino, info] of terminos.entries()) {
    const tokens = termino.split(" ");
    if (tokens.length > 1) frases.push({ tokens, ...info });
  }
  frases.sort((a, b) => b.tokens.length - a.tokens.length);

  return { filas: [...porPalabra.values()], terminos, frases, candidatos };
}

function getSql(env) {
  const url = env && (env.VOCAB_DATABASE_URL || env.DATABASE_URL);
  if (!url) return null;
  return { url, sql: neon(url) };
}

export async function cargarVocabulario(env) {
  const url = (env && (env.VOCAB_DATABASE_URL || env.DATABASE_URL)) || "static";
  if (cache.vocab && cache.key === url && Date.now() - cache.at < CACHE_MS) {
    return cache.vocab;
  }

  const filas = filasBase();
  const conn = getSql(env);
  if (conn) {
    try {
      const rows = await conn.sql.query(
        `SELECT palabra, tipo, valor, sinonimos FROM public.terminal_vocabulario ORDER BY id`
      );
      const basePalabras = new Set(filas.map((r) => normalizar(r.palabra)));
      for (const row of rows || []) {
        const palabra = normalizar(row.palabra);
        if (!palabra) continue;
        const item = {
          palabra,
          etiqueta: row.palabra,
          tipo: row.tipo,
          valor: String(row.valor),
          sinonimos: Array.isArray(row.sinonimos) ? row.sinonimos : [],
          origen: "aprendida",
        };
        if (basePalabras.has(palabra)) {
          const idx = filas.findIndex((r) => normalizar(r.palabra) === palabra);
          if (idx >= 0) filas[idx] = item;
        } else {
          filas.push(item);
        }
      }
    } catch {
      // Sin tabla o sin permiso de lectura: se usa el catalogo base.
    }
  }

  const vocab = construirVocabulario(filas);
  cache = { key: url, at: Date.now(), vocab };
  return vocab;
}

export function opcionesTipo(tipo) {
  if (["pendiente", "preparado", "fabricado"].includes(tipo)) {
    return [{ valor: tipo, etiqueta: tipo }];
  }
  if (tipo === "mes") {
    return VALORES.mes.map((x) => ({ valor: x.valor, etiqueta: x.etiqueta }));
  }
  return (VALORES[tipo] || []).map((x) => ({ valor: String(x.valor), etiqueta: x.etiqueta }));
}

export function validarAprendizaje(tipo, valorCrudo) {
  if (!TIPOS_APRENDIBLES.includes(tipo)) return null;
  if (["pendiente", "preparado", "fabricado"].includes(tipo)) return tipo;

  const valorNorm = normalizar(valorCrudo);
  if (!valorNorm) return null;
  if (tipo === "mes") {
    if (/^\d{1,2}$/.test(valorNorm)) {
      const n = Number(valorNorm);
      return n >= 1 && n <= 12 ? String(n) : null;
    }
    if (MESES[valorNorm]) return String(MESES[valorNorm]);
    return null;
  }

  for (const op of opcionesTipo(tipo)) {
    if (normalizar(op.valor) === valorNorm || normalizar(op.etiqueta) === valorNorm) {
      return op.valor;
    }
  }
  const compacto = valorNorm.replace(/\s+/g, "_");
  for (const op of opcionesTipo(tipo)) {
    if (normalizar(op.valor) === compacto) return op.valor;
  }
  return null;
}

export function etiquetaAprendizaje(tipo, valor) {
  return ETIQUETA_VALOR(tipo, valor);
}

export async function registrarPendiente(env, datos) {
  const conn = getSql(env);
  if (!conn) return { ok: false };
  const tipo = datos.tipo === "consulta" ? "consulta" : "palabra";
  const texto = normalizar(datos.texto).slice(0, 300);
  if (!texto) return { ok: false };
  try {
    const rows = await conn.sql.query(
      `INSERT INTO public.terminal_pendientes
         (tipo, texto, texto_original, modulo, contexto, veces, estado, actualizado_en)
       VALUES ($1, $2, $3, $4, $5, 1, 'pendiente', now())
       ON CONFLICT (tipo, texto) DO UPDATE SET
         veces = public.terminal_pendientes.veces + 1,
         texto_original = COALESCE(EXCLUDED.texto_original, public.terminal_pendientes.texto_original),
         modulo = COALESCE(EXCLUDED.modulo, public.terminal_pendientes.modulo),
         contexto = COALESCE(EXCLUDED.contexto, public.terminal_pendientes.contexto),
         estado = 'pendiente',
         actualizado_en = now()
       RETURNING id, tipo, texto, veces`,
      [
        tipo,
        texto,
        String(datos.textoOriginal || datos.texto || "").slice(0, 500),
        datos.modulo || null,
        datos.contexto ? String(datos.contexto).slice(0, 500) : null,
      ]
    );
    return { ok: true, item: rows[0] };
  } catch (err) {
    console.log(JSON.stringify({ event: "vocabulario", op: "registrarPendiente", error: err.code || err.message }));
    return { ok: false };
  }
}

export async function listarPendientes(env) {
  const conn = getSql(env);
  if (!conn) return [];
  try {
    const rows = await conn.sql.query(
      `SELECT id, tipo, texto, texto_original, modulo, veces, estado
       FROM public.terminal_pendientes
       WHERE estado = 'pendiente'
       ORDER BY veces DESC, actualizado_en DESC
       LIMIT 50`
    );
    return rows || [];
  } catch (err) {
    console.log(JSON.stringify({ event: "vocabulario", op: "listarPendientes", error: err.code || err.message }));
    return [];
  }
}

export async function obtenerPendientePalabra(env, palabra) {
  const conn = getSql(env);
  if (!conn) return null;
  try {
    const rows = await conn.sql.query(
      `SELECT id, tipo, texto, texto_original, modulo, contexto, veces, estado
       FROM public.terminal_pendientes
       WHERE tipo = 'palabra' AND texto = $1
       LIMIT 1`,
      [normalizar(palabra)]
    );
    return rows[0] || null;
  } catch {
    return null;
  }
}

export async function guardarAprendizaje(env, { palabra, tipo, valor }) {
  const conn = getSql(env);
  if (!conn) return { ok: false, error: "Sin conexion de vocabulario" };
  const palabraNorm = normalizar(palabra);
  const valorNorm = validarAprendizaje(tipo, valor);
  if (!palabraNorm || !valorNorm) return { ok: false, error: "Datos de aprendizaje invalidos" };
  try {
    const rows = await conn.sql.query(
      `INSERT INTO public.terminal_vocabulario (palabra, tipo, valor, sinonimos, origen, actualizado_en)
       VALUES ($1, $2, $3, '{}', 'aprendida', now())
       ON CONFLICT (palabra) DO UPDATE SET
         tipo = EXCLUDED.tipo,
         valor = EXCLUDED.valor,
         origen = 'aprendida',
         actualizado_en = now()
       RETURNING palabra, tipo, valor, sinonimos`,
      [palabraNorm, tipo, valorNorm]
    );
    await conn.sql.query(
      `UPDATE public.terminal_pendientes
       SET estado = 'aprendida', actualizado_en = now()
       WHERE tipo = 'palabra' AND texto = $1`,
      [palabraNorm]
    );
    invalidarCacheVocabulario();
    return { ok: true, item: rows[0] };
  } catch (err) {
    console.log(JSON.stringify({ event: "vocabulario", op: "guardarAprendizaje", error: err.code || err.message }));
    return { ok: false, error: "No se pudo guardar el vocabulario" };
  }
}

export async function marcarPendiente(env, id, estado = "descartada") {
  const conn = getSql(env);
  if (!conn) return { ok: false };
  const idNum = Number(id);
  if (!Number.isInteger(idNum) || idNum <= 0) return { ok: false };
  const estadoFinal = estado === "revisada" ? "revisada" : "descartada";
  try {
    await conn.sql.query(
      `UPDATE public.terminal_pendientes
       SET estado = $2, actualizado_en = now()
       WHERE id = $1`,
      [idNum, estadoFinal]
    );
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
