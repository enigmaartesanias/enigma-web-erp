-- ============================================================
-- FASE 2 · Canal de venta en inventario + cola de sincronización web
-- Base: Neon (ERP). Aplicar con el rol de escritura del ERP.
-- Es aditivo: no borra ni migra datos existentes.
-- ============================================================

-- 1. Canal de venta por pieza
ALTER TABLE productos_externos ADD COLUMN IF NOT EXISTS canal_venta TEXT;
UPDATE productos_externos SET canal_venta = 'solo_whatsapp' WHERE canal_venta IS NULL;
ALTER TABLE productos_externos ALTER COLUMN canal_venta SET DEFAULT 'solo_whatsapp';
ALTER TABLE productos_externos ALTER COLUMN canal_venta SET NOT NULL;

ALTER TABLE productos_externos DROP CONSTRAINT IF EXISTS chk_canal_venta;
ALTER TABLE productos_externos
  ADD CONSTRAINT chk_canal_venta
  CHECK (canal_venta IN ('solo_whatsapp', 'web', 'ambos'));

CREATE INDEX IF NOT EXISTS idx_productos_externos_canal
  ON productos_externos(canal_venta);

COMMENT ON COLUMN productos_externos.canal_venta IS
  'solo_whatsapp = no se publica; web = solo web; ambos = web + WhatsApp';

-- 2. Cola de reintentos de sincronización (una sola vía Neon -> Supabase)
CREATE TABLE IF NOT EXISTS web_sync_pendiente (
  id            BIGSERIAL PRIMARY KEY,
  codigo_usuario TEXT NOT NULL,
  accion        TEXT NOT NULL DEFAULT 'STOCK',
  intentos      INTEGER NOT NULL DEFAULT 0,
  ultimo_error  TEXT,
  resuelto      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_web_sync_pendiente_pend
  ON web_sync_pendiente(resuelto, created_at DESC);

COMMENT ON TABLE web_sync_pendiente IS
  'Cola local de sincronizaciones web fallidas. Se reintenta al abrir el ERP.';
