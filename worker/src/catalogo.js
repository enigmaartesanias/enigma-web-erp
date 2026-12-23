// Valores reales de la base (normalizados: minúsculas y sin tildes).
// Metales y categorías provienen de public.detalles_pedido.

export const METALES = [
  { valor: "cobre", etiqueta: "cobre", sinonimos: ["cobre", "cobres"] },
  { valor: "alpaca", etiqueta: "alpaca", sinonimos: ["alpaca", "alpacas"] },
  { valor: "plata", etiqueta: "plata", sinonimos: ["plata", "platas"] },
  { valor: "bisuteria", etiqueta: "bisutería", sinonimos: ["bisuteria", "bisuterias"] },
];

export const CATEGORIAS = [
  { valor: "pulsera", etiqueta: "pulsera", sinonimos: ["pulsera", "pulseras"] },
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
  diciembre: 12, dic: 12,
};

export const NOMBRES_MES = [
  "", "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

// vendido/pagado/cerrado = pedidos.cancelado = true (regla de negocio).
// saldo/debe/deuda = pedidos.monto_saldo > 0.
export const ESTADOS = {
  vendido: [
    "vendido", "vendida", "vendidos", "vendidas",
    "vendi", "vendio", "vendieron", "vender", "vende", "venden",
    "venta", "ventas", "pagado", "pagada", "pagados", "pagadas",
    "cerrado", "cerrada", "cerrados", "cerradas",
    "concretado", "concretada", "concretados", "concretadas",
  ],
  saldo: [
    "saldo", "saldos", "debe", "deben", "adeuda", "adeudan",
    "deuda", "deudas", "cobrar", "cobro", "cobros",
  ],
};

export const PALABRAS_PEDIDO = ["pedido", "pedidos"];

function mapaSinonimos(entradas) {
  const mapa = {};
  for (const entrada of entradas) {
    for (const sinonimo of entrada.sinonimos) {
      mapa[sinonimo] = entrada.valor;
    }
  }
  return mapa;
}

export const SINONIMOS = {
  metales: mapaSinonimos(METALES),
  categorias: mapaSinonimos(CATEGORIAS),
  meses: { ...MESES },
  estados: {
    ...Object.fromEntries(ESTADOS.vendido.map((p) => [p, "vendido"])),
    ...Object.fromEntries(ESTADOS.saldo.map((p) => [p, "saldo"])),
  },
};
