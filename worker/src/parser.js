import {
  SINONIMOS,
  PALABRAS_PEDIDO,
} from "./catalogo.js";

// Palabras que no aportan filtros ni datos: solo gramática de la pregunta.
const STOPWORDS = new Set([
  "el", "la", "los", "las", "un", "una", "unos", "unas", "lo", "al",
  "a", "en", "con", "sin", "por", "para", "entre", "desde", "hasta",
  "hacia", "segun", "sobre", "tras", "y", "e", "o", "u", "que",
  "cual", "cuales",
  "me", "te", "se", "le", "les", "nos", "su", "sus", "mi", "mis", "tu", "tus",
  "he", "has", "ha", "hemos", "han", "habia", "hay",
  "tengo", "tiene", "tienen", "tenemos",
  "es", "son", "era", "eran", "fue", "fueron", "ser", "sido",
  "esta", "estan", "estoy", "estamos",
  "este", "estos", "estas", "ese", "esa", "esos", "esas",
  "actual", "mismo", "misma", "todos", "todas", "todo", "toda",
  "cantidad", "cantidades", "monto", "montos", "importe", "importes",
  "piezas", "unidades", "soles", "valor",
  "favor", "dime", "dame", "muestrame", "muestra", "mostrar",
  "lista", "listar", "listado", "quiero", "necesito", "saber",
  "ver", "consulta", "consultar",
]);

const FLAGS = {
  total: ["total", "totales"],
  quien: ["quien", "quienes"],
  cuanto: ["cuanto", "cuanta", "cuantos", "cuantas"],
};

const REGLA_POR_TOKEN = new Map();
for (const [token, valor] of Object.entries(SINONIMOS.metales)) {
  REGLA_POR_TOKEN.set(token, { kind: "metal", valor });
}
for (const [token, valor] of Object.entries(SINONIMOS.categorias)) {
  if (!token.includes(" ")) REGLA_POR_TOKEN.set(token, { kind: "categoria", valor });
}
for (const [token, valor] of Object.entries(SINONIMOS.meses)) {
  REGLA_POR_TOKEN.set(token, { kind: "mes", valor });
}
for (const [token, valor] of Object.entries(SINONIMOS.estados)) {
  REGLA_POR_TOKEN.set(token, { kind: "intent", valor });
}
for (const token of PALABRAS_PEDIDO) {
  REGLA_POR_TOKEN.set(token, { kind: "intent", valor: "pedido" });
}
for (const [valor, lista] of Object.entries(FLAGS)) {
  for (const token of lista) REGLA_POR_TOKEN.set(token, { kind: "flag", valor });
}

const FRASES = [];

function agregarFrase(texto, regla) {
  FRASES.push({ tokens: texto.split(" "), ...regla });
}

for (const [texto, valor] of Object.entries(SINONIMOS.categorias)) {
  if (texto.includes(" ")) agregarFrase(texto, { kind: "categoria", valor });
}

agregarFrase("por cobrar", { kind: "intent", valor: "saldo" });
agregarFrase("falta por cobrar", { kind: "intent", valor: "saldo" });
agregarFrase("falta cobrar", { kind: "intent", valor: "saldo" });
agregarFrase("pendiente de pago", { kind: "intent", valor: "saldo" });
agregarFrase("pendientes de pago", { kind: "intent", valor: "saldo" });
agregarFrase("por cliente", { kind: "flag", valor: "detalle" });
agregarFrase("por clientes", { kind: "flag", valor: "detalle" });

agregarFrase("del mes de", { kind: "relleno" });
agregarFrase("el mes de", { kind: "relleno" });
agregarFrase("del mes", { kind: "mes_actual" });
agregarFrase("este mes", { kind: "mes_actual" });
agregarFrase("mes actual", { kind: "mes_actual" });
agregarFrase("mes en curso", { kind: "mes_actual" });

agregarFrase("del cliente", { kind: "connector" });
agregarFrase("de la clienta", { kind: "connector" });
agregarFrase("de la cliente", { kind: "connector" });

FRASES.sort((a, b) => b.tokens.length - a.tokens.length);

const BOUNDARY_KINDS = new Set([
  "metal", "categoria", "mes", "anio", "intent", "mes_actual",
  "pendiente", "flag", "connector",
]);

const PATRONES_NO_SOPORTADOS = [
  /\bpor (mes|meses|dia|dias|semana|semanas|anio|anios|ano|anos|cliente|clientes|tipo|tipos|metal|metales|categoria|categorias|producto|productos|fecha|fechas|estado|estados|articulo|articulos)\b/,
  /\b(ranking|top|lider|promedio|mediana|maximo|maxima|minimo|minima|mayor|mayores|menor|menores|mejor|mejores|peor|peores)\b/,
  /\bmas (pedidos|vendidos|vendidas|caro|caros|barato|baratos|de)\b/,
  /\bmenos (pedidos|vendidos|vendidas|de)\b/,
  /\bque mas\b/,
  /\b(envio|envios)\b/,
  /\b(entregado|entregada|entregados|entregadas)\b/,
  /\b(anulado|anulada|anulados|anuladas|anulacion|anulaciones|devolucion|devoluciones|cancelado|cancelada|cancelados|canceladas)\b/,
  /\bigv\b/,
  /\b(desde|hasta|ultimo|ultima|ultimos|ultimas|reciente|recientes)\b/,
  /\b(hoy|ayer|manana|semana|semanas|pasado|pasada|pasados|pasadas)\b/,
  /\b(pago|pagos)\b/,
  /\b(descuento|descuentos)\b/,
  /\b(gastos?|ingresos?)\b/,
];

/**
 * Detecta filtros, agrupaciones o datos que la terminal todavía no soporta.
 * Evita que la IA de respaldo ignore esas palabras y devuelva un dato incorrecto.
 */
export function motivoFalta(texto) {
  const norm = normalizar(texto);
  if (!norm) return null;

  if (/\bpendientes?\b/.test(norm) && !/\bpendientes? de pago\b/.test(norm)) {
    return "[FALTA DATO]: ¿pendiente de pago o pendiente de entrega?";
  }

  for (const patron of PATRONES_NO_SOPORTADOS) {
    if (patron.test(norm)) {
      return "[FALTA DATO]: la pregunta pide un filtro, agrupación o dato que la terminal todavía no soporta.";
    }
  }
  return null;
}

export function normalizar(texto) {
  return String(texto == null ? "" : texto)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function fechaActualLima(ahora = new Date()) {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(ahora);
  const anio = Number((partes.find((p) => p.type === "year") || {}).value);
  const mes = Number((partes.find((p) => p.type === "month") || {}).value);
  const dia = Number((partes.find((p) => p.type === "day") || {}).value);
  return { anio, mes, dia };
}

function esRelleno(token) {
  return token === "de" || token === "del" || STOPWORDS.has(token);
}

function reducir(tokens) {
  const entradas = [];
  let i = 0;

  while (i < tokens.length) {
    let avanzado = false;

    for (const frase of FRASES) {
      const largo = frase.tokens.length;
      if (i + largo > tokens.length) continue;
      let coincide = true;
      for (let k = 0; k < largo; k++) {
        if (tokens[i + k] !== frase.tokens[k]) {
          coincide = false;
          break;
        }
      }
      if (!coincide) continue;

      entradas.push({
        kind: frase.kind,
        valor: frase.valor,
        raw: tokens.slice(i, i + largo),
      });
      i += largo;
      avanzado = true;
      break;
    }
    if (avanzado) continue;

    const token = tokens[i];
    const raw = [token];

    if (token === "de" || token === "del") {
      entradas.push({ kind: "de", raw });
    } else if (REGLA_POR_TOKEN.has(token)) {
      const regla = REGLA_POR_TOKEN.get(token);
      entradas.push({ ...regla, raw });
    } else if (/^(19|20)\d{2}$/.test(token)) {
      entradas.push({ kind: "anio", valor: Number(token), raw });
    } else if (token === "pendiente" || token === "pendientes") {
      entradas.push({ kind: "pendiente", raw });
    } else if (STOPWORDS.has(token)) {
      entradas.push({ kind: "stop", raw });
    } else {
      entradas.push({ kind: "unknown", raw });
    }

    i++;
  }

  return entradas;
}

function extraerCliente(entradas) {
  const inicioPedido = entradas.findIndex(
    (e) => e.kind === "intent" && e.valor === "pedido"
  );
  if (inicioPedido === -1) return { cliente: null, consumidos: new Set() };

  let conector = -1;
  for (let i = inicioPedido + 1; i < entradas.length; i++) {
    const e = entradas[i];
    if (e.kind === "connector" || e.kind === "de") {
      conector = i;
      break;
    }
    if (e.kind === "mes_actual" || e.kind === "flag") break;
  }
  if (conector === -1) return { cliente: null, consumidos: new Set() };

  const raw = [];
  const consumidos = new Set();
  for (let j = conector + 1; j < entradas.length; j++) {
    const e = entradas[j];
    if (BOUNDARY_KINDS.has(e.kind)) break;
    raw.push(...e.raw);
    consumidos.add(j);
  }

  while (raw.length && esRelleno(raw[0])) raw.shift();
  while (raw.length && esRelleno(raw[raw.length - 1])) raw.pop();

  if (!raw.length) return { cliente: null, consumidos };
  if (raw.some((t) => t === "y" || t === "o" || t === "e" || t === "u")) {
    return { cliente: null, consumidos, invalido: true };
  }

  const cliente = raw.join(" ");
  if (cliente.length > 80 || !/^[a-z0-9 ]+$/.test(cliente)) {
    return { cliente: null, consumidos, invalido: true };
  }
  return { cliente, consumidos };
}

function resolverFecha(mes, anio, mesActual, ahora) {
  const actual = fechaActualLima(ahora);
  let m = mes;
  let a = anio;

  if (mesActual && m == null) {
    m = actual.mes;
    if (a == null) a = actual.anio;
  } else if (m != null && a == null) {
    a = m <= actual.mes ? actual.anio : actual.anio - 1;
  }
  return { mes: m, anio: a };
}

function combinacionValida(intencion, filtros) {
  const tieneProducto = filtros.metales.length > 0 || filtros.categorias.length > 0;
  const tieneFecha = filtros.mes != null || filtros.anio != null;

  if (intencion === "vendidos") return !filtros.cliente;
  if (intencion === "saldos_pendientes" || intencion === "saldo_total") {
    return !filtros.cliente && !tieneProducto && !tieneFecha;
  }
  if (intencion === "pedidos_cliente") {
    return Boolean(filtros.cliente) && !tieneProducto;
  }
  if (intencion === "pedidos_mes") {
    return !filtros.cliente && !tieneProducto && tieneFecha;
  }
  return false;
}

function salida(intencion, metales, categorias, mes, anio, cliente) {
  return {
    intencion,
    metales: [...metales],
    categorias: [...categorias],
    mes: mes == null ? null : mes,
    anio: anio == null ? null : anio,
    cliente: cliente || null,
  };
}

function intentarSeguimiento(previo, nuevo, mesActual, ahora) {
  if (!previo || !previo.intencion) return null;

  const hayNuevo =
    nuevo.metales.size > 0 ||
    nuevo.categorias.size > 0 ||
    nuevo.mes != null ||
    nuevo.anio != null ||
    nuevo.cliente != null ||
    mesActual;
  if (!hayNuevo) return null;

  const metales = nuevo.metales.size ? nuevo.metales : new Set(previo.metales || []);
  const categorias = nuevo.categorias.size
    ? nuevo.categorias
    : new Set(previo.categorias || []);
  const cliente = nuevo.cliente != null ? nuevo.cliente : previo.cliente;

  const actual = fechaActualLima(ahora);
  let mes = previo.mes == null ? null : previo.mes;
  let anio = previo.anio == null ? null : previo.anio;

  if (nuevo.mes != null) {
    mes = nuevo.mes;
    anio = nuevo.anio != null
      ? nuevo.anio
      : (mes <= actual.mes ? actual.anio : actual.anio - 1);
  } else if (mesActual) {
    mes = actual.mes;
    anio = nuevo.anio != null ? nuevo.anio : actual.anio;
  } else if (nuevo.anio != null) {
    anio = nuevo.anio;
  }

  const filtros = salida(previo.intencion, metales, categorias, mes, anio, cliente);
  return combinacionValida(filtros.intencion, filtros) ? filtros : null;
}

const INTENCIONES_PERMITIDAS = new Set([
  "vendidos",
  "saldos_pendientes",
  "saldo_total",
  "pedidos_cliente",
  "pedidos_mes",
]);

function listaFiltros(valor, mapa) {
  if (valor == null) return [];
  const lista = typeof valor === "string" ? [valor] : valor;
  if (!Array.isArray(lista) || lista.length > 20) return null;
  const resultado = new Set();
  for (const item of lista) {
    if (typeof item !== "string") return null;
    const norm = normalizar(item);
    if (!norm || !mapa[norm]) return null;
    resultado.add(mapa[norm]);
  }
  return [...resultado];
}

function enteroOpcional(valor) {
  if (valor == null || valor === "") return null;
  if (typeof valor === "number") return Number.isInteger(valor) ? valor : NaN;
  if (typeof valor === "string" && /^\d+$/.test(valor.trim())) {
    return Number(valor.trim());
  }
  return NaN;
}

/**
 * Valida el JSON de filtros devuelto por la IA de respaldo.
 * Devuelve filtros listos para consultas.js, { falta: mensaje } o null.
 */
export function validarFiltrosIA(crudo, opciones = {}) {
  const ahora = opciones.ahora || new Date();
  if (!crudo || typeof crudo !== "object" || Array.isArray(crudo)) return null;

  const intencion = typeof crudo.intencion === "string"
    ? crudo.intencion.trim()
    : "";

  if (intencion === "falta") {
    const mensaje = typeof crudo.mensaje === "string" && crudo.mensaje.trim()
      ? crudo.mensaje.trim().slice(0, 300)
      : "[FALTA DATO]: la pregunta no se puede responder con los datos disponibles";
    return { falta: mensaje };
  }
  if (!INTENCIONES_PERMITIDAS.has(intencion)) return null;

  const metales = listaFiltros(crudo.metales, SINONIMOS.metales);
  if (metales === null) return null;
  const categorias = listaFiltros(crudo.categorias, SINONIMOS.categorias);
  if (categorias === null) return null;

  let mesCrudo = enteroOpcional(crudo.mes);
  if (Number.isNaN(mesCrudo)) {
    const porNombre = typeof crudo.mes === "string"
      ? SINONIMOS.meses[normalizar(crudo.mes)]
      : null;
    if (porNombre != null) mesCrudo = porNombre;
  }
  const anioCrudo = enteroOpcional(crudo.anio);
  if (Number.isNaN(mesCrudo) || Number.isNaN(anioCrudo)) return null;
  if (mesCrudo !== null && (mesCrudo < 1 || mesCrudo > 12)) return null;
  if (anioCrudo !== null && (anioCrudo < 1900 || anioCrudo > 2100)) return null;

  let cliente = null;
  if (crudo.cliente != null) {
    if (typeof crudo.cliente !== "string") return null;
    cliente = normalizar(crudo.cliente) || null;
    if (cliente && (cliente.length > 80 || !/^[a-z0-9 ]+$/.test(cliente))) return null;
  }

  let { mes, anio } = resolverFecha(mesCrudo, anioCrudo, false, ahora);
  if (intencion === "pedidos_mes" && mes == null && anio == null) {
    const actual = fechaActualLima(ahora);
    mes = actual.mes;
    anio = actual.anio;
  }

  const filtros = salida(intencion, metales, categorias, mes, anio, cliente);
  return combinacionValida(intencion, filtros) ? filtros : null;
}
export function parsearPregunta(texto, opciones = {}) {
  const ahora = opciones.ahora || new Date();
  const previo = opciones.previo || null;

  const norm = normalizar(texto);
  if (!norm) return null;

  const tokens = norm.split(" ").filter(Boolean);
  const entradas = reducir(tokens);

  const { cliente, consumidos, invalido } = extraerCliente(entradas);
  if (invalido) return null;

  const metales = new Set();
  const categorias = new Set();
  const meses = new Set();
  const anios = new Set();
  const grupos = new Set();
  const flags = new Set();
  let pendiente = false;
  let mesActual = false;

  for (let i = 0; i < entradas.length; i++) {
    if (consumidos.has(i)) continue;
    const e = entradas[i];

    switch (e.kind) {
      case "stop":
      case "de":
      case "relleno":
      case "connector":
        break;
      case "metal":
        metales.add(e.valor);
        break;
      case "categoria":
        categorias.add(e.valor);
        break;
      case "mes":
        meses.add(e.valor);
        break;
      case "anio":
        anios.add(e.valor);
        break;
      case "intent":
        grupos.add(e.valor);
        break;
      case "pendiente":
        pendiente = true;
        break;
      case "flag":
        flags.add(e.valor);
        break;
      case "mes_actual":
        mesActual = true;
        break;
      default:
        return null;
    }
  }

  if (meses.size > 1 || anios.size > 1 || grupos.size > 1) return null;
  if (pendiente && !grupos.has("saldo")) return null;

  if (grupos.size === 0) {
    return intentarSeguimiento(
      previo,
      { metales, categorias, mes: [...meses][0] ?? null, anio: [...anios][0] ?? null, cliente },
      mesActual,
      ahora
    );
  }

  const grupo = [...grupos][0];
  const mesBase = [...meses][0] ?? null;
  const anioBase = [...anios][0] ?? null;

  if (grupo === "vendido") {
    const { mes, anio } = resolverFecha(mesBase, anioBase, mesActual, ahora);
    const filtros = salida("vendidos", metales, categorias, mes, anio, cliente);
    return combinacionValida(filtros.intencion, filtros) ? filtros : null;
  }

  if (grupo === "saldo") {
    let intencion = "saldos_pendientes";
    if (!flags.has("quien") && !flags.has("detalle") &&
        (flags.has("total") || flags.has("cuanto"))) {
      intencion = "saldo_total";
    }
    const filtros = salida(intencion, metales, categorias, mesBase, anioBase, cliente);
    return combinacionValida(filtros.intencion, filtros) ? filtros : null;
  }

  if (grupo === "pedido") {
    if (cliente) {
      const { mes, anio } = resolverFecha(mesBase, anioBase, mesActual, ahora);
      const filtros = salida("pedidos_cliente", metales, categorias, mes, anio, cliente);
      return combinacionValida(filtros.intencion, filtros) ? filtros : null;
    }
    if (mesBase != null || anioBase != null || mesActual) {
      const { mes, anio } = resolverFecha(mesBase, anioBase, mesActual, ahora);
      const filtros = salida("pedidos_mes", metales, categorias, mes, anio, null);
      return combinacionValida(filtros.intencion, filtros) ? filtros : null;
    }
    return null;
  }

  return null;
}
