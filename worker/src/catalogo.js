// Catálogo base del motor de reglas y semilla para la tabla terminal_vocabulario.
// Todos los valores están normalizados: minúsculas, sin tildes y sin espacios dobles.

export const METALES = [
  { valor: "cobre", etiqueta: "cobre", sinonimos: ["cobre", "cobres", "cobrre"] },
  { valor: "alpaca", etiqueta: "alpaca", sinonimos: ["alpaca", "alpacas"] },
  { valor: "plata", etiqueta: "plata", sinonimos: ["plata", "platas"] },
  { valor: "bisuteria", etiqueta: "bisutería", sinonimos: ["bisuteria", "bisuterias"] },
];

export const CATEGORIAS = [
  { valor: "pulsera", etiqueta: "pulsera", sinonimos: ["pulsera", "pulseras", "pulceras"] },
  { valor: "collar", etiqueta: "collar", sinonimos: ["collar", "collares"] },
  { valor: "anillo", etiqueta: "anillo", sinonimos: ["anillo", "anillos"] },
  { valor: "tobillera", etiqueta: "tobillera", sinonimos: ["tobillera", "tobilleras"] },
  { valor: "arete", etiqueta: "arete", sinonimos: ["arete", "aretes"] },
  { valor: "tiara", etiqueta: "tiara", sinonimos: ["tiara", "tiaras"] },
  {
    valor: "espiral carpiano",
    etiqueta: "espiral carpiano",
    sinonimos: ["espiral carpiano", "espirales carpianos"],
  },
  { valor: "vincha", etiqueta: "vincha", sinonimos: ["vincha", "vinchas"] },
];

export const MESES = {
  enero: 1, ene: 1,
  febrero: 2, feb: 2,
  marzo: 3, mar: 3,
  abril: 4, abr: 4,
  mayo: 5, may: 5,
  junio: 6, jun: 6,
  julio: 7, jul: 7,
  agosto: 8, ago: 8,
  septiembre: 9, setiembre: 9, sept: 9, sep: 9, set: 9,
  octubre: 10, oct: 10,
  noviembre: 11, nov: 11,
  diciembre: 12, dic: 12, deciembre: 12,
};

export const NOMBRES_MES = [
  "", "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

export const VALORES = {
  categoria: CATEGORIAS.map((c) => ({ valor: c.valor, etiqueta: c.etiqueta })),
  metal: METALES.map((m) => ({ valor: m.valor, etiqueta: m.etiqueta })),
  mes: NOMBRES_MES.slice(1).map((n, i) => ({ valor: String(i + 1), etiqueta: n })),
  estado_pago: [
    { valor: "pagado", etiqueta: "pagado" },
    { valor: "pendiente_pago", etiqueta: "pendiente de pago" },
  ],
  estado_entrega: [
    { valor: "entregado", etiqueta: "entregado" },
    { valor: "pendiente_entrega", etiqueta: "pendiente de entrega" },
  ],
  medida: [
    { valor: "cantidad", etiqueta: "cantidad de pedidos" },
    { valor: "unidades", etiqueta: "unidades / piezas" },
    { valor: "monto", etiqueta: "monto cobrado" },
    { valor: "saldo", etiqueta: "saldo pendiente" },
  ],
};

export const ETIQUETA_VALOR = (tipo, valor) => {
  const lista = VALORES[tipo] || [];
  const item = lista.find((x) => x.valor === String(valor));
  if (item) return item.etiqueta;
  return String(valor || "");
};

// Vocabulario inicial que se carga en terminal_vocabulario.
export const VOCABULARIO_INICIAL = [
  ...CATEGORIAS.map((c) => ({
    palabra: c.valor,
    tipo: "categoria",
    valor: c.valor,
    sinonimos: c.sinonimos.filter((s) => s !== c.valor),
  })),
  ...METALES.map((m) => ({
    palabra: m.valor,
    tipo: "metal",
    valor: m.valor,
    sinonimos: m.sinonimos.filter((s) => s !== m.valor),
  })),
  { palabra: "enero", tipo: "mes", valor: "1", sinonimos: ["ene"] },
  { palabra: "febrero", tipo: "mes", valor: "2", sinonimos: ["feb"] },
  { palabra: "marzo", tipo: "mes", valor: "3", sinonimos: ["mar"] },
  { palabra: "abril", tipo: "mes", valor: "4", sinonimos: ["abr"] },
  { palabra: "mayo", tipo: "mes", valor: "5", sinonimos: ["may"] },
  { palabra: "junio", tipo: "mes", valor: "6", sinonimos: ["jun"] },
  { palabra: "julio", tipo: "mes", valor: "7", sinonimos: ["jul"] },
  { palabra: "agosto", tipo: "mes", valor: "8", sinonimos: ["ago"] },
  {
    palabra: "septiembre",
    tipo: "mes",
    valor: "9",
    sinonimos: ["setiembre", "sept", "sep", "set"],
  },
  { palabra: "octubre", tipo: "mes", valor: "10", sinonimos: ["oct"] },
  { palabra: "noviembre", tipo: "mes", valor: "11", sinonimos: ["nov"] },
  {
    palabra: "diciembre",
    tipo: "mes",
    valor: "12",
    sinonimos: ["dic", "deciembre"],
  },
  {
    palabra: "pagado",
    tipo: "estado_pago",
    valor: "pagado",
    sinonimos: [
      "pagada", "pagados", "pagadas",
      "cobrado", "cobrada", "cobrados", "cobradas",
      "ingresado", "ingresada", "ingresados", "ingresadas",
      "cerrado", "cerrada", "cerrados", "cerradas",
      "vendido", "vendida", "vendidos", "vendidas",
      "vendi", "vendio", "vendieron", "vender", "vende", "venden",
      "venta", "ventas", "concretado", "concretada",
      "concretados", "concretadas",
    ],
  },
  {
    palabra: "pendiente de pago",
    tipo: "estado_pago",
    valor: "pendiente_pago",
    sinonimos: ["pendientes de pago", "por pagar"],
  },
  {
    palabra: "entregado",
    tipo: "estado_entrega",
    valor: "entregado",
    sinonimos: ["entregada", "entregados", "entregadas"],
  },
  {
    palabra: "pendiente de entrega",
    tipo: "estado_entrega",
    valor: "pendiente_entrega",
    sinonimos: ["pendientes de entrega", "por entregar", "sin entregar"],
  },
  {
    palabra: "pendiente",
    tipo: "pendiente",
    valor: "pendiente",
    sinonimos: ["pendientes", "pendents", "pendente"],
  },
  {
    palabra: "monto",
    tipo: "medida",
    valor: "monto",
    sinonimos: [
      "montos", "importe", "importes", "ingreso", "ingresos",
      "recaudado", "facturado", "suma", "monto cobrado", "total cobrado",
    ],
  },
  {
    palabra: "saldo",
    tipo: "medida",
    valor: "saldo",
    sinonimos: [
      "saldos", "debe", "deben", "adeuda", "adeudan", "deuda", "deudas",
      "por cobrar", "falta cobrar", "falta por cobrar",
      "me deben", "me debe", "me restan", "me resta", "saldo pendiente",
    ],
  },
  {
    palabra: "cantidad",
    tipo: "medida",
    valor: "cantidad",
    sinonimos: ["cantidades"],
  },
  {
    palabra: "unidades",
    tipo: "medida",
    valor: "unidades",
    sinonimos: ["unidad", "piezas", "pieza"],
  },
  {
    palabra: "preparado",
    tipo: "preparado",
    valor: "preparado",
    sinonimos: ["preparada", "preparados", "preparadas", "prepare", "preparo"],
  },
  {
    palabra: "fabricado",
    tipo: "fabricado",
    valor: "fabricado",
    sinonimos: [
      "fabricada", "fabricados", "fabricadas",
      "producido", "producida", "producidos", "producidas",
      "terminado", "terminada", "terminados", "terminadas",
      "hecho", "hecha", "hechos", "hechas",
    ],
  },
];

// Compatibilidad con la estructura anterior de sinónimos simples.
export const SINONIMOS = {
  metales: Object.fromEntries(
    METALES.flatMap((m) => m.sinonimos.map((s) => [s, m.valor]))
  ),
  categorias: Object.fromEntries(
    CATEGORIAS.flatMap((c) => c.sinonimos.map((s) => [s, c.valor]))
  ),
  meses: { ...MESES },
};

export const PALABRAS_PEDIDO = ["pedido", "pedidos"];
