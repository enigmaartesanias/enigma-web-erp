-- ============================================================
-- FASE 4-B · Vínculo ERP ↔ Web SIN tocar el esquema de Supabase
-- Base: Neon (ERP). Es aditivo.
--
-- Guarda qué fila de la web corresponde a cada código de inventario.
-- El estado de publicación también vive aquí; en Supabase se refleja
-- con las columnas existentes: activo (visible) + stock_quantity.
-- ============================================================

CREATE TABLE IF NOT EXISTS web_producto_vinculo (
  web_id            BIGINT PRIMARY KEY,
  codigo_usuario    TEXT NOT NULL UNIQUE,
  origen            TEXT NOT NULL DEFAULT 'web_existente',
  estado_publicacion TEXT NOT NULL DEFAULT 'publicado',
  fecha_publicacion TIMESTAMPTZ,
  sincronizado_at   TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Para instalaciones donde la tabla ya existía sin esta columna.
ALTER TABLE web_producto_vinculo
  ADD COLUMN IF NOT EXISTS fecha_publicacion TIMESTAMPTZ;

ALTER TABLE web_producto_vinculo DROP CONSTRAINT IF EXISTS chk_vinculo_estado;
ALTER TABLE web_producto_vinculo
  ADD CONSTRAINT chk_vinculo_estado
  CHECK (estado_publicacion IN ('borrador', 'publicado', 'agotado'));

ALTER TABLE web_producto_vinculo DROP CONSTRAINT IF EXISTS chk_vinculo_origen;
ALTER TABLE web_producto_vinculo
  ADD CONSTRAINT chk_vinculo_origen
  CHECK (origen IN ('produccion', 'inventario_inicial', 'web_existente'));

CREATE INDEX IF NOT EXISTS idx_web_vinculo_codigo
  ON web_producto_vinculo(codigo_usuario);

COMMENT ON TABLE web_producto_vinculo IS
  'Mapa fila web (Supabase productos.id) ↔ código de inventario Neon. Evita migrar el esquema de Supabase.';
COMMENT ON COLUMN web_producto_vinculo.estado_publicacion IS
  'borrador | publicado | agotado. Se refleja en Supabase con activo + stock_quantity.';

-- El rol de la app necesita leer y escribir el mapa y la cola.
GRANT SELECT, INSERT, UPDATE, DELETE ON web_producto_vinculo TO erp_app;
