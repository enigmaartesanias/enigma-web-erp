-- Limpieza de columnas sin uso en la web (Supabase · tabla productos).
-- Ejecutar DESPUÉS de publicar el código que ya no referencia estos campos.
-- Elimina también los datos existentes en esas columnas.

ALTER TABLE productos
  DROP COLUMN IF EXISTS short_description,
  DROP COLUMN IF EXISTS process_technique,
  DROP COLUMN IF EXISTS shipping_info,
  DROP COLUMN IF EXISTS payment_info,
  DROP COLUMN IF EXISTS custom_order_terms,
  DROP COLUMN IF EXISTS meta_descripcion,
  DROP COLUMN IF EXISTS palabras_clave,
  DROP COLUMN IF EXISTS moneda;
