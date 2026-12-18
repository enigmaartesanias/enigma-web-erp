-- Guardar el precio de venta real de la línea del pedido en producción.
-- No incluye envío: es el precio unitario del producto en detalles_pedido.

ALTER TABLE produccion_taller
  ADD COLUMN IF NOT EXISTS detalle_pedido_id INTEGER,
  ADD COLUMN IF NOT EXISTS precio_venta_unitario DECIMAL(10, 2);

-- Backfill de registros antiguos de PEDIDO: emparejar por nombre del producto
-- dentro del pedido (misma regla que usa el selector de pedidos pendientes).
UPDATE produccion_taller pt
SET
  detalle_pedido_id = COALESCE(
    pt.detalle_pedido_id,
    (
      SELECT d.id_detalle
      FROM detalles_pedido d
      WHERE d.id_pedido = pt.pedido_id
        AND POSITION(LOWER(TRIM(d.nombre_producto)) IN LOWER(COALESCE(pt.nombre_producto, ''))) > 0
      ORDER BY d.id_detalle
      LIMIT 1
    )
  ),
  precio_venta_unitario = COALESCE(
    pt.precio_venta_unitario,
    (
      SELECT d.precio_unitario
      FROM detalles_pedido d
      WHERE d.id_pedido = pt.pedido_id
        AND POSITION(LOWER(TRIM(d.nombre_producto)) IN LOWER(COALESCE(pt.nombre_producto, ''))) > 0
      ORDER BY d.id_detalle
      LIMIT 1
    )
  )
WHERE pt.pedido_id IS NOT NULL
  AND (pt.precio_venta_unitario IS NULL OR pt.detalle_pedido_id IS NULL);
