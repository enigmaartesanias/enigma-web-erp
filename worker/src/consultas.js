import { METALES, CATEGORIAS, ETIQUETA_VALOR } from "./catalogo.js";
import { normalizar } from "./texto.js";

const FECHA_OPERATIVA = `(CASE
  WHEN (p.fecha_pedido AT TIME ZONE 'UTC')::time = TIME '00:00:00'
    THEN (p.fecha_pedido AT TIME ZONE 'UTC')::date
  ELSE (p.fecha_pedido AT TIME ZONE 'America/Lima')::date
END)`;

const FECHA_PRODUCCION = `COALESCE(pt.fecha_produccion, pt.fecha_inicio_produccion, (pt.created_at AT TIME ZONE 'America/Lima')::date)`;

const NOMBRE_PEDIDO_NORM = (alias = "p") =>
  `translate(lower(btrim(COALESCE(${alias}.nombre_cliente, ''))), 'áéíóúüñ', 'aeiouun')`;

const NOMBRE_CLIENTE_NORM = (alias = "c") =>
  `translate(lower(btrim(COALESCE(${alias}.nombre, ''))), 'áéíóúüñ', 'aeiouun')`;

const SIN_ACENTOS = (expr) =>
  `translate(lower(COALESCE(${expr}, '')), 'áéíóúüñ', 'aeiouun')`;

function etiquetaMetal(valor) {
  const m = METALES.find((x) => x.valor === valor);
  return m ? m.etiqueta : valor;
}

function etiquetaCategoria(valor) {
  const c = CATEGORIAS.find((x) => x.valor === valor);
  return c ? c.etiqueta : valor;
}

function etiquetaEstadoPago(valor) {
  if (valor === "pagado") return "pagados";
  if (valor === "pendiente_pago") return "pendientes de pago";
  return valor;
}

function etiquetaEstadoEntrega(valor) {
  if (valor === "entregado") return "entregados";
  if (valor === "pendiente_entrega") return "pendientes de entrega";
  return valor;
}

function resumenFiltros(filtros) {
  const partes = [];
  if (filtros.id_pedido != null) partes.push(`pedido #${filtros.id_pedido}`);
  for (const c of filtros.categorias || []) partes.push(etiquetaCategoria(c));
  for (const m of filtros.metales || []) partes.push(etiquetaMetal(m));
  for (const ep of filtros.estados_pago || []) partes.push(etiquetaEstadoPago(ep));
  for (const ee of filtros.estados_entrega || []) partes.push(etiquetaEstadoEntrega(ee));
  if (filtros.pendiente_general) partes.push("pendientes (no entregados o con saldo)");
  if (filtros.con_saldo || filtros.solo_con_saldo) partes.push("con saldo pendiente");
  if (filtros.sin_saldo) partes.push("sin saldo pendiente");
  if (filtros.cliente) partes.push(`cliente: ${filtros.cliente}`);
  if (filtros.buscar) partes.push(`búsqueda: ${filtros.buscar}`);
  if (filtros.periodo) {
    const campo = filtros.periodo.campo === "entrega" ? "entrega: " : "";
    partes.push(`${campo}${filtros.periodo.etiqueta}`);
  }
  if (filtros.estado_produccion) partes.push(`producción: ${filtros.estado_produccion}`);
  if (filtros.medida) partes.push(`medida: ${ETIQUETA_VALOR("medida", filtros.medida)}`);
  return partes.length ? partes.join(" · ") : "sin filtros";
}

function avisoFiltros(filtros) {
  return `Filtros aplicados: ${resumenFiltros(filtros)}.`;
}

function aplicarPeriodo(where, params, filtros, expr) {
  const p = filtros.periodo;
  if (!p || !p.inicio || !p.fin) return;
  params.push(p.inicio);
  where.push(`${expr} >= $${params.length}::date`);
  params.push(p.fin);
  where.push(`${expr} < $${params.length}::date`);
}

function aplicarFiltrosProducto(where, params, filtros, alias) {
  if (filtros.metales && filtros.metales.length) {
    const marcas = filtros.metales.map((m) => {
      params.push(String(m).toLowerCase());
      return `$${params.length}`;
    });
    where.push(`lower(btrim(COALESCE(${alias}.metal, ''))) IN (${marcas.join(", ")})`);
  }
  if (filtros.categorias && filtros.categorias.length) {
    const marcas = filtros.categorias.map((c) => {
      params.push(String(c).toLowerCase());
      return `$${params.length}`;
    });
    where.push(`lower(btrim(COALESCE(${alias}.tipo_producto, ''))) IN (${marcas.join(", ")})`);
  }
}

function aplicarProductoExistente(where, params, filtros) {
  if (!(filtros.metales && filtros.metales.length) && !(filtros.categorias && filtros.categorias.length)) {
    return;
  }
  const sub = [];
  aplicarFiltrosProducto(sub, params, filtros, "dex");
  sub.push(`${SIN_ACENTOS("dex.tipo_producto")} NOT LIKE '%envio%'`);
  where.push(
    `EXISTS (SELECT 1 FROM public.detalles_pedido dex WHERE dex.id_pedido = p.id_pedido AND ${sub.join(" AND ")})`
  );
}

function aplicarFiltrosPedido(where, params, filtros, opciones = {}) {
  const conProducto = opciones.producto !== false;

  if (filtros.id_pedido != null) {
    const n = Number(filtros.id_pedido);
    if (Number.isInteger(n) && n > 0) {
      params.push(n);
      where.push(`p.id_pedido = $${params.length}`);
    }
  }

  for (const ep of filtros.estados_pago || []) {
    if (ep === "pagado") where.push("p.cancelado = true");
    if (ep === "pendiente_pago") where.push("COALESCE(p.monto_saldo, 0) > 0");
  }
  for (const ee of filtros.estados_entrega || []) {
    if (ee === "entregado") {
      where.push("lower(btrim(COALESCE(p.estado_pedido, ''))) = 'entregado'");
    }
    if (ee === "pendiente_entrega") {
      where.push("lower(btrim(COALESCE(p.estado_pedido, ''))) <> 'entregado'");
    }
  }
  if (filtros.pendiente_general) {
    where.push("(lower(btrim(COALESCE(p.estado_pedido, ''))) <> 'entregado' OR COALESCE(p.monto_saldo, 0) > 0)");
  }
  if (filtros.con_saldo || filtros.solo_con_saldo) {
    where.push("COALESCE(p.monto_saldo, 0) > 0");
  }
  if (filtros.sin_saldo) {
    where.push("COALESCE(p.monto_saldo, 0) <= 0");
  }

  if (filtros.cliente) {
    const cliente = normalizar(filtros.cliente);
    if (cliente) {
      params.push(cliente);
      const marca = `$${params.length}`;
      const norm = NOMBRE_PEDIDO_NORM("p");
      where.push(`(
        ${norm} = ${marca}
        OR (
          NOT EXISTS (
            SELECT 1 FROM public.pedidos p2 WHERE ${NOMBRE_PEDIDO_NORM("p2")} = ${marca}
          )
          AND (
            ${norm} LIKE ${marca} || '%'
            OR ${norm} LIKE '% ' || ${marca} || '%'
          )
        )
      )`);
    }
  }

  if (conProducto) aplicarProductoExistente(where, params, filtros);

  const exprPedido = FECHA_OPERATIVA;
  const exprEntrega = "p.fecha_entrega::date";
  const expr = filtros.periodo && filtros.periodo.campo === "entrega" ? exprEntrega : exprPedido;
  aplicarPeriodo(where, params, filtros, expr);
}

function columnasPedido() {
  return `SELECT
  p.id_pedido,
  to_char(${FECHA_OPERATIVA}, 'YYYY-MM-DD') AS fecha,
  to_char(p.fecha_entrega, 'YYYY-MM-DD') AS entrega,
  btrim(p.nombre_cliente) AS cliente,
  COALESCE(p.estado_pedido, '') AS estado,
  p.precio_total::numeric(12,2) AS total,
  p.monto_a_cuenta::numeric(12,2) AS pagado,
  p.monto_saldo::numeric(12,2) AS saldo,
  p.cancelado AS cancelado`;
}

function consultaSaldoCliente(filtros) {
  const params = [];
  const where = [];
  aplicarFiltrosPedido(where, params, filtros, { producto: true });

  const sql = `SELECT
  MIN(btrim(p.nombre_cliente)) AS cliente,
  COUNT(*) FILTER (WHERE COALESCE(p.monto_saldo, 0) > 0)::int AS pedidos,
  COALESCE(SUM(CASE WHEN COALESCE(p.monto_saldo, 0) > 0 THEN p.monto_saldo ELSE 0 END), 0)::numeric(12,2) AS saldo_pendiente
FROM public.pedidos p
${where.length ? `WHERE ${where.join("\n  AND ")}` : ""}
GROUP BY lower(btrim(COALESCE(p.nombre_cliente, '')))
ORDER BY saldo_pendiente DESC, cliente ASC`;

  return {
    sql,
    params,
    avisos: [
      avisoFiltros(filtros),
      "Saldo por cobrar de los pedidos del cliente (monto_saldo > 0).",
    ],
  };
}

function consultaSaldosPorCliente(filtros) {
  const params = [];
  const where = ["COALESCE(p.monto_saldo, 0) > 0"];
  aplicarFiltrosPedido(where, params, filtros, { producto: true });

  const sql = `SELECT
  MIN(btrim(p.nombre_cliente)) AS cliente,
  COUNT(*)::int AS pedidos,
  SUM(p.monto_saldo)::numeric(12,2) AS saldo_pendiente
FROM public.pedidos p
WHERE ${where.join("\n  AND ")}
GROUP BY lower(btrim(p.nombre_cliente))
ORDER BY saldo_pendiente DESC, cliente ASC`;

  return {
    sql,
    params,
    avisos: [
      avisoFiltros(filtros),
      "Pedidos con saldo pendiente (monto_saldo > 0), estén o no marcados como pagados.",
    ],
  };
}

function consultaSaldoTotal(filtros) {
  const params = [];
  const where = ["COALESCE(p.monto_saldo, 0) > 0"];
  aplicarFiltrosPedido(where, params, filtros, { producto: true });

  const sql = `SELECT
  COALESCE(SUM(p.monto_saldo), 0)::numeric(12,2) AS saldo_pendiente,
  COUNT(*)::int AS pedidos
FROM public.pedidos p
WHERE ${where.join("\n  AND ")}`;

  return {
    sql,
    params,
    avisos: [
      avisoFiltros(filtros),
      "Suma de monto_saldo de los pedidos con saldo pendiente (monto_saldo > 0).",
    ],
  };
}

function consultaListarPedidos(filtros) {
  const params = [];
  const where = [];
  aplicarFiltrosPedido(where, params, filtros, { producto: true });

  let orden = "p.fecha_pedido DESC, p.id_pedido DESC";
  if (
    filtros.orden === "prioridad" ||
    filtros.pendiente_general ||
    (filtros.estados_entrega || []).includes("pendiente_entrega")
  ) {
    orden = "p.fecha_entrega ASC NULLS LAST, p.fecha_pedido ASC, p.id_pedido ASC";
  } else if (filtros.periodo && filtros.periodo.campo === "entrega") {
    orden = "p.fecha_entrega DESC NULLS LAST, p.fecha_pedido DESC, p.id_pedido DESC";
  }

  const sql = `${columnasPedido()}
FROM public.pedidos p
${where.length ? `WHERE ${where.join("\n  AND ")}` : ""}
ORDER BY ${orden}`;

  const avisos = [avisoFiltros(filtros)];
  if (filtros.pendiente_general) {
    avisos.push("Pedidos pendientes = no entregados o con saldo pendiente.");
  }
  if ((filtros.categorias && filtros.categorias.length) || (filtros.metales && filtros.metales.length)) {
    avisos.push("Se listan pedidos que contienen al menos una línea con ese producto o metal.");
  }
  return { sql, params, avisos };
}

function consultaContarPedidos(filtros) {
  const params = [];
  const where = [];
  aplicarFiltrosPedido(where, params, filtros, { producto: true });

  const sql = `SELECT COUNT(*)::int AS pedidos
FROM public.pedidos p
${where.length ? `WHERE ${where.join("\n  AND ")}` : ""}`;

  const avisos = [avisoFiltros(filtros)];
  if (filtros.pendiente_general) {
    avisos.push("Pedidos pendientes = no entregados o con saldo pendiente.");
  }
  return { sql, params, avisos };
}

function consultaMontoPedidos(filtros) {
  const params = [];
  const where = [];
  aplicarFiltrosPedido(where, params, filtros, { producto: true });

  const sql = `SELECT
  COUNT(*)::int AS pedidos,
  COALESCE(SUM(p.monto_a_cuenta), 0)::numeric(12,2) AS monto_cobrado,
  COALESCE(SUM(CASE WHEN COALESCE(p.monto_saldo, 0) > 0 THEN p.monto_saldo ELSE 0 END), 0)::numeric(12,2) AS saldo_pendiente
FROM public.pedidos p
${where.length ? `WHERE ${where.join("\n  AND ")}` : ""}`;

  return {
    sql,
    params,
    avisos: [
      avisoFiltros(filtros),
      "Monto cobrado = suma de pedidos.monto_a_cuenta; el saldo pendiente suma monto_saldo > 0.",
    ],
  };
}

function consultaResumenMes(filtros) {
  const params = [];
  const where = [];
  aplicarPeriodo(where, params, filtros, FECHA_OPERATIVA);

  const sql = `SELECT
  COALESCE(SUM(p.monto_a_cuenta), 0)::numeric(12,2) AS ingresos_cobrados,
  COUNT(*) FILTER (WHERE p.cancelado = true)::int AS pedidos_pagados,
  COUNT(*) FILTER (WHERE COALESCE(p.monto_saldo, 0) > 0)::int AS pendientes_pago,
  COUNT(*) FILTER (WHERE lower(btrim(COALESCE(p.estado_pedido, ''))) <> 'entregado')::int AS pendientes_entrega,
  COALESCE(SUM(CASE WHEN COALESCE(p.monto_saldo, 0) > 0 THEN p.monto_saldo ELSE 0 END), 0)::numeric(12,2) AS saldo_pendiente
FROM public.pedidos p
${where.length ? `WHERE ${where.join("\n  AND ")}` : ""}`;

  return {
    sql,
    params,
    avisos: [
      avisoFiltros(filtros),
      "Resumen del periodo: ingresos cobrados = suma de monto_a_cuenta; pagados = cancelado true; pendientes de entrega = estado_pedido distinto de entregado.",
    ],
  };
}

function consultaUltimoPedido(filtros) {
  const params = [];
  const where = [];
  aplicarFiltrosPedido(where, params, filtros, { producto: true });

  const sql = `${columnasPedido()}
FROM public.pedidos p
${where.length ? `WHERE ${where.join("\n  AND ")}` : ""}
ORDER BY p.fecha_pedido DESC, p.id_pedido DESC
LIMIT 1`;

  return {
    sql,
    params,
    avisos: [
      avisoFiltros(filtros),
      "Último pedido por fecha_pedido (y luego por id_pedido).",
    ],
  };
}

function grupoProducto(filtros) {
  if (filtros.agrupar === "metal") return "metal";
  if (filtros.agrupar === "categoria") return "categoria";
  if ((filtros.categorias || []).length > 1) return "categoria";
  if ((filtros.metales || []).length > 1) return "metal";
  return null;
}

function consultaProductoMetricas(filtros) {
  const params = [];
  const where = [];
  aplicarFiltrosPedido(where, params, filtros, { producto: false });
  aplicarFiltrosProducto(where, params, filtros, "d");

  where.push(`${SIN_ACENTOS("d.tipo_producto")} NOT LIKE '%envio%'`);
  where.push(`${SIN_ACENTOS("d.nombre_producto")} NOT LIKE '%envio%'`);

  const grupo = grupoProducto(filtros);
  let sql;

  const lineas = `WITH lineas AS (
  SELECT
    lower(btrim(COALESCE(d.tipo_producto, ''))) AS categoria,
    lower(btrim(COALESCE(d.metal, ''))) AS metal,
    COALESCE(d.cantidad, 0)::numeric AS cantidad,
    (COALESCE(d.cantidad, 0) * COALESCE(d.precio_unitario, 0))::numeric AS monto,
    CASE
      WHEN COALESCE(p.monto_saldo, 0) > 0
        AND SUM(COALESCE(d.cantidad, 0) * COALESCE(d.precio_unitario, 0)) OVER (PARTITION BY d.id_pedido) > 0
      THEN (COALESCE(d.cantidad, 0) * COALESCE(d.precio_unitario, 0))
        / SUM(COALESCE(d.cantidad, 0) * COALESCE(d.precio_unitario, 0)) OVER (PARTITION BY d.id_pedido)
        * p.monto_saldo
      ELSE 0
    END AS saldo_asignado
  FROM public.detalles_pedido d
  JOIN public.pedidos p ON p.id_pedido = d.id_pedido
  WHERE ${where.join("\n    AND ")}
)`;

  if (!grupo) {
    sql = `${lineas}
SELECT
  COALESCE(SUM(cantidad), 0)::int AS cantidad,
  COALESCE(SUM(monto), 0)::numeric(12,2) AS monto,
  COALESCE(SUM(saldo_asignado), 0)::numeric(12,2) AS saldo_pendiente
FROM lineas`;
  } else {
    const exprGrupo = grupo === "metal"
      ? "COALESCE(NULLIF(metal, ''), 'sin metal')"
      : "COALESCE(NULLIF(categoria, ''), 'sin categoría')";
    const aliasGrupo = grupo === "metal" ? "metal" : "producto";
    sql = `${lineas},
agrupado AS (
  SELECT
    ${exprGrupo} AS grupo,
    SUM(cantidad)::int AS cantidad,
    SUM(monto)::numeric(12,2) AS monto,
    SUM(saldo_asignado)::numeric(12,2) AS saldo_pendiente
  FROM lineas
  GROUP BY 1
)
SELECT grupo AS ${aliasGrupo}, cantidad, monto, saldo_pendiente
FROM (
  SELECT 0 AS orden, grupo, cantidad, monto, saldo_pendiente FROM agrupado
  UNION ALL
  SELECT 1 AS orden, 'TOTAL' AS grupo, SUM(cantidad)::int, SUM(monto)::numeric(12,2), SUM(saldo_pendiente)::numeric(12,2)
  FROM agrupado
) x
ORDER BY orden, grupo`;
  }

  const avisos = [
    avisoFiltros(filtros),
    "Totales de producto calculados con detalles_pedido (cantidad × precio_unitario); excluyen envío.",
    "El saldo pendiente se reparte proporcionalmente al valor de cada línea del pedido.",
  ];
  if ((filtros.categorias && filtros.categorias.length) || (filtros.metales && filtros.metales.length)) {
    avisos.push("Las líneas sin tipo_producto o metal no entran en el filtro.");
  }
  return { sql, params, avisos };
}

// ---------- Clientes ----------

function consultaClientesListar(filtros) {
  const params = [];
  const wherePagos = [];
  aplicarPeriodo(wherePagos, params, filtros, FECHA_OPERATIVA);

  const filtroSaldo = filtros.solo_con_saldo || filtros.con_saldo;
  const sql = `WITH pagos AS (
  SELECT
    ${NOMBRE_PEDIDO_NORM("p")} AS nombre_norm,
    COUNT(*)::int AS pedidos,
    COALESCE(SUM(CASE WHEN COALESCE(p.monto_saldo, 0) > 0 THEN p.monto_saldo ELSE 0 END), 0)::numeric(12,2) AS saldo_pendiente
  FROM public.pedidos p
  ${wherePagos.length ? `WHERE ${wherePagos.join("\n    AND ")}` : ""}
  GROUP BY 1
)
SELECT
  btrim(c.nombre) AS nombre,
  btrim(COALESCE(c.telefono, '')) AS telefono,
  COALESCE(pg.pedidos, 0)::int AS pedidos,
  COALESCE(pg.saldo_pendiente, 0)::numeric(12,2) AS saldo_pendiente
FROM public.clientes c
LEFT JOIN pagos pg ON pg.nombre_norm = ${NOMBRE_CLIENTE_NORM("c")}
${filtroSaldo ? "WHERE COALESCE(pg.saldo_pendiente, 0) > 0" : ""}
ORDER BY ${NOMBRE_CLIENTE_NORM("c")}, btrim(c.nombre)`;

  return {
    sql,
    params,
    avisos: [
      avisoFiltros(filtros),
      "Lista alfabética de clientes con teléfono, cantidad de pedidos y saldo pendiente.",
    ],
  };
}

function consultaClientesContar(filtros) {
  const params = [];
  const wherePagos = [];
  aplicarPeriodo(wherePagos, params, filtros, FECHA_OPERATIVA);
  const filtroSaldo = filtros.solo_con_saldo || filtros.con_saldo;

  const sql = `WITH pagos AS (
  SELECT
    ${NOMBRE_PEDIDO_NORM("p")} AS nombre_norm,
    COALESCE(SUM(CASE WHEN COALESCE(p.monto_saldo, 0) > 0 THEN p.monto_saldo ELSE 0 END), 0)::numeric(12,2) AS saldo_pendiente
  FROM public.pedidos p
  ${wherePagos.length ? `WHERE ${wherePagos.join("\n    AND ")}` : ""}
  GROUP BY 1
)
SELECT COUNT(*)::int AS clientes
FROM public.clientes c
LEFT JOIN pagos pg ON pg.nombre_norm = ${NOMBRE_CLIENTE_NORM("c")}
${filtroSaldo ? "WHERE COALESCE(pg.saldo_pendiente, 0) > 0" : ""}`;

  return {
    sql,
    params,
    avisos: [avisoFiltros(filtros)],
  };
}

function consultaClientesBuscar(filtros) {
  const buscar = normalizar(filtros.buscar || filtros.cliente || "");
  const params = [];
  if (!buscar) {
    return consultaClientesListar(filtros);
  }
  params.push(`%${buscar}%`);
  const marca = "$1";

  const sql = `WITH coincidencias AS (
  SELECT
    ${NOMBRE_CLIENTE_NORM("c")} AS nombre_norm,
    MIN(btrim(COALESCE(c.telefono, ''))) AS telefono
  FROM public.clientes c
  WHERE ${NOMBRE_CLIENTE_NORM("c")} LIKE ${marca}
  GROUP BY 1
)
SELECT
  p.id_pedido,
  to_char(${FECHA_OPERATIVA}, 'YYYY-MM-DD') AS fecha,
  to_char(p.fecha_entrega, 'YYYY-MM-DD') AS entrega,
  btrim(p.nombre_cliente) AS cliente,
  COALESCE(co.telefono, '') AS telefono,
  COALESCE(p.estado_pedido, '') AS estado,
  p.precio_total::numeric(12,2) AS total,
  p.monto_a_cuenta::numeric(12,2) AS pagado,
  p.monto_saldo::numeric(12,2) AS saldo,
  p.cancelado AS cancelado
FROM public.pedidos p
LEFT JOIN coincidencias co
  ON co.nombre_norm = ${NOMBRE_PEDIDO_NORM("p")}
WHERE ${NOMBRE_PEDIDO_NORM("p")} LIKE ${marca}
   OR co.nombre_norm IS NOT NULL
ORDER BY p.fecha_pedido DESC, p.id_pedido DESC`;

  return {
    sql,
    params,
    avisos: [
      `Filtros aplicados: búsqueda de cliente «${buscar}».`,
      "Se muestran los pedidos cuyo nombre coincide parcialmente con la búsqueda.",
    ],
  };
}

// ---------- Producción ----------

function consultaProduccionPendientes(filtros) {
  const params = [];
  const where = [
    `${SIN_ACENTOS("d.tipo_producto")} NOT LIKE '%envio%'`,
    `${SIN_ACENTOS("d.nombre_producto")} NOT LIKE '%envio%'`,
  ];

  aplicarFiltrosProducto(where, params, filtros, "d");
  if (filtros.cliente) {
    const cliente = normalizar(filtros.cliente);
    if (cliente) {
      params.push(cliente);
      where.push(`${NOMBRE_PEDIDO_NORM("p")} LIKE '%' || $${params.length} || '%'`);
    }
  }
  aplicarPeriodo(where, params, filtros, FECHA_OPERATIVA);

  where.push(`NOT EXISTS (
    SELECT 1 FROM public.produccion_taller pr
    WHERE pr.estado_produccion <> 'anulado'
      AND (
        pr.detalle_pedido_id = d.id_detalle
        OR (
          pr.pedido_id = p.id_pedido
          AND btrim(COALESCE(d.nombre_producto, '')) <> ''
          AND POSITION(lower(btrim(d.nombre_producto)) IN lower(COALESCE(pr.nombre_producto, ''))) > 0
        )
      )
  )`);

  const sql = `SELECT
  p.id_pedido,
  to_char(p.fecha_entrega, 'YYYY-MM-DD') AS fecha_entrega,
  to_char(${FECHA_OPERATIVA}, 'YYYY-MM-DD') AS fecha_pedido,
  btrim(p.nombre_cliente) AS cliente,
  btrim(COALESCE(d.metal, '')) AS metal,
  btrim(COALESCE(d.tipo_producto, '')) AS tipo_producto,
  btrim(COALESCE(d.nombre_producto, '')) AS producto,
  d.cantidad
FROM public.pedidos p
JOIN public.detalles_pedido d ON d.id_pedido = p.id_pedido
WHERE ${where.join("\n  AND ")}
ORDER BY p.fecha_entrega ASC NULLS LAST, p.fecha_pedido ASC, d.id_detalle`;

  return {
    sql,
    params,
    avisos: [
      avisoFiltros(filtros),
      "Por fabricar = líneas de pedido sin una producción activa (no anulada) que coincida por detalle_pedido_id o por nombre y pedido.",
      "Prioridad: fecha de entrega y luego fecha de pedido.",
    ],
  };
}

function consultaProduccionListar(filtros, estado) {
  const params = [estado];
  const where = [`lower(btrim(COALESCE(pt.estado_produccion, ''))) = $1`];
  aplicarFiltrosProducto(where, params, filtros, "pt");
  aplicarPeriodo(where, params, filtros, FECHA_PRODUCCION);

  const orden = estado === "terminado"
    ? "pt.fecha_terminado DESC NULLS LAST, pt.fecha_produccion DESC NULLS LAST, pt.id_produccion DESC"
    : "pt.fecha_inicio_produccion ASC NULLS LAST, pt.fecha_produccion ASC NULLS LAST, pt.id_produccion ASC";

  const sql = `SELECT
  pt.id_produccion,
  pt.pedido_id,
  btrim(COALESCE(pt.metal, '')) AS metal,
  btrim(COALESCE(pt.tipo_producto, '')) AS tipo_producto,
  btrim(COALESCE(pt.nombre_producto, '')) AS producto,
  pt.cantidad,
  pt.estado_produccion,
  to_char(pt.fecha_inicio_produccion, 'YYYY-MM-DD') AS fecha_inicio,
  to_char(pt.fecha_produccion, 'YYYY-MM-DD') AS fecha_produccion,
  to_char(pt.fecha_terminado, 'YYYY-MM-DD') AS fecha_terminado
FROM public.produccion_taller pt
WHERE ${where.join("\n  AND ")}
ORDER BY ${orden}`;

  return {
    sql,
    params,
    avisos: [
      avisoFiltros({ ...filtros, estado_produccion: estado }),
      estado === "terminado"
        ? "Producciones en estado terminado."
        : "Producciones en estado en_proceso.",
    ],
  };
}

function consultaProduccionMetricas(filtros) {
  const estado = filtros.estado_produccion === "en_proceso" ? "en_proceso" : "terminado";
  const params = [estado];
  const where = [`lower(btrim(COALESCE(pt.estado_produccion, ''))) = $1`];
  aplicarFiltrosProducto(where, params, filtros, "pt");
  aplicarPeriodo(where, params, filtros, FECHA_PRODUCCION);

  const grupo = grupoProducto(filtros);
  let sql;

  const filtrado = `WITH filtrado AS (
  SELECT
    lower(btrim(COALESCE(pt.tipo_producto, ''))) AS categoria,
    lower(btrim(COALESCE(pt.metal, ''))) AS metal,
    COALESCE(pt.cantidad, 0)::numeric AS cantidad
  FROM public.produccion_taller pt
  WHERE ${where.join("\n    AND ")}
)`;

  if (!grupo) {
    sql = `${filtrado}
SELECT
  COALESCE(SUM(cantidad), 0)::int AS cantidad,
  COUNT(*)::int AS registros
FROM filtrado`;
  } else {
    const exprGrupo = grupo === "metal"
      ? "COALESCE(NULLIF(metal, ''), 'sin metal')"
      : "COALESCE(NULLIF(categoria, ''), 'sin categoría')";
    const aliasGrupo = grupo === "metal" ? "metal" : "producto";
    sql = `${filtrado},
agrupado AS (
  SELECT
    ${exprGrupo} AS grupo,
    SUM(cantidad)::int AS cantidad,
    COUNT(*)::int AS registros
  FROM filtrado
  GROUP BY 1
)
SELECT grupo AS ${aliasGrupo}, cantidad, registros
FROM (
  SELECT 0 AS orden, grupo, cantidad, registros FROM agrupado
  UNION ALL
  SELECT 1 AS orden, 'TOTAL' AS grupo, SUM(cantidad)::int, SUM(registros)::int
  FROM agrupado
) x
ORDER BY orden, grupo`;
  }

  return {
    sql,
    params,
    avisos: [
      avisoFiltros({ ...filtros, estado_produccion: estado }),
      "Totales de producción_taller filtrados por estado, producto/metal y periodo.",
    ],
  };
}

export function construirConsulta(filtros) {
  switch (filtros.intencion) {
    case "listar_pedidos":
      return consultaListarPedidos(filtros);
    case "contar_pedidos":
      return consultaContarPedidos(filtros);
    case "monto_pedidos":
      return consultaMontoPedidos(filtros);
    case "resumen_mes":
      return consultaResumenMes(filtros);
    case "producto_metricas":
      return consultaProductoMetricas(filtros);
    case "ultimo_pedido":
      return consultaUltimoPedido(filtros);
    case "saldo_cliente":
      return consultaSaldoCliente(filtros);
    case "saldos_por_cliente":
      return consultaSaldosPorCliente(filtros);
    case "saldo_total":
      return consultaSaldoTotal(filtros);
    case "clientes_listar":
      return consultaClientesListar(filtros);
    case "clientes_buscar":
      return consultaClientesBuscar(filtros);
    case "clientes_contar":
      return consultaClientesContar(filtros);
    case "produccion_pendientes":
      return consultaProduccionPendientes(filtros);
    case "produccion_en_proceso":
      return consultaProduccionListar(filtros, "en_proceso");
    case "produccion_terminados":
      return consultaProduccionListar(filtros, "terminado");
    case "produccion_metricas":
      return consultaProduccionMetricas(filtros);
    default:
      throw new Error(`Intención desconocida: ${filtros.intencion}`);
  }
}
