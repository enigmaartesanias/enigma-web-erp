-- Fase 1: rol de solo lectura para la terminal NL->SQL
-- Ejecutar como neondb_owner.
-- Reemplazar __PASSWORD__ por una clave real antes de ejecutar.
-- El script es idempotente: se puede volver a ejecutar para rotar la clave.
--
-- Tablas permitidas (Fase 1 - Pedidos):
--   clientes, pedidos, detalles_pedido, pagos
--
-- Fuera de alcance:
--   ventas, produccion_taller, inventario, materiales, cuentas_por_cobrar, etc.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erp_lectura') THEN
    CREATE ROLE erp_lectura LOGIN PASSWORD '__PASSWORD__';
  ELSE
    ALTER ROLE erp_lectura WITH LOGIN PASSWORD '__PASSWORD__';
  END IF;
END
$$;

-- Defensa en profundidad: aunque el rol intente escribir, la sesión nace read-only.
ALTER ROLE erp_lectura SET default_transaction_read_only = on;
ALTER ROLE erp_lectura SET statement_timeout = '5s';
ALTER ROLE erp_lectura SET idle_in_transaction_session_timeout = '10s';
ALTER ROLE erp_lectura SET search_path = public, pg_catalog;

-- Limpiar privilegios previos si el rol ya existía.
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM erp_lectura;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM erp_lectura;
REVOKE ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public FROM erp_lectura;
REVOKE CREATE ON SCHEMA public FROM erp_lectura;

-- Acceso mínimo.
GRANT CONNECT ON DATABASE neondb TO erp_lectura;
GRANT USAGE ON SCHEMA public TO erp_lectura;

GRANT SELECT ON TABLE
  public.clientes,
  public.pedidos,
  public.detalles_pedido,
  public.pagos
TO erp_lectura;

-- No otorgar automáticamente tablas futuras a este rol.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE SELECT ON TABLES FROM erp_lectura;

-- Verificación rápida de privilegios efectivos (ejecutar como owner):
-- SELECT table_name, privilege_type
-- FROM information_schema.role_table_grants
-- WHERE grantee = 'erp_lectura'
-- ORDER BY table_name, privilege_type;
