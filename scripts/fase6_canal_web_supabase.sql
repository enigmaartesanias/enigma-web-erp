-- ============================================================
-- FASE 6 · Canal de publicación en la web (Supabase)
-- Ejecutar UNA VEZ en el SQL Editor de Supabase.
--
--   'web'      -> catálogo principal (/stock)
--   'whatsapp' -> página de tienda (/piezas), solo por link
--
-- El ERP (Neon) ya tiene productos_externos.canal_venta.
-- Este campo es solo de la web y decide en qué página aparece.
-- ============================================================

ALTER TABLE productos
  ADD COLUMN IF NOT EXISTS canal TEXT NOT NULL DEFAULT 'web';

CREATE INDEX IF NOT EXISTS idx_productos_canal ON productos(canal);

-- Las piezas físicas ya publicadas que no tengan canal van al catálogo.
UPDATE productos
SET canal = 'web'
WHERE canal IS NULL
  AND is_ready_to_ship = true;
