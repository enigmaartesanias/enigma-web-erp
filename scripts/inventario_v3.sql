-- ============================================================
-- Inventario de productos terminados v3
-- Kardex automático (movimientos) + limpieza de restricciones
-- ============================================================

CREATE TABLE IF NOT EXISTS producto_movimientos (
    id              BIGSERIAL PRIMARY KEY,
    producto_id     UUID NOT NULL REFERENCES productos_externos(id) ON DELETE CASCADE,
    tipo            TEXT NOT NULL,              -- INICIAL | ENTRADA_PRODUCCION | ENTRADA_COMPRA | SALIDA_VENTA | DEVOLUCION | AJUSTE
    cantidad        INTEGER NOT NULL,           -- positiva entra, negativa sale
    saldo           INTEGER NOT NULL,           -- stock resultante
    costo_unitario  NUMERIC(12, 2) DEFAULT 0,
    precio_unitario NUMERIC(12, 2),
    lote            TEXT,
    referencia_tipo TEXT,                       -- PRODUCCION | VENTA | COMPRA | MANUAL
    referencia_id   TEXT,
    notas           TEXT,
    fecha           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_producto_movimientos_producto
    ON producto_movimientos (producto_id, fecha DESC);

CREATE INDEX IF NOT EXISTS idx_producto_movimientos_tipo
    ON producto_movimientos (tipo, fecha DESC);

-- Dejar una sola restricción UNIQUE en codigo_usuario.
ALTER TABLE productos_externos DROP CONSTRAINT IF EXISTS productos_externos_codigo_key;
