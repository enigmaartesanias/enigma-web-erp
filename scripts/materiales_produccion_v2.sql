-- ============================================================
-- MATERIALES + PRODUCCIÓN v2
-- Inventario inicial, compras, stock, costo promedio, merma
-- Arranque limpio: NO se migran precios ni compras antiguas
-- Ejecutar con scripts/apply_materiales_v2.mjs
-- ============================================================

-- 1. Catálogo de materiales
ALTER TABLE materiales
  ADD COLUMN IF NOT EXISTS categoria VARCHAR(20) DEFAULT 'METAL',
  ADD COLUMN IF NOT EXISTS precio_100g NUMERIC(14,4) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS costo_promedio_100g NUMERIC(14,4) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS stock_actual NUMERIC(14,4) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS stock_minimo NUMERIC(14,4) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

UPDATE materiales SET categoria = 'METAL' WHERE categoria IS NULL;
UPDATE materiales SET precio_100g = 0 WHERE precio_100g IS NULL;
UPDATE materiales SET costo_promedio_100g = 0 WHERE costo_promedio_100g IS NULL;
UPDATE materiales SET stock_actual = 0 WHERE stock_actual IS NULL;
UPDATE materiales SET stock_minimo = 0 WHERE stock_minimo IS NULL;

-- Arranque limpio: si aún no hay precio nuevo (precio_100g = 0), limpiar también
-- el precio antiguo por gramo para que Producción no use valores históricos.
UPDATE materiales SET precio_gramo = 0 WHERE COALESCE(precio_100g, 0) = 0;

-- 2. Campos de merma en producción
ALTER TABLE produccion_taller
  ADD COLUMN IF NOT EXISTS merma_porcentaje NUMERIC(5,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS costo_merma NUMERIC(10,4) DEFAULT 0;

-- 3. Movimientos de material (fuente de verdad del stock)
CREATE TABLE IF NOT EXISTS materiales_movimientos (
  id BIGSERIAL PRIMARY KEY,
  material_id INTEGER NOT NULL REFERENCES materiales(id) ON DELETE RESTRICT,
  tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('INICIAL','COMPRA','CONSUMO','REVERSION','AJUSTE')),
  codigo VARCHAR(30),
  fecha DATE NOT NULL DEFAULT CURRENT_DATE,
  cantidad NUMERIC(14,4) NOT NULL,
  precio_100g NUMERIC(14,4) DEFAULT 0,
  costo_total NUMERIC(14,4) DEFAULT 0,
  produccion_id INTEGER REFERENCES produccion_taller(id_produccion) ON DELETE SET NULL,
  observaciones TEXT,
  anulado BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mat_mov_material ON materiales_movimientos(material_id);
CREATE INDEX IF NOT EXISTS idx_mat_mov_fecha ON materiales_movimientos(fecha);
CREATE INDEX IF NOT EXISTS idx_mat_mov_tipo ON materiales_movimientos(tipo);
CREATE INDEX IF NOT EXISTS idx_mat_mov_produccion ON materiales_movimientos(produccion_id);

-- 4. Detalle de material usado por producción (para reporte de merma)
CREATE TABLE IF NOT EXISTS produccion_materiales (
  id BIGSERIAL PRIMARY KEY,
  produccion_id INTEGER NOT NULL REFERENCES produccion_taller(id_produccion) ON DELETE CASCADE,
  material_id INTEGER REFERENCES materiales(id) ON DELETE SET NULL,
  nombre_material VARCHAR(100),
  cantidad_gramos NUMERIC(14,4) DEFAULT 0,
  precio_100g NUMERIC(14,4) DEFAULT 0,
  costo_base NUMERIC(14,4) DEFAULT 0,
  merma_porcentaje NUMERIC(5,2) DEFAULT 0,
  merma_gramos NUMERIC(14,4) DEFAULT 0,
  costo_merma NUMERIC(14,4) DEFAULT 0,
  costo_total NUMERIC(14,4) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prod_mat_prod ON produccion_materiales(produccion_id);
CREATE INDEX IF NOT EXISTS idx_prod_mat_material ON produccion_materiales(material_id);
