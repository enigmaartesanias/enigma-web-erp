import { METALES, CATEGORIAS, NOMBRES_MES } from "./catalogo.js";

const FECHA_OPERATIVA = `(CASE
  WHEN (p.fecha_pedido AT TIME ZONE 'UTC')::time = TIME '00:00:00'
    THEN (p.fecha_pedido AT TIME ZONE 'UTC')::date
  ELSE (p.fecha_pedido AT TIME ZONE 'America/Lima')::date
END)`;

const NOMBRE_CLIENTE_NORM = `translate(lower(btrim(p.nombre_cliente)), 'áéíóúüñ', 'aeiouun')`;
const NOMBRE_CLIENTE_NORM_2 = `translate(lower(btrim(p2.nombre_cliente)), 'áéíóúüñ', 'aeiouun')`;

function etiquetaMetal(valor) {
  const m = METALES.find((x) => x.valor === valor);
  return m ? m.etiqueta : valor;
}

function etiquetaCategoria(valor) {
  const c = CATEGORIAS.find((x) => x.valor === valor);
  return c ? c.etiqueta : valor;
}

function resumenFiltros(filtros) {
  const partes = [];
  for (const c of filtros.categorias || []) partes.push(etiquetaCategoria(c));
  for (const m of filtros.metales || []) partes.push(etiquetaMetal(m));
  if (filtros.mes != null) {
    if (filtros.anio != null) {
      partes.push(`${NOMBRES_MES[filtros.mes]} ${filtros.anio}`);
    } else {
      partes.push(NOMBRES_MES[filtros.mes]);
    }
  } else if (filtros.anio != null) {
    partes.push(String(filtros.anio));
  }
  if (filtros.cliente) partes.push(`cliente: ${filtros.cliente}`);
  return partes.length ? partes.join(" · ") : "sin filtros";
}

function rangoFechas(mes, anio) {
  if (mes == null && anio == null) return null;
  if (mes != null && anio != null) {
    const mm = String(mes).padStart(2, "0");
    const siguienteMes = mes === 12 ? 1 : mes + 1;
    const siguienteAnio = mes === 12 ? anio + 1 : anio;
    return {
      inicio: `${anio}-${mm}-01`,
      fin: `${siguienteAnio}-${String(siguienteMes).padStart(2, "0")}-01`,
    };
  }
  if (anio != null) {
    return { inicio: `${anio}-01-01`, fin: `${anio + 1}-01-01` };
  }
  return null;
}

function agregarFiltroFecha(where, params, filtros) {
  const rango = rangoFechas(filtros.mes, filtros.anio);
  if (!rango) return;
  params.push(rango.inicio);
  where.push(`${FECHA_OPERATIVA} >= $${params.length}::date`);
  params.push(rango.fin);
  where.push(`${FECHA_OPERATIVA} < $${params.length}::date`);
}

function agregarFiltroProducto(where, params, filtros) {
  if (filtros.metales && filtros.metales.length) {
    const marcas = filtros.metales.map((m) => {
      params.push(m);
      return `$${params.length}`;
    });
    where.push(`lower(btrim(d.metal)) IN (${marcas.join(", ")})`);
  }
  if (filtros.categorias && filtros.categorias.length) {
    const marcas = filtros.categorias.map((c) => {
      params.push(c);
      return `$${params.length}`;
    });
    where.push(`lower(btrim(d.tipo_producto)) IN (${marcas.join(", ")})`);
  }
}

function consultaVendidos(filtros) {
  const params = [];
  const where = ["p.cancelado = true"];
  agregarFiltroProducto(where, params, filtros);
  agregarFiltroFecha(where, params, filtros);

  const sql = `SELECT
  COALESCE(SUM(d.cantidad), 0)::int AS cantidad,
  COALESCE(SUM(d.cantidad * d.precio_unitario), 0)::numeric(12,2) AS monto
FROM public.detalles_pedido d
JOIN public.pedidos p ON p.id_pedido = d.id_pedido
WHERE ${where.join("\n  AND ")}`;

  const avisos = [
    resumenFiltros(filtros),
    "Solo pedidos vendidos (cancelado = true); se excluyen pedidos no vendidos.",
  ];
  if ((filtros.metales && filtros.metales.length) ||
      (filtros.categorias && filtros.categorias.length)) {
    avisos.push("Las líneas de detalle sin metal o tipo de producto no entran en el filtro.");
  }
  return { sql, params, avisos };
}

function consultaSaldoTotal(filtros) {
  const sql = `SELECT COALESCE(SUM(p.monto_saldo), 0)::numeric(12,2) AS por_cobrar
FROM public.pedidos p
WHERE COALESCE(p.monto_saldo, 0) > 0`;
  return {
    sql,
    params: [],
    avisos: [
      resumenFiltros(filtros),
      "Pedidos con saldo pendiente (monto_saldo > 0), estén o no marcados como vendidos.",
    ],
  };
}

function consultaSaldosPendientes(filtros) {
  const sql = `SELECT
  MIN(btrim(p.nombre_cliente)) AS cliente,
  COUNT(*)::int AS pedidos,
  SUM(p.monto_saldo)::numeric(12,2) AS saldo
FROM public.pedidos p
WHERE COALESCE(p.monto_saldo, 0) > 0
GROUP BY lower(btrim(p.nombre_cliente))
ORDER BY saldo DESC, cliente ASC`;
  return {
    sql,
    params: [],
    avisos: [
      resumenFiltros(filtros),
      "Pedidos con saldo pendiente (monto_saldo > 0), estén o no marcados como vendidos.",
    ],
  };
}

function columnasPedido() {
  return `SELECT
  p.id_pedido,
  to_char(${FECHA_OPERATIVA}, 'YYYY-MM-DD') AS fecha,
  btrim(p.nombre_cliente) AS cliente,
  p.precio_total::numeric(12,2) AS total,
  p.monto_a_cuenta::numeric(12,2) AS pagado,
  p.monto_saldo::numeric(12,2) AS saldo,
  p.cancelado AS vendido`;
}

function consultaPedidosCliente(filtros) {
  const params = [];
  const where = [];
  params.push(filtros.cliente);
  const marcaCliente = `$${params.length}`;
  where.push(`(
    ${NOMBRE_CLIENTE_NORM} = ${marcaCliente}
    OR (
      NOT EXISTS (
        SELECT 1 FROM public.pedidos p2
        WHERE ${NOMBRE_CLIENTE_NORM_2} = ${marcaCliente}
      )
      AND (
        ${NOMBRE_CLIENTE_NORM} LIKE ${marcaCliente} || '%'
        OR ${NOMBRE_CLIENTE_NORM} LIKE '% ' || ${marcaCliente} || '%'
      )
    )
  )`);
  agregarFiltroFecha(where, params, filtros);

  const sql = `${columnasPedido()}
FROM public.pedidos p
WHERE ${where.join("\n  AND ")}
ORDER BY p.fecha_pedido DESC, p.id_pedido DESC`;

  return {
    sql,
    params,
    avisos: [
      resumenFiltros(filtros),
      "Si el nombre coincide con varios clientes, se listan sus pedidos sin sumarlos.",
    ],
  };
}

function consultaPedidosMes(filtros) {
  const params = [];
  const where = [];
  agregarFiltroFecha(where, params, filtros);

  const sql = `${columnasPedido()}
FROM public.pedidos p
${where.length ? `WHERE ${where.join("\n  AND ")}` : ""}
ORDER BY p.fecha_pedido DESC, p.id_pedido DESC`;

  return {
    sql,
    params,
    avisos: [resumenFiltros(filtros)],
  };
}

export function construirConsulta(filtros) {
  switch (filtros.intencion) {
    case "vendidos":
      return consultaVendidos(filtros);
    case "saldo_total":
      return consultaSaldoTotal(filtros);
    case "saldos_pendientes":
      return consultaSaldosPendientes(filtros);
    case "pedidos_cliente":
      return consultaPedidosCliente(filtros);
    case "pedidos_mes":
      return consultaPedidosMes(filtros);
    default:
      throw new Error(`Intención desconocida: ${filtros.intencion}`);
  }
}
