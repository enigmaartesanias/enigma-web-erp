-- Unificación de Productos Web (Supabase -> tabla productos).
-- Ejecutar en el SQL Editor de Supabase antes de usar el nuevo panel "Productos Web".
--
-- 1. Agrega el interruptor "Mostrar en Portafolio" a la misma ficha de stock.
-- 2. Conserva los datos que ya se editaron en las copias de portafolio.
-- 3. Elimina las copias de portafolio de las piezas de stock (sin duplicados).

-- 1. Columna única para mostrar una pieza de stock también en portafolio.
ALTER TABLE productos
  ADD COLUMN IF NOT EXISTS en_portafolio boolean NOT NULL DEFAULT false;

-- 2. Las piezas de stock cuya copia de portafolio estaba visible quedan marcadas.
UPDATE productos s
SET en_portafolio = true
FROM productos p
WHERE s.is_ready_to_ship = true
  AND p.is_ready_to_ship = false
  AND p.slug = s.slug || '-portafolio'
  AND p.activo = true;

-- 3. Pasar los cambios hechos en las copias a la ficha única de stock.
-- Anillo Abalón (241): conservar la tercera imagen subida en portafolio (247).
UPDATE productos
SET imagen3_url = COALESCE(
  NULLIF((SELECT imagen3_url FROM productos WHERE id = 247), ''),
  imagen3_url
)
WHERE id = 241;

-- Anillos Etching (240): título unificado con el editado en portafolio (248).
UPDATE productos
SET titulo = 'ANILLOS ETCHING'
WHERE id = 240;

-- 4. Eliminar relaciones de material y copias de portafolio de piezas de stock.
DELETE FROM producto_material
WHERE producto_id IN (
  SELECT p.id
  FROM productos p
  JOIN productos s ON p.slug = s.slug || '-portafolio'
  WHERE s.is_ready_to_ship = true
    AND p.is_ready_to_ship = false
);

DELETE FROM productos p
USING productos s
WHERE p.slug = s.slug || '-portafolio'
  AND s.is_ready_to_ship = true
  AND p.is_ready_to_ship = false;
