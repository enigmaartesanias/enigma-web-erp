# Flujo ERP (Neon) → Web (Supabase)

Documento de referencia del inventario, publicación y sincronización.
**Regla de oro:** el ERP (Neon) es la única fuente de verdad del stock. La web
(Supabase) solo recibe datos, nunca escribe de vuelta.

> No se migra el esquema de Supabase. El vínculo entre una fila web y su
> código de inventario se guarda en Neon (`web_producto_vinculo`). La web
> sigue usando sus columnas actuales: `activo`, `stock_quantity`,
> `is_ready_to_ship`.

---

## 1. Diagrama general

```text
┌──────────────────────────────────────────────────────────────────────┐
│                    ERP · Neon (fuente de verdad)                     │
│                                                                      │
│   Producción STOCK ──┐                                               │
│   Carga inicial   ──┼──► productos_externos                          │
│   Compras/ajustes ──┘      · codigo_usuario  (SKU / QR)              │
│                           · stock_actual     (cantidad real)         │
│                           · precio / costo                           │
│                           · canal_venta (solo_whatsapp|web|ambos)    │
│                                                                      │
│   producto_movimientos  ◄── auditoría de entradas/salidas            │
│   web_producto_vinculo  ◄── qué fila web es qué código              │
│                           (estado_publicacion, fecha_publicacion)   │
│   web_sync_pendiente    ◄── reintentos si Supabase falla             │
└───────────────────────────────┬──────────────────────────────────────┘
                                │
             ┌──────────────────┴───────────────────┐
             │  Acciones del operador               │
             │                                      │
             │  1. "Enviar a la web"                │
             │     → crea/actualiza borrador        │
             │  2. Venta POS / ajuste / devolución  │
             │     → empuja cantidad (fire & forget)│
             │  3. Revisión Web vs Inventario       │
             │     → enviar / vincular / resync     │
             └──────────────────┬───────────────────┘
                                │  (nunca al revés)
                                ▼
┌──────────────────────────────────────────────────────────────────────┐
│                       Web pública · Supabase                         │
│                                                                      │
│   productos (columnas existentes)                                    │
│     · titulo / material / categoria_id                               │
│     · stock_quantity      (espejo de stock_actual)                   │
│     · is_ready_to_ship    (stock_quantity > 0)                       │
│     · activo              (true = visible; false = borrador)         │
│     · foto y precios      (los administra la web / Storage)          │
└──────────────────────────────────────────────────────────────────────┘
```

### Cómo se representa el estado sin columnas nuevas

| Estado      | Supabase `activo` | Supabase `stock_quantity` | Catálogo | Stock Actual |
| ----------- | ----------------- | ------------------------- | -------- | ------------ |
| `borrador`  | `false`           | cualquiera                | No       | No           |
| `publicado` | `true`            | `> 0`                     | Sí       | Sí           |
| `agotado`   | `true`            | `0`                       | Sí       | No           |

El detalle fino (por ejemplo, distinguir un `agotado` intencional de una fila
sin stock) se guarda en `web_producto_vinculo.estado_publicacion`. La web
pública deriva el estado solo con `activo` + `stock_quantity`, por lo que
sigue funcionando aunque Neon no esté disponible.

---

## 2. Ciclo de vida de una pieza

### A. Nace en el ERP

1. **Producción de stock terminada** → entra automáticamente a
   `productos_externos` con código `TIPO-MATERIAL-###`, cantidad y **precio 0**.
   El canal por defecto es `solo_whatsapp`; el operador puede cambiarlo.
   Si el modelo ya existe (mismo nombre/categoría/material), se reutiliza el
   código y se suma la cantidad.
2. **Carga inicial / pieza de portafolio** → se registra con cantidad real o 0,
   precio real u 0, y canal `solo_whatsapp`, `web` o `ambos`.
3. Toda pieza recibe SKU y QR desde el ERP. La web nunca genera códigos.

### B. Se publica en la web

Solo para canal `web` o `ambos`:

1. En Inventario, pulsar **Enviar a la web**.
2. Se crea (o actualiza) un **borrador** en `productos` con código, nombre,
   material, categoría y cantidad. **No se envía foto ni precio.**
   El borrador queda con `activo = false`.
3. Se guarda el vínculo en `web_producto_vinculo` (Neon) con estado `borrador`.
4. En **ProductoAdmin** (web) el operador completa foto, precio, descripción
   y estado.
5. **Publicar** exige foto principal y precio u oferta > 0. Al publicar,
   la fila pasa a `activo = true` y el vínculo a `publicado` (con
   `fecha_publicacion`).

> En una pieza vinculada, nombre, material, categoría y cantidad son de
> **solo lectura** en la web: los manda el ERP.

### C. Se vende o ajusta

Cada movimiento de cantidad en el ERP dispara, sin bloquear la operación:

- Venta POS (`createVenta`)
- Anulación / devolución (`ReporteVentas`)
- Ajuste manual (`AjusteStockModal`)
- Carga inicial e ingreso desde producción

La sincronización:

1. Lee la cantidad actual del ERP.
2. Si el canal no es web, no hace nada.
3. Si la pieza no tiene vínculo web, no crea nada.
4. Actualiza `stock_quantity`, `is_ready_to_ship` y `activo`.
5. Actualiza el estado en el vínculo: `publicado` si qty > 0, `agotado` si
   qty = 0. Un `borrador` sigue oculto.
6. Si Supabase falla, guarda el código en `web_sync_pendiente` y continúa.
   Al abrir el ERP (`InventarioHome`) se reintenta automáticamente.

**Una venta nunca se bloquea ni se revierte por un fallo de la web.** Solo se
bloquea si la pieza no tiene precio de venta.

---

## 3. Revisión Web vs Inventario

Ruta: `/revision-web` (desde Inventario → *Revisión web*).

Compara por `codigo_usuario` / vínculo:

1. **ERP sin web** → *Enviar* crea un borrador.
2. **Web sin vínculo** → *Vincular* por fila o *Importar todas* con resumen
   previo. Crea la pieza en el ERP con la cantidad actual de la web (0 salvo
   las que tienen stock real), canal `ambos`, y guarda el vínculo en Neon.
   **No toca fotos, precios ni categorías del catálogo.**
3. **Diferencias de cantidad** → *Resincronizar* copia ERP → web.
4. **Códigos huérfanos** (vínculo cuyo código ya no existe en el ERP) →
   *Desvincular* para poder reimportar.
5. **Producciones terminadas sin inventario** → histórico anterior a la
   automatización; se revisa y se ingresa desde Producción.

---

## 4. Estructura del vínculo (Neon)

`web_producto_vinculo`:

| Columna              | Uso                                                        |
| -------------------- | ---------------------------------------------------------- |
| `web_id`             | `productos.id` de Supabase (PK)                            |
| `codigo_usuario`     | código de inventario (`productos_externos.codigo_usuario`) |
| `origen`             | `produccion` / `inventario_inicial` / `web_existente`      |
| `estado_publicacion` | `borrador` / `publicado` / `agotado`                       |
| `fecha_publicacion`  | primera vez que se publicó                                 |
| `sincronizado_at`    | última sincronización ERP → web                            |

`web_sync_pendiente` guarda los códigos cuya sincronización falló para
reintentarla al abrir el ERP.

---

## 5. Migraciones aplicadas

| Script                              | Destino | Estado   |
| ----------------------------------- | ------- | -------- |
| `scripts/fase2_canal_venta_neon.sql`| Neon    | Aplicado |
| `scripts/fase4_vinculo_web_neon.sql`| Neon    | Aplicado |
| `scripts/apply-fase4-vinculo.mjs`   | Neon    | Aplicador |

**Supabase no se modificó.** No se agregaron columnas ni se tocaron filas,
fotos, precios, pedidos ni ventas de la web.

Verificación de solo lectura:

```bash
node scripts/verify-vinculo.mjs
```

Muestra las columnas del vínculo, los permisos del rol de la app, cuántas filas
web hay, cuántas están sin vincular y si existen diferencias de cantidad.

Pruebas controladas y autolimpiantes (opcionales, escriben y borran una fila
temporal; no tocan fotos, precios ni el resto del catálogo):

```bash
node scripts/test-web-write.mjs   # alta/edición/borrado de un borrador web
node scripts/test-sync-e2e.mjs    # cantidad ERP -> web: 3, 2, 0 (agotado)
```

Resultado verificado el 2026-12-07: la cantidad quedó igual en ambos lados
(3 → 2 → 0), `is_ready_to_ship` pasó a `false` y el estado a `agotado`.
Las filas de prueba se eliminaron: la web volvió a 180 productos.

---

## 6. Invariantes

- La web **nunca** escribe en el ERP.
- El ERP **nunca** modifica fotos ni precios de la web al sincronizar cantidad.
- Un código de inventario = un modelo = una fila web (cantidad total).
- No se puede vender una pieza con precio 0.
- No se puede publicar una pieza sin foto y sin precio u oferta > 0.
- `agotado` sigue visible en el catálogo, pero no en Stock Actual.
- Un fallo de Supabase no bloquea una venta ni un ajuste.
