import { NOMBRES_MES } from "./catalogo.js";
import { normalizar, tokenizar, leerSlash, corregirToken } from "./texto.js";
import { TIPOS_APRENDIBLES, opcionesTipo, validarAprendizaje } from "./vocabulario.js";

export function fechaActualLima(ahora = new Date()) {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(ahora);
  const get = (t) => Number((partes.find((p) => p.type === t) || {}).value);
  return { anio: get("year"), mes: get("month"), dia: get("day") };
}

const STOPWORDS = new Set([
  "el", "la", "los", "las", "un", "una", "unos", "unas", "lo", "al",
  "a", "en", "con", "sin", "por", "para", "entre", "desde", "hasta",
  "hacia", "segun", "sobre", "tras", "y", "e", "o", "u", "que",
  "cual", "cuales", "me", "te", "se", "le", "les", "nos", "su", "sus",
  "mi", "mis", "tu", "tus", "he", "has", "ha", "hemos", "han", "habia", "hay",
  "tengo", "tiene", "tienen", "tenemos", "es", "son", "era", "eran", "fue",
  "fueron", "ser", "sido", "esta", "estan", "estoy", "estamos", "este",
  "estos", "estas", "ese", "esa", "esos", "esas", "actual", "mismo",
  "misma", "todos", "todas", "todo", "toda", "favor", "dime", "dame",
  "muestrame", "muestra", "mostrar", "lista", "listar", "listado",
  "quiero", "necesito", "saber", "ver", "consulta", "consultar",
  "buscar", "busca", "solo", "soles", "numero", "nro", "producto",
  "productos", "articulo", "articulos", "dame", "ensename", "indicame",
  "tengo", "hay", "algun", "alguna", "algunos", "algunas",
  "mas", "menos", "muy", "tan", "tanto", "cada", "donde", "cuando",
  "como", "tambien", "tampoco", "aun", "ya", "solamente", "unicamente",
  "aproximadamente", "exacto", "exactamente", "general", "detalle",
  "detallado", "detallada", "respectivo", "respectiva", "correspondiente",
  "durante", "contra", "mediante", "realizado", "realizada", "realizados",
  "realizadas", "registrado", "registrada", "registrados", "registradas",
  "tienes", "tenemos", "tenia", "tenian", "haber", "hubo", "habia",
  "seria", "serian", "estar", "estaba", "estaban", "listado", "listados",
  "favor", "porfa", "porfavor",
]);

const FLAG_FIJAS = {
  "con saldo pendiente": ["flag", "con_saldo"],
  "con saldo": ["flag", "con_saldo"],
  "sin saldo": ["flag", "sin_saldo"],
  "por producto": ["flag", "agrupar_categoria"],
  "por productos": ["flag", "agrupar_categoria"],
  "por categoria": ["flag", "agrupar_categoria"],
  "por categorias": ["flag", "agrupar_categoria"],
  "por metal": ["flag", "agrupar_metal"],
  "por metales": ["flag", "agrupar_metal"],
  "por cliente": ["flag", "agrupar_cliente"],
  "por clientes": ["flag", "agrupar_cliente"],
  "por mes": ["flag", "agrupar_mes"],
  "por meses": ["flag", "agrupar_mes"],
  "por fabricar": ["flag", "por_fabricar"],
  "para fabricar": ["flag", "por_fabricar"],
  "falta fabricar": ["flag", "por_fabricar"],
  "faltan fabricar": ["flag", "por_fabricar"],
  "sin fabricar": ["flag", "por_fabricar"],
  "pendiente de fabricar": ["flag", "por_fabricar"],
  "pendientes de fabricar": ["flag", "por_fabricar"],
  "en proceso": ["flag", "en_proceso"],
  "en fabricacion": ["flag", "en_proceso"],
  "resumen del mes": ["resumen_mes", null],
  "resumen mensual": ["resumen_mes", null],
  "resumen de mes": ["resumen_mes", null],
  "del mes de": ["relleno", null],
  "el mes de": ["relleno", null],
  "del mes": ["mes_actual", null],
  "este mes": ["mes_actual", null],
  "mes actual": ["mes_actual", null],
  "mes en curso": ["mes_actual", null],
  "mes pasado": ["mes_pasado", null],
  "el mes pasado": ["mes_pasado", null],
  "esta semana": ["semana_actual", null],
  "semana actual": ["semana_actual", null],
  "semana pasada": ["semana_pasada", null],
  "la semana pasada": ["semana_pasada", null],
  "este ano": ["anio_actual", null],
  "ano actual": ["anio_actual", null],
  "ano pasado": ["anio_pasado", null],
  "el ano pasado": ["anio_pasado", null],
  "del cliente": ["de", null],
  "de la cliente": ["de", null],
  "de la clienta": ["de", null],
  "buscar cliente": ["relleno", null],
  "todos los clientes": ["relleno", null],
  "todas los clientes": ["relleno", null],
};

const FLAG_FIJAS_ORDENADAS = Object.entries(FLAG_FIJAS)
  .map(([txt, [kind, valor]]) => ({ tokens: txt.split(" "), kind, valor }))
  .sort((a, b) => b.tokens.length - a.tokens.length);

const MAPA_SINGLE = {
  pedido: ["pedido", null],
  pedidos: ["pedido", null],
  cliente: ["cliente_kw", null],
  clienta: ["cliente_kw", null],
  clientes: ["cliente_kw", null],
  clientas: ["cliente_kw", null],
  entrega: ["entrega_kw", null],
  entregas: ["entrega_kw", null],
  cuanto: ["flag", "cuanto_singular"],
  cuanta: ["flag", "cuanto_singular"],
  cuantos: ["flag", "cuanto_plural"],
  cuantas: ["flag", "cuanto_plural"],
  quien: ["flag", "quien"],
  quienes: ["flag", "quien"],
  ultimo: ["flag", "ultimo"],
  ultima: ["flag", "ultimo"],
  ultimos: ["flag", "ultimo"],
  ultimas: ["flag", "ultimo"],
  reciente: ["flag", "ultimo"],
  recientes: ["flag", "ultimo"],
  resumen: ["resumen_mes", null],
  hoy: ["hoy", null],
  ayer: ["ayer", null],
  total: ["flag", "total"],
  totales: ["flag", "total"],
};

function mapTermino(info) {
  const tipo = info.tipo;
  if (tipo === "categoria" || tipo === "metal" || tipo === "estado_pago" ||
      tipo === "estado_entrega" || tipo === "medida" || tipo === "preparado" ||
      tipo === "fabricado") {
    return { kind: tipo, valor: info.valor };
  }
  if (tipo === "mes") return { kind: "mes", valor: Number(info.valor) };
  if (tipo === "pendiente") return { kind: "pendiente", valor: "pendiente" };
  return null;
}

function emparejarTokens(tokens, vocab, corregir) {
  const entradas = [];
  let i = 0;
  while (i < tokens.length) {
    let matched = null;

    for (const frase of FLAG_FIJAS_ORDENADAS) {
      const largo = frase.tokens.length;
      if (i + largo > tokens.length) continue;
      let ok = true;
      for (let k = 0; k < largo; k++) {
        if (tokens[i + k] !== frase.tokens[k]) { ok = false; break; }
      }
      if (ok) { matched = { ...frase, raw: tokens.slice(i, i + largo) }; break; }
    }

    if (!matched) {
      for (const frase of vocab.frases) {
        const largo = frase.tokens.length;
        if (i + largo > tokens.length) continue;
        let ok = true;
        for (let k = 0; k < largo; k++) {
          if (tokens[i + k] !== frase.tokens[k]) { ok = false; break; }
        }
        if (ok) {
          const m = mapTermino(frase);
          if (m) { matched = { ...m, raw: tokens.slice(i, i + largo) }; break; }
        }
      }
    }

    if (matched) {
      entradas.push(matched);
      i += matched.raw.length;
      continue;
    }

    const token = tokens[i];
    const info = vocab.terminos.get(token);
    if (info) {
      const m = mapTermino(info);
      if (m) {
        entradas.push({ ...m, raw: [token] });
        i++;
        continue;
      }
    }

    if (MAPA_SINGLE[token]) {
      const [kind, valor] = MAPA_SINGLE[token];
      entradas.push({ kind, valor, raw: [token] });
      i++;
      continue;
    }

    if (token === "de" || token === "del") {
      entradas.push({ kind: "de", raw: [token] });
      i++;
      continue;
    }

    if (/^\d+$/.test(token)) {
      const n = Number(token);
      if (/^(19|20)\d{2}$/.test(token)) {
        entradas.push({ kind: "anio", valor: n, raw: [token] });
      } else {
        entradas.push({ kind: "numero", valor: n, raw: [token] });
      }
      i++;
      continue;
    }

    if (STOPWORDS.has(token)) {
      entradas.push({ kind: "stop", raw: [token] });
      i++;
      continue;
    }

    if (corregir && token.length >= 4) {
      const corr = corregirToken(token, vocab.candidatos);
      if (corr && vocab.terminos.has(corr)) {
        const m = mapTermino(vocab.terminos.get(corr));
        if (m) {
          entradas.push({ ...m, raw: [corr], original: token, corregido: true });
          i++;
          continue;
        }
      }
    }

    entradas.push({ kind: "unknown", raw: [token] });
    i++;
  }
  return entradas;
}

function esUnknown(e) {
  return e && e.kind === "unknown";
}

function extraerCliente(entradas, modulo) {
  const consumidos = new Set();
  const candidatos = [];

  const antesTiene = (idx, kinds) => {
    for (let i = 0; i < idx; i++) {
      if (consumidos.has(i)) continue;
      const e = entradas[i];
      if (kinds.includes(e.kind)) return true;
      if (e.kind === "flag" && kinds.includes(e.valor)) return true;
      if (e.kind === "medida" && e.valor === "saldo" && kinds.includes("saldo")) return true;
      if (e.kind === "estado_pago" && e.valor === "pendiente_pago" && kinds.includes("saldo")) return true;
    }
    return false;
  };

  const recolectar = (inicio, permitirConectorInterno) => {
    const idxs = [];
    const raw = [];
    for (let j = inicio; j < entradas.length; j++) {
      const e = entradas[j];
      if (e.kind === "unknown" || e.kind === "stop" || e.kind === "relleno") {
        idxs.push(j);
        raw.push(...e.raw);
        continue;
      }
      if (e.kind === "de" && permitirConectorInterno) {
        const next = entradas[j + 1];
        if (next && (next.kind === "unknown" || next.kind === "stop")) {
          idxs.push(j);
          raw.push(...e.raw);
          continue;
        }
      }
      break;
    }
    while (raw.length && ["de", "del"].includes(raw[0])) raw.shift();
    while (raw.length && ["de", "del"].includes(raw[raw.length - 1])) raw.pop();
    if (!idxs.some((i) => esUnknown(entradas[i]))) return null;
    const texto = raw.join(" ").trim();
    if (!texto || texto.length > 80 || !/^[a-z0-9 ]+$/.test(texto)) return null;
    return { idxs, texto };
  };

  for (let i = 0; i < entradas.length; i++) {
    const e = entradas[i];
    if (e.kind !== "de" && e.kind !== "cliente_kw") continue;
    const permite =
      e.kind === "cliente_kw" ||
      modulo === "clientes" ||
      antesTiene(i, ["pedido", "saldo", "ultimo", "entrega_kw"]) ||
      (modulo === "pedidos" && entradas.slice(0, i).every((x) =>
        ["stop", "relleno"].includes(x.kind)));
    if (!permite) continue;
    let inicio = i + 1;
    while (inicio < entradas.length && entradas[inicio].kind === "de") inicio++;
    const r = recolectar(inicio, true);
    if (r) candidatos.push({ ...r, conector: i });
  }

  if (modulo === "pedidos" && candidatos.length === 0) {
    const noStop = entradas.filter((e) => !["stop", "relleno"].includes(e.kind));
    if (noStop.length > 0 && noStop.every((e) => e.kind === "unknown")) {
      const idxs = entradas.map((_, i) => i);
      return { cliente: normalizar(entradas.map((e) => e.raw.join(" ")).join(" ")), idxs: new Set(idxs) };
    }
    const idxPrimerUnknown = entradas.findIndex((e) => e.kind === "unknown");
    if (idxPrimerUnknown > 0) {
      const cola = entradas.slice(idxPrimerUnknown);
      const colaValida = cola.every((e) => e.kind === "unknown" || e.kind === "stop" || e.kind === "relleno");
      const antes = entradas.slice(0, idxPrimerUnknown);
      const antesSaldo = antes.some((e) =>
        (e.kind === "medida" && e.valor === "saldo") ||
        (e.kind === "estado_pago" && e.valor === "pendiente_pago")
      );
      if (colaValida && antesSaldo) {
        const idxs = entradas
          .map((e, i) => (i >= idxPrimerUnknown && e.kind === "unknown" ? i : -1))
          .filter((i) => i >= 0);
        const texto = cola.filter((e) => e.kind === "unknown").map((e) => e.raw.join(" ")).join(" ");
        if (texto) return { cliente: normalizar(texto), idxs: new Set(idxs) };
      }
    }
    const idxPedido = entradas.findIndex((e) => e.kind === "pedido");
    if (idxPedido >= 0) {
      const r = recolectar(idxPedido + 1, false);
      if (r && entradas.slice(idxPedido + 1).every((e) =>
        ["unknown", "stop", "relleno", "de"].includes(e.kind))) {
        candidatos.push(r);
      }
    }
  }

  if (candidatos.length > 0) {
    const elegido = candidatos[0];
    const cliente = normalizar(elegido.texto);
    const idxs = new Set(consumidos);
    if (elegido.conector != null) idxs.add(elegido.conector);
    for (const i of elegido.idxs) idxs.add(i);
    return { cliente: cliente || null, idxs };
  }

  if (modulo === "clientes") {
    const idxs = [];
    const partes = [];
    for (let i = 0; i < entradas.length; i++) {
      if (esUnknown(entradas[i])) {
        idxs.push(i);
        partes.push(...entradas[i].raw);
      }
    }
    if (partes.length) return { cliente: normalizar(partes.join(" ")), idxs: new Set(idxs) };
  }

  return { cliente: null, idxs: new Set() };
}

function ymd(anio, mes, dia) {
  const mm = String(mes).padStart(2, "0");
  const dd = String(dia).padStart(2, "0");
  return `${anio}-${mm}-${dd}`;
}

function addDias(ymdStr, dias) {
  const [y, m, d] = ymdStr.split("-").map(Number);
  const t = Date.UTC(y, m - 1, d + dias);
  const dt = new Date(t);
  return ymd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

function inicioSemanaLima(actual) {
  const hoy = ymd(actual.anio, actual.mes, actual.dia);
  const [y, m, d] = hoy.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const diff = (dow + 6) % 7;
  return addDias(hoy, -diff);
}

function periodoDeMes(mes, anio, anioAsumido) {
  const mm = String(mes).padStart(2, "0");
  const sigMes = mes === 12 ? 1 : mes + 1;
  const sigAnio = mes === 12 ? anio + 1 : anio;
  return {
    inicio: `${anio}-${mm}-01`,
    fin: `${sigAnio}-${String(sigMes).padStart(2, "0")}-01`,
    etiqueta: `${NOMBRES_MES[mes]} ${anio}`,
    tipo: "mes",
    anioAsumido: Boolean(anioAsumido),
  };
}

function resolverPeriodo(s, actual, campo) {
  const avisos = [];
  if (s.flags.has("hoy")) {
    const hoy = ymd(actual.anio, actual.mes, actual.dia);
    return { periodo: { inicio: hoy, fin: addDias(hoy, 1), etiqueta: `hoy (${hoy})`, tipo: "dia", campo }, avisos };
  }
  if (s.flags.has("ayer")) {
    const ayer = addDias(ymd(actual.anio, actual.mes, actual.dia), -1);
    return { periodo: { inicio: ayer, fin: addDias(ayer, 1), etiqueta: `ayer (${ayer})`, tipo: "dia", campo }, avisos };
  }
  if (s.flags.has("semana_actual") || s.flags.has("semana_pasada")) {
    let inicio = inicioSemanaLima(actual);
    if (s.flags.has("semana_pasada")) inicio = addDias(inicio, -7);
    const fin = addDias(inicio, 7);
    return {
      periodo: {
        inicio, fin,
        etiqueta: `semana del ${inicio} al ${addDias(fin, -1)}`,
        tipo: "semana",
        campo,
      },
      avisos,
    };
  }
  if (s.flags.has("mes_actual") || s.flags.has("mes_pasado")) {
    let mes = actual.mes;
    let anio = actual.anio;
    if (s.flags.has("mes_pasado")) {
      mes -= 1;
      if (mes === 0) { mes = 12; anio -= 1; }
    }
    return { periodo: { ...periodoDeMes(mes, anio, false), campo }, avisos };
  }
  if (s.flags.has("anio_actual") || s.flags.has("anio_pasado")) {
    const anio = s.flags.has("anio_pasado") ? actual.anio - 1 : actual.anio;
    return {
      periodo: { inicio: `${anio}-01-01`, fin: `${anio + 1}-01-01`, etiqueta: `${anio}`, tipo: "anio", campo },
      avisos,
    };
  }
  if (s.meses.size > 0) {
    const mes = [...s.meses][0];
    const anio = s.anios.size ? [...s.anios][0] : actual.anio;
    const asumido = s.anios.size === 0;
    if (asumido) avisos.push(`Mes sin año: se asumió ${anio}.`);
    return { periodo: { ...periodoDeMes(mes, anio, asumido), campo }, avisos };
  }
  if (s.anios.size > 0) {
    const anio = [...s.anios][0];
    return {
      periodo: { inicio: `${anio}-01-01`, fin: `${anio + 1}-01-01`, etiqueta: `${anio}`, tipo: "anio", campo },
      avisos,
    };
  }
  return { periodo: null, avisos };
}

export function opcionesModulos() {
  return [
    { label: "Pedidos", enviar: "/pedidos", mostrar: "/pedidos" },
    { label: "Clientes", enviar: "/clientes", mostrar: "/clientes" },
    { label: "Producción", enviar: "/produccion", mostrar: "/produccion" },
    { label: "Pendientes", enviar: "/pendientes", mostrar: "/pendientes" },
  ];
}

export function ejemplosModulo(modulo) {
  if (modulo === "pedidos") {
    return [
      { label: "Pedidos pendientes", enviar: "/pedidos pendientes", mostrar: "/pedidos pendientes" },
      { label: "Pendientes de pago", enviar: "/pedidos pendientes de pago", mostrar: "/pedidos pendientes de pago" },
      { label: "Pendientes de entrega", enviar: "/pedidos pendientes de entrega", mostrar: "/pedidos pendientes de entrega" },
      { label: "Resumen del mes", enviar: "/pedidos resumen del mes", mostrar: "/pedidos resumen del mes" },
      { label: "Saldo del último pedido", enviar: "/pedidos saldo del último pedido", mostrar: "/pedidos saldo del último pedido" },
    ];
  }
  if (modulo === "clientes") {
    return [
      { label: "Lista de clientes", enviar: "/clientes lista de clientes", mostrar: "/clientes lista de clientes" },
      { label: "Clientes con saldo", enviar: "/clientes clientes con saldo", mostrar: "/clientes clientes con saldo" },
      { label: "Pendientes", enviar: "/pendientes", mostrar: "/pendientes" },
    ];
  }
  if (modulo === "produccion") {
    return [
      { label: "Por fabricar", enviar: "/produccion pendientes", mostrar: "/produccion pendientes" },
      { label: "En proceso", enviar: "/produccion en proceso", mostrar: "/produccion en proceso" },
      { label: "Terminados", enviar: "/produccion terminados", mostrar: "/produccion terminados" },
      { label: "Fabricados del mes", enviar: "/produccion cuántas piezas he fabricado este mes", mostrar: "/produccion cuántas piezas he fabricado este mes" },
    ];
  }
  return opcionesModulos();
}

const UNSUPPORTED_WORDS = new Set([
  "top", "ranking", "promedio", "mediana", "maximo", "maxima", "minimo",
  "minima", "mayor", "mayores", "menor", "menores", "mejor", "mejores",
  "peor", "peores", "ganancia", "ganancias", "costo", "costos", "igv",
  "envio", "envios", "anulado", "anulada", "anulados", "anuladas",
  "devolucion", "devoluciones", "descuento", "descuentos", "porcentaje",
  "porcentajes", "grafico", "graficos", "comparar", "comparacion",
  "proyeccion", "meta", "metas", "alerta", "alertas",
]);

const PREPARADO_TOKENS = new Set([
  "preparado", "preparada", "preparados", "preparadas", "prepare", "preparo",
]);

const SALUDOS = new Set([
  "hola", "buenos dias", "buenas tardes", "buenas noches", "ayuda",
  "inicio", "menu", "start", "help",
]);

function inferirModulo(norm, vocab) {
  const tokens = norm.split(" ").filter(Boolean);
  const set = new Set(tokens);
  const esProd = ["produccion", "taller", "fabricar", "fabricado", "fabricada",
    "fabricados", "fabricadas", "producir", "producido", "producida", "proceso"]
    .some((w) => set.has(w));
  if (esProd) return "produccion";
  if (set.has("pedido") || set.has("pedidos")) return "pedidos";
  if (["cliente", "clienta", "clientes", "clientas"].some((w) => set.has(w))) {
    return "clientes";
  }
  const clavesPedido = new Set([
    "metal", "categoria", "mes", "estado_pago", "estado_entrega", "medida",
    "preparado", "fabricado", "pendiente", "resumen_mes",
  ]);
  for (const tok of tokens) {
    const info = vocab.terminos.get(tok);
    if (info && clavesPedido.has(info.tipo)) return "pedidos";
  }
  const trigger = ["cuanto", "cuanta", "cuantos", "cuantas", "ultimo", "ultima",
    "vendi", "vender", "venta", "ventas", "resumen", "entrega", "entregas",
    "ingreso", "ingresos", "debo", "deben", "saldo", "saldos"]
    .some((w) => set.has(w));
  if (trigger) return "pedidos";
  for (const tok of tokens) {
    if (vocab.frases.some((f) => f.tokens.length > 1 && f.tokens[0] === tok)) {
      return "pedidos";
    }
  }
  return null;
}

function textoFiltros(s, cliente, periodo) {
  const partes = [];
  if (cliente) partes.push(`cliente: ${cliente}`);
  for (const c of s.categorias) partes.push(c);
  for (const m of s.metales) partes.push(m);
  for (const ep of s.estadosPago) {
    partes.push(ep === "pagado" ? "pagados" : "pendientes de pago");
  }
  for (const ee of s.estadosEntrega) {
    partes.push(ee === "entregado" ? "entregados" : "pendientes de entrega");
  }
  if (periodo) {
    partes.push(`${periodo.etiqueta}${periodo.anioAsumido ? " (año asumido)" : ""}`);
  }
  if (!partes.length && s.pendiente) partes.push("pendientes");
  return partes.join(", ");
}

function parsearAprender(resto, modulo) {
  const partes = normalizar(resto).split(" ").filter(Boolean);
  const palabra = partes[0];
  if (!palabra) {
    return {
      accion: "ayuda_aprender",
      modulo,
      mensaje: "Uso: /aprender palabra tipo valor. Ejemplo: /aprender chapa metal cobre",
      opciones: opcionesModulos(),
    };
  }
  const tipo = partes[1];
  if (!tipo) {
    const opciones = TIPOS_APRENDIBLES.map((t) => ({
      label: etiquetaTipo(t),
      enviar: `/aprender ${palabra} ${t}`,
      mostrar: etiquetaTipo(t),
    }));
    return {
      accion: "aprender_tipo",
      modulo,
      palabra,
      mensaje: `¿Qué significa «${palabra}»? Elige el tipo de palabra.`,
      opciones,
    };
  }
  if (!TIPOS_APRENDIBLES.includes(tipo)) {
    const opciones = TIPOS_APRENDIBLES.map((t) => ({
      label: etiquetaTipo(t),
      enviar: `/aprender ${palabra} ${t}`,
      mostrar: etiquetaTipo(t),
    }));
    return {
      accion: "aprender_tipo",
      modulo,
      palabra,
      mensaje: `El tipo «${tipo}» no es válido. ¿Qué significa «${palabra}»?`,
      opciones,
    };
  }
  const valor = partes.slice(2).join(" ");
  if (!valor) {
    const opciones = opcionesTipo(tipo).map((op) => ({
      label: op.etiqueta,
      enviar: `/aprender ${palabra} ${tipo} ${op.valor}`,
      mostrar: op.etiqueta,
    }));
    return {
      accion: "aprender_valor",
      modulo,
      palabra,
      tipo,
      mensaje: `¿Con qué valor de ${etiquetaTipo(tipo)} se relaciona «${palabra}»?`,
      opciones,
    };
  }
  const valido = validarAprendizaje(tipo, valor);
  if (!valido) {
    const opciones = opcionesTipo(tipo).map((op) => ({
      label: op.etiqueta,
      enviar: `/aprender ${palabra} ${tipo} ${op.valor}`,
      mostrar: op.etiqueta,
    }));
    return {
      accion: "aprender_valor",
      modulo,
      palabra,
      tipo,
      mensaje: `«${valor}» no es un valor válido para ${etiquetaTipo(tipo)}.`,
      opciones,
    };
  }
  return { accion: "aprender", modulo, palabra, tipo, valor: valido };
}

function etiquetaTipo(tipo) {
  const nombres = {
    categoria: "Producto / categoría",
    metal: "Metal",
    estado_pago: "Estado de pago",
    estado_entrega: "Estado de entrega",
    medida: "Medida",
    mes: "Mes",
    pendiente: "Palabra de pendiente",
    preparado: "Preparado",
    fabricado: "Fabricado",
  };
  return nombres[tipo] || tipo;
}

function opcionesPalabra(palabra) {
  const opciones = TIPOS_APRENDIBLES.slice(0, 6).map((t) => ({
    label: etiquetaTipo(t),
    enviar: `/aprender ${palabra} ${t}`,
    mostrar: etiquetaTipo(t),
  }));
  opciones.push({ label: "Ver pendientes", enviar: "/pendientes", mostrar: "/pendientes" });
  return opciones;
}

function mensajeAyuda(modulo) {
  if (modulo === "pedidos") return "Módulo pedidos. Escribe una consulta o toca un ejemplo.";
  if (modulo === "clientes") return "Módulo clientes. Escribe un nombre para buscar o toca un ejemplo.";
  if (modulo === "produccion") return "Módulo producción. Consulta lo que falta fabricar o lo que está en proceso.";
  return "Terminal Enigma. ¿Qué módulo quieres usar?";
}

function crearFiltrosPedido(intencion, extra) {
  return {
    intencion,
    categorias: [],
    metales: [],
    estados_pago: [],
    estados_entrega: [],
    periodo: null,
    cliente: null,
    id_pedido: null,
    pendiente_general: false,
    solo_con_saldo: false,
    con_saldo: false,
    agrupar: null,
    medida: null,
    ...extra,
  };
}

function limpiarFiltrosContexto(ctx) {
  if (!ctx || typeof ctx !== "object") return null;
  const f = ctx.filtros;
  if (!f || typeof f !== "object" || typeof f.intencion !== "string") return null;
  const permitidas = new Set([
    "listar_pedidos", "contar_pedidos", "monto_pedidos", "resumen_mes",
    "producto_metricas", "ultimo_pedido", "saldo_cliente", "saldos_por_cliente",
    "saldo_total", "clientes_listar", "clientes_buscar", "clientes_contar",
    "produccion_pendientes", "produccion_en_proceso", "produccion_metricas",
  ]);
  if (!permitidas.has(f.intencion)) return null;
  try {
    const copy = JSON.parse(JSON.stringify(f));
    copy.categorias = Array.isArray(copy.categorias) ? copy.categorias.slice(0, 20).map(String) : [];
    copy.metales = Array.isArray(copy.metales) ? copy.metales.slice(0, 20).map(String) : [];
    copy.estados_pago = Array.isArray(copy.estados_pago) ? copy.estados_pago.slice(0, 5).map(String) : [];
    copy.estados_entrega = Array.isArray(copy.estados_entrega) ? copy.estados_entrega.slice(0, 5).map(String) : [];
    if (copy.periodo && typeof copy.periodo === "object") {
      const p = copy.periodo;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(p.inicio || "") || !/^\d{4}-\d{2}-\d{2}$/.test(p.fin || "")) {
        copy.periodo = null;
      }
    } else {
      copy.periodo = null;
    }
    if (typeof copy.cliente !== "string") copy.cliente = null;
    if (copy.cliente) copy.cliente = normalizar(copy.cliente).slice(0, 80);
    return { modulo: ctx.modulo, filtros: copy };
  } catch {
    return null;
  }
}

export function parsear(textoCrudo, opciones = {}) {
  const ahora = opciones.ahora || new Date();
  const vocab = opciones.vocab;
  if (!vocab) throw new Error("parsear requiere vocabulario");
  const actual = fechaActualLima(ahora);
  let moduloActual = opciones.modulo || "inicio";
  let contexto = limpiarFiltrosContexto(opciones.contexto);
  if (contexto && contexto.modulo !== moduloActual) contexto = null;

  const respuestaHome = () => ({
    accion: "home",
    modulo: "inicio",
    mensaje: mensajeAyuda("inicio"),
    opciones: opcionesModulos(),
  });

  const raw = String(textoCrudo == null ? "" : textoCrudo).trim();
  if (!raw) return respuestaHome();

  const slash = leerSlash(raw);
  let trabajo = raw;
  let moduloInferido = false;

  if (slash) {
    const cmd = slash.comando;
    if (!cmd || cmd === "salir") return respuestaHome();
    if (cmd === "pendientes") return { accion: "pendientes", modulo: moduloActual };
    if (cmd === "aprender") return parsearAprender(slash.resto, moduloActual);
    if (cmd === "ignorar") {
      const palabra = normalizar(slash.resto).split(" ")[0];
      return { accion: "ignorar", modulo: moduloActual, palabra };
    }
    if (cmd === "descartar") {
      const id = Number(normalizar(slash.resto).split(" ")[0]);
      return { accion: "descartar", modulo: moduloActual, id };
    }
    if (["pedidos", "clientes", "produccion"].includes(cmd)) {
      moduloActual = cmd;
      trabajo = slash.resto || "";
      if (!trabajo) {
        return {
          accion: "ayuda",
          modulo: moduloActual,
          mensaje: mensajeAyuda(moduloActual),
          opciones: ejemplosModulo(moduloActual),
        };
      }
    } else {
      return {
        accion: "falta",
        modulo: moduloActual,
        mensaje: `Comando no reconocido: /${cmd}`,
        opciones: opcionesModulos(),
        guardarPendiente: false,
        razon: "no_entendida",
      };
    }
  }

  const norm = normalizar(trabajo);
  if (!norm) {
    return respuestaHome();
  }
  if (norm === "salir") return respuestaHome();
  if (!slash && SALUDOS.has(norm)) {
    return respuestaHome();
  }

  if (moduloActual === "inicio") {
    const inferido = inferirModulo(norm, vocab);
    if (inferido) {
      moduloActual = inferido;
      moduloInferido = true;
    } else {
      const toks = norm.split(" ");
      if (toks.some((t) => t === "pendiente" || t === "pendientes") && toks.length <= 6) {
        return {
          accion: "parcial",
          modulo: "inicio",
          mensaje: "¿Qué pendientes quieres ver?",
          opciones: [
            { label: "Pedidos pendientes", enviar: "/pedidos pendientes", mostrar: "Pedidos pendientes" },
            { label: "Pendientes de pago", enviar: "/pedidos pendientes de pago", mostrar: "Pendientes de pago" },
            { label: "Pendientes de entrega", enviar: "/pedidos pendientes de entrega", mostrar: "Pendientes de entrega" },
            { label: "Productos por fabricar", enviar: "/produccion pendientes", mostrar: "Productos por fabricar" },
          ],
        };
      }
      return {
        accion: "falta",
        modulo: "inicio",
        mensaje: "No entendí la consulta. Elige un módulo o escribe /pedidos, /clientes o /produccion.",
        opciones: opcionesModulos(),
        guardarPendiente: norm.length > 12,
        razon: "no_entendida",
      };
    }
  }

  const tokens = norm.split(" ");
  if (tokens.some((t) => UNSUPPORTED_WORDS.has(t))) {
    return {
      accion: "falta",
      modulo: moduloActual,
      mensaje: "Todavía no tengo implementada esa consulta. La guardé como pendiente.",
      opciones: ejemplosModulo(moduloActual),
      guardarPendiente: true,
      razon: "no_soportado",
    };
  }

  const entradas = emparejarTokens(tokens, vocab, moduloActual !== "clientes");
  const extrac = extraerCliente(entradas, moduloActual);
  const cliente = extrac.cliente;
  const clienteIdx = extrac.idxs;

  const s = {
    categorias: new Set(),
    metales: new Set(),
    meses: new Set(),
    anios: new Set(),
    medidas: new Set(),
    estadosPago: new Set(),
    estadosEntrega: new Set(),
    flags: new Set(),
    numeros: [],
    pendiente: false,
    preparado: false,
    fabricado: false,
    pedidoSeen: false,
    entregaSeen: false,
    clienteKwSeen: false,
    resumenMes: false,
    desconocidas: [],
    avisos: [],
    corregidos: [],
    originalNorm: norm,
    tokens,
  };

  for (let i = 0; i < entradas.length; i++) {
    if (clienteIdx.has(i)) continue;
    const e = entradas[i];
    if (e.corregido) s.corregidos.push({ original: e.original, termino: e.raw[0] });
    switch (e.kind) {
      case "categoria": s.categorias.add(e.valor); break;
      case "metal": s.metales.add(e.valor); break;
      case "mes": s.meses.add(Number(e.valor)); break;
      case "anio": s.anios.add(Number(e.valor)); break;
      case "medida": s.medidas.add(e.valor); break;
      case "estado_pago": s.estadosPago.add(e.valor); break;
      case "estado_entrega": s.estadosEntrega.add(e.valor); break;
      case "flag": s.flags.add(e.valor); break;
      case "pendiente": s.pendiente = true; break;
      case "preparado": s.preparado = true; break;
      case "fabricado": s.fabricado = true; break;
      case "pedido": s.pedidoSeen = true; break;
      case "cliente_kw": s.clienteKwSeen = true; break;
      case "entrega_kw": s.entregaSeen = true; break;
      case "resumen_mes": s.resumenMes = true; break;
      case "numero": s.numeros.push(e.valor); break;
      case "mes_actual": case "mes_pasado": case "semana_actual":
      case "semana_pasada": case "anio_actual": case "anio_pasado":
      case "hoy": case "ayer":
        s.flags.add(e.kind);
        break;
      case "unknown": s.desconocidas.push(e.raw[0]); break;
      default: break;
    }
  }

  for (const c of s.corregidos.slice(0, 3)) {
    s.avisos.push(`Se interpretó «${c.original}» como «${c.termino}».`);
  }

  if (s.entregaSeen && s.pendiente && s.estadosEntrega.size === 0) {
    s.estadosEntrega.add("pendiente_entrega");
  }
  if (s.pendiente && s.estadosEntrega.size === 0 && s.clienteKwSeen && s.pedidoSeen === false) {
    // "clientes pendientes" se trata como lista normal; no fuerza entrega.
  }

  if (s.flags.has("agrupar_mes")) {
    return {
      accion: "falta",
      modulo: moduloActual,
      mensaje: "Todavía no tengo implementada la agrupación por mes. La guardé como pendiente.",
      opciones: ejemplosModulo(moduloActual),
      guardarPendiente: true,
      razon: "no_soportado",
    };
  }

  if (s.desconocidas.length > 0 && moduloActual !== "clientes") {
    const palabra = s.desconocidas[0];
    const entendido = textoFiltros(s, cliente, null);
    const prefijo = entendido ? `Entendí ${entendido}, pero ` : "";
    return {
      accion: "palabra",
      modulo: moduloActual,
      palabra,
      palabras: [...new Set(s.desconocidas)],
      mensaje: `${prefijo}no conozco «${palabra}». ¿Qué significa en tus consultas?`,
      opciones: opcionesPalabra(palabra),
      avisos: s.avisos,
    };
  }

  const campoPeriodo = moduloActual === "pedidos" && s.entregaSeen ? "entrega" : "pedido";
  const resPeriodo = resolverPeriodo(s, actual, campoPeriodo);
  const periodo = resPeriodo.periodo;
  const avisosBase = [...s.avisos, ...resPeriodo.avisos];

  if (!s.medidas.size && s.flags.has("total") && s.categorias.size === 0 && s.metales.size === 0) {
    s.medidas.add("monto");
  }

  const esProducto = s.categorias.size > 0 || s.metales.size > 0;
  const cuanSing = s.flags.has("cuanto_singular");
  const cuanPlur = s.flags.has("cuanto_plural");
  const pendienteGeneral =
    s.pendiente && s.estadosPago.size === 0 && s.estadosEntrega.size === 0;

  const hayFiltroNuevo =
    esProducto || periodo || s.estadosPago.size > 0 || s.estadosEntrega.size > 0 || cliente;
  const hayAccion =
    s.pedidoSeen || s.medidas.size > 0 || s.resumenMes || s.preparado || s.fabricado ||
    s.pendiente || cuanSing || cuanPlur || s.flags.has("quien") ||
    s.flags.has("ultimo") || s.flags.has("por_fabricar") || s.flags.has("en_proceso") ||
    s.entregaSeen || s.numeros.length > 0;

  if (hayFiltroNuevo && !hayAccion && contexto && contexto.modulo === moduloActual) {
    const f = contexto.filtros;
    if (esProducto) {
      if (s.categorias.size) f.categorias = [...s.categorias];
      if (s.metales.size) f.metales = [...s.metales];
    }
    if (periodo) f.periodo = periodo;
    if (s.estadosPago.size) f.estados_pago = [...s.estadosPago];
    if (s.estadosEntrega.size) f.estados_entrega = [...s.estadosEntrega];
    if (cliente) {
      f.cliente = cliente;
      f.cliente_nombre = null;
    }
    return {
      accion: "consulta",
      modulo: moduloActual,
      filtros: { categorias: [], metales: [], ...f },
      avisos: [...avisosBase],
    };
  }

  const base = {
    categorias: [...s.categorias],
    metales: [...s.metales],
    estados_pago: [...s.estadosPago],
    estados_entrega: [...s.estadosEntrega],
    periodo,
    cliente,
    id_pedido: null,
    pendiente_general: pendienteGeneral,
    solo_con_saldo: false,
    con_saldo: false,
    sin_saldo: s.flags.has("sin_saldo"),
    agrupar: s.flags.has("agrupar_metal") ? "metal"
      : s.flags.has("agrupar_categoria") ? "categoria" : null,
    medida: null,
  };
  const avisos = [...avisosBase];
  const textoEntendido = textoFiltros(s, cliente, periodo);
  const sufijo = (msg) => (textoEntendido ? `${msg} Entendí ${textoEntendido}.` : msg);

  if (moduloActual === "clientes") {
    if (s.pedidoSeen) {
      const filtros = crearFiltrosPedido("listar_pedidos", {
        ...base,
        cliente: cliente || null,
      });
      return { accion: "consulta", modulo: "pedidos", filtros, avisos };
    }
    if (cuanSing || cuanPlur) {
      const filtros = {
        intencion: "clientes_contar",
        solo_con_saldo: s.flags.has("con_saldo") || s.medidas.has("saldo"),
        periodo, cliente: null,
      };
      return { accion: "consulta", modulo: moduloActual, filtros, avisos };
    }
    if (cliente) {
      const filtros = { intencion: "clientes_buscar", buscar: cliente, periodo: null, cliente: null };
      return { accion: "consulta", modulo: moduloActual, filtros, avisos };
    }
    const filtros = {
      intencion: "clientes_listar",
      solo_con_saldo: s.flags.has("con_saldo") || s.flags.has("sin_saldo") ||
        s.medidas.has("saldo"),
      periodo,
      cliente: null,
    };
    return { accion: "consulta", modulo: moduloActual, filtros, avisos };
  }

  if (moduloActual === "produccion") {
    if (s.pendiente || s.flags.has("por_fabricar") || (s.pedidoSeen && !s.fabricado)) {
      const filtros = {
        intencion: "produccion_pendientes",
        categorias: base.categorias,
        metales: base.metales,
        periodo,
        cliente: null,
      };
      return { accion: "consulta", modulo: moduloActual, filtros, avisos };
    }
    const soloEnProceso = s.flags.has("en_proceso") && !s.fabricado && !cuanPlur && !cuanSing && !s.medidas.has("unidades");
    if (soloEnProceso) {
      const filtros = {
        intencion: "produccion_en_proceso",
        categorias: base.categorias,
        metales: base.metales,
        periodo,
        cliente: null,
      };
      return { accion: "consulta", modulo: moduloActual, filtros, avisos };
    }
    const soloTerminados = s.fabricado && !cuanPlur && !cuanSing && !s.medidas.has("unidades") && !esProducto;
    if (soloTerminados) {
      const filtros = {
        intencion: "produccion_terminados",
        categorias: base.categorias,
        metales: base.metales,
        periodo,
        cliente: null,
      };
      return { accion: "consulta", modulo: moduloActual, filtros, avisos };
    }
    const quiereMetrica = s.fabricado || s.flags.has("en_proceso") || cuanPlur || cuanSing ||
      s.medidas.has("unidades") || (esProducto && periodo);
    if (quiereMetrica) {
      const filtros = {
        intencion: "produccion_metricas",
        categorias: base.categorias,
        metales: base.metales,
        periodo,
        cliente: null,
        estado_produccion: s.flags.has("en_proceso") ? "en_proceso" : "terminado",
        agrupar: base.agrupar,
      };
      return { accion: "consulta", modulo: moduloActual, filtros, avisos };
    }
    if (esProducto) {
      const residual = tokens.filter((t) => !STOPWORDS.has(t)).join(" ");
      return {
        accion: "parcial",
        modulo: moduloActual,
        mensaje: `Entendí ${textoEntendido}. ¿Quieres unidades fabricadas o lo que está en proceso?`,
        opciones: [
          { label: "Unidades fabricadas", enviar: `/produccion ${residual} fabricadas`, mostrar: "Unidades fabricadas" },
          { label: "En proceso", enviar: `/produccion ${residual} en proceso`, mostrar: "En proceso" },
        ],
      };
    }
    return {
      accion: "ayuda",
      modulo: moduloActual,
      mensaje: mensajeAyuda(moduloActual),
      opciones: ejemplosModulo(moduloActual),
    };
  }

  // ---------- Módulo pedidos ----------
  if (s.resumenMes) {
    let per = periodo;
    if (!per) {
      per = {
        ...periodoDeMes(actual.mes, actual.anio, false),
        campo: "pedido",
      };
    }
    const filtros = crearFiltrosPedido("resumen_mes", { ...base, periodo: per });
    return { accion: "consulta", modulo: moduloActual, filtros, avisos };
  }

  if (s.preparado && !s.fabricado && moduloActual !== "produccion") {
    const residual = tokens.filter((t) => !PREPARADO_TOKENS.has(t)).join(" ");
    return {
      accion: "parcial",
      modulo: moduloActual,
      mensaje: `${textoEntendido ? `Entendí ${textoEntendido}. ` : ""}¿Te refieres a pedidos vendidos o a productos fabricados en el taller?`,
      avisos,
      opciones: [
        { label: "Pedidos vendidos", enviar: `/pedidos ${residual} vendidos`, mostrar: "Pedidos vendidos" },
        { label: "Productos fabricados en taller", enviar: `/produccion ${residual} fabricados`, mostrar: "Productos fabricados en taller" },
      ],
    };
  }

  if (s.flags.has("por_fabricar") || s.flags.has("en_proceso")) {
    return {
      accion: "parcial",
      modulo: moduloActual,
      mensaje: "Eso corresponde al módulo producción.",
      opciones: [
        { label: "Ir a producción pendientes", enviar: "/produccion pendientes", mostrar: "Producción pendientes" },
        { label: "En proceso", enviar: "/produccion en proceso", mostrar: "En proceso" },
      ],
    };
  }

  if (s.flags.has("ultimo")) {
    const conSaldo = s.flags.has("con_saldo") ||
      (!s.flags.has("sin_saldo") &&
        (s.pendiente && s.estadosEntrega.size === 0 || s.estadosPago.has("pendiente_pago")));
    const filtros = crearFiltrosPedido("ultimo_pedido", {
      ...base,
      con_saldo: conSaldo,
      solo_con_saldo: conSaldo,
    });
    return { accion: "consulta", modulo: moduloActual, filtros, avisos };
  }

  if (s.numeros.length > 0 && (s.pedidoSeen || s.medidas.has("saldo") || (!esProducto && !periodo))) {
    const filtros = crearFiltrosPedido("listar_pedidos", {
      ...base,
      id_pedido: s.numeros[0],
    });
    return { accion: "consulta", modulo: moduloActual, filtros, avisos };
  }

  if (s.medidas.has("saldo") && !esProducto) {
    if (cliente) {
      const filtros = crearFiltrosPedido("saldo_cliente", { ...base });
      return { accion: "consulta", modulo: moduloActual, filtros, avisos };
    }
    if (s.flags.has("quien") || s.flags.has("agrupar_cliente")) {
      const filtros = crearFiltrosPedido("saldos_por_cliente", { ...base });
      return { accion: "consulta", modulo: moduloActual, filtros, avisos };
    }
    const filtros = crearFiltrosPedido("saldo_total", { ...base });
    return { accion: "consulta", modulo: moduloActual, filtros, avisos };
  }

  if (esProducto) {
    let medida = null;
    if (s.medidas.has("saldo")) medida = "saldo";
    else if (s.medidas.has("monto")) medida = "monto";
    else if (s.medidas.has("unidades")) medida = "unidades";
    else if (s.estadosPago.size > 0 || s.estadosEntrega.size > 0 || cuanPlur || cuanSing || s.medidas.has("cantidad")) {
      medida = "unidades";
    }
    if (medida) {
      const filtros = crearFiltrosPedido("producto_metricas", {
        ...base,
        medida,
        agrupar: base.agrupar,
      });
      return { accion: "consulta", modulo: moduloActual, filtros, avisos };
    }
    if (pendienteGeneral) {
      const filtros = crearFiltrosPedido("listar_pedidos", {
        ...base,
        pendiente_general: true,
      });
      return { accion: "consulta", modulo: moduloActual, filtros, avisos };
    }
    const residual = `/pedidos ${norm}`;
    const entendido = textoEntendido || "esos filtros";
    return {
      accion: "parcial",
      modulo: moduloActual,
      mensaje: `Entendí ${entendido}. ¿Quieres cantidad, monto cobrado o saldo pendiente?`,
      opciones: [
        { label: "Cantidad (unidades)", enviar: `${residual} unidades`, mostrar: "Cantidad (unidades)" },
        { label: "Monto cobrado", enviar: `${residual} monto cobrado`, mostrar: "Monto cobrado" },
        { label: "Saldo pendiente", enviar: `${residual} saldo pendiente`, mostrar: "Saldo pendiente" },
      ],
      avisos,
    };
  }

  if (s.medidas.has("monto")) {
    const filtros = crearFiltrosPedido("monto_pedidos", { ...base });
    return { accion: "consulta", modulo: moduloActual, filtros, avisos };
  }

  if (s.medidas.has("unidades")) {
    const filtros = crearFiltrosPedido("producto_metricas", {
      ...base,
      medida: "unidades",
    });
    return { accion: "consulta", modulo: moduloActual, filtros, avisos };
  }

  if (s.medidas.has("cantidad")) {
    if (s.pedidoSeen || s.estadosPago.size > 0 || s.estadosEntrega.size > 0 || pendienteGeneral || periodo) {
      const filtros = crearFiltrosPedido("contar_pedidos", { ...base });
      return { accion: "consulta", modulo: moduloActual, filtros, avisos };
    }
  }

  if (cuanSing) {
    if (s.pedidoSeen || s.estadosPago.size > 0 || s.estadosEntrega.size > 0 || periodo || cliente) {
      const filtros = crearFiltrosPedido("monto_pedidos", { ...base });
      return { accion: "consulta", modulo: moduloActual, filtros, avisos };
    }
  }

  if (cuanPlur) {
    if (s.pedidoSeen || s.estadosPago.size > 0 || s.estadosEntrega.size > 0 || pendienteGeneral || periodo || cliente) {
      const filtros = crearFiltrosPedido("contar_pedidos", { ...base });
      return { accion: "consulta", modulo: moduloActual, filtros, avisos };
    }
  }

  if (pendienteGeneral) {
    const filtros = crearFiltrosPedido("listar_pedidos", {
      ...base,
      pendiente_general: true,
    });
    return { accion: "consulta", modulo: moduloActual, filtros, avisos };
  }

  const tieneAccionListado = s.pedidoSeen || s.estadosPago.size > 0 ||
    s.estadosEntrega.size > 0 || cliente || periodo;
  if (tieneAccionListado) {
    if (periodo && !s.pedidoSeen && s.estadosPago.size === 0 && s.estadosEntrega.size === 0 && !cliente) {
      const baseOpt = `/pedidos ${norm}`;
      return {
        accion: "parcial",
        modulo: moduloActual,
        mensaje: `Entendí ${periodo.etiqueta}. ¿Qué quieres ver?`,
        opciones: [
          { label: "Listar pedidos", enviar: `${baseOpt} pedidos`, mostrar: "Listar pedidos" },
          { label: "Monto cobrado", enviar: `${baseOpt} monto cobrado`, mostrar: "Monto cobrado" },
          { label: "Resumen del mes", enviar: `/pedidos resumen del mes de ${periodo.etiqueta.replace(/ \d{4}$/, "")}`, mostrar: "Resumen del mes" },
        ],
        avisos,
      };
    }
    const filtros = crearFiltrosPedido("listar_pedidos", {
      ...base,
      con_saldo: s.flags.has("con_saldo"),
      solo_con_saldo: s.flags.has("con_saldo"),
    });
    if (pendienteGeneral || s.estadosEntrega.has("pendiente_entrega")) {
      filtros.orden = "prioridad";
    }
    return { accion: "consulta", modulo: moduloActual, filtros, avisos };
  }

  if (moduloInferido) {
    return {
      accion: "falta",
      modulo: moduloActual,
      mensaje: "No entendí la consulta. La guardé como pendiente.",
      opciones: ejemplosModulo(moduloActual),
      guardarPendiente: true,
      razon: "no_entendida",
    };
  }

  return {
    accion: "ayuda",
    modulo: moduloActual,
    mensaje: mensajeAyuda(moduloActual),
    opciones: ejemplosModulo(moduloActual),
  };
}

export function parsearPregunta(textoCrudo, opciones = {}) {
  const resultado = parsear(textoCrudo, {
    ...opciones,
    modulo: opciones.modulo || "inicio",
  });
  return resultado && resultado.accion === "consulta" ? resultado.filtros : null;
}

export function motivoFalta(textoCrudo) {
  const norm = normalizar(textoCrudo);
  if (!norm) return "Escribe una consulta o elige un módulo.";
  return "No entendí la consulta. Elige una opción o escribe /pedidos, /clientes o /produccion.";
}
