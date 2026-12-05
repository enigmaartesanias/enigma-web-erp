# Manual de Producción y Materiales

Este documento explica cómo usar el módulo de **Materiales** y cómo se integra con **Producción**.
La idea central es simple: el stock y el costo de los metales se alimentan desde Materiales, y
Producción descuenta ese stock automáticamente al terminar una pieza.

---

## 1. Conceptos clave

- **Precio por 100 g**: todos los metales se ingresan con el precio de 100 gramos (S/ por 100 g).
  La pantalla muestra también el equivalente por gramo.
- **Costo promedio ponderado**: Producción no usa el último precio, sino el promedio ponderado
  de todo el inventario inicial más las compras.
- **Merma**: solo se manejan **3%** y **5%**. Por defecto se usa **3%**. La merma también
  descuenta stock y suma costo.
- **Movimientos**: todo ingreso, consumo, ajuste o reversión queda registrado en un historial.
- **Arranque limpio**: los precios y stocks históricos no se migraron. Cada metal empieza en
  `0` hasta que registres su inventario inicial o una compra.

---

## 2. Pestañas de Materiales (`/materiales`)

### Stock
Muestra cada material con:

- stock actual,
- último precio por 100 g,
- costo promedio por 100 g,
- valor del inventario (`stock / 100 × costo promedio`),
- alerta de **stock bajo** si está por debajo del mínimo configurado.

Desde aquí puedes **Registrar ingreso** o **Ajustar stock**.

### Ingresos
Sirve para cargar **inventario inicial** o **compras**.

1. Elige el tipo: `Inventario inicial` o `Compra`.
2. Selecciona la fecha y, opcionalmente, una observación.
3. Agrega una o varias líneas:
   - material,
   - cantidad (en gramos o unidades según el material),
   - precio en **S/ por 100 g**.
4. Revisa el subtotal y guarda.

> El inventario inicial se puede cargar **en partes y en fechas distintas**. Cada línea crea
> un movimiento independiente con su propia fecha y observación.

### Catálogo
Permite crear y editar materiales:

- nombre,
- categoría (`METAL`, `PIEDRA`, `CUERO`, `INSUMO`),
- unidad (`Gramos` o `Unidad`),
- precio de referencia por 100 g,
- stock mínimo.

También puedes **ocultar** un material sin borrar su historial.

### Reporte
Filtra por mes, tipo de movimiento y material. Muestra:

- total de ingresos (inventario inicial + compras),
- costo del material consumido por Producción,
- merma en soles y en gramos,
- listado de movimientos con opción de **editar** o **anular** los movimientos manuales.

Los consumos de Producción no se editan ni anulan a mano: se anulan desde la producción.

---

## 3. Cómo funciona el costo promedio

Ejemplo:

1. Cargas **100 g a S/ 10 por 100 g** → stock 100 g, promedio S/ 10.
2. Compras **100 g a S/ 20 por 100 g** →
   - valor = 10 + 20 = S/ 30,
   - stock = 200 g,
   - promedio = 30 / 200 × 100 = **S/ 15 por 100 g**.

Si luego Producción consume 50 g, el costo es `50 / 100 × 15 = S/ 7.50` y el stock baja a 150 g.
El promedio se mantiene hasta que entre una nueva compra o inventario inicial.

---

## 4. Terminar una producción

Al marcar una producción como terminada se abre el modal de costos. Allí debes indicar:

- **Peso total del lote** (gramos de metal),
- **Horas de trabajo real**,
- **Merma**: 3% (por defecto) o 5%,
- insumos extra si corresponde.

Producción calcula:

```
costo base   = (gramos / 100) × costo promedio por 100 g
merma gramos = gramos × porcentaje de merma
costo merma  = (merma gramos / 100) × costo promedio por 100 g
costo material = costo base + costo merma
```

Al confirmar:

1. Se descuenta del stock el peso **con merma incluida**.
2. Se guarda el detalle del material y la merma.
3. La producción pasa a `terminado`.

> Si el stock es insuficiente, el sistema no permite terminar. Debes registrar primero un
> ingreso en Materiales.

---

## 5. Anular o eliminar una producción

- **Anular** una producción terminada devuelve automáticamente el material al stock y deja
  el registro de la producción anulada con su motivo.
- **Eliminar** solo está permitido para producciones no terminadas.

Si ocurre un error durante la anulación, el sistema intenta restaurar el consumo para no dejar
el inventario descuadrado.

---

## 6. Ajustes de inventario

Usa **Ajustar stock** cuando el conteo físico no coincide con el sistema:

- `Sumar al stock`: sobrante o corrección al alza.
- `Restar del stock`: faltante o merma no registrada.

Siempre escribe un motivo (por ejemplo, “conteo físico de diciembre”). No se permite dejar
stock negativo.

---

## 7. Errores frecuentes

| Mensaje / situación | Causa | Solución |
| --- | --- | --- |
| “Stock insuficiente de …” | No hay stock suficiente para el peso + merma | Registrar inventario inicial o compra en Materiales |
| El costo del metal sale `0` | El material no tiene precio ni costo promedio | Cargar inventario inicial o una compra |
| “El metal … no existe en el catálogo” | El nombre del metal de la producción no coincide | Revisar el catálogo o corregir el nombre |
| “El ajuste dejaría stock negativo” | Intentas restar más de lo disponible | Verificar el conteo o registrar un ingreso |
| Errores de columnas/tablas inexistentes | La migración no se aplicó en esa base | Ejecutar `scripts/apply_materiales_v2.mjs` contra la base correspondiente |

---

## 8. Orden recomendado para empezar

1. Revisar el **Catálogo** y confirmar que estén los metales que usas.
2. Registrar el **inventario inicial** de cada metal (puede ser en varias fechas).
3. Registrar las **compras** nuevas con su precio por 100 g.
4. Verificar en **Stock** que el promedio y el valor sean correctos.
5. Empezar a terminar producciones; el stock se descontará solo.
6. Revisar el **Reporte** para controlar consumo y merma del mes.

---

## 9. Notas técnicas

- Base de datos: tablas `materiales`, `materiales_movimientos` y `produccion_materiales`.
- Migración: `scripts/materiales_produccion_v2.sql` (ejecutable con `scripts/apply_materiales_v2.mjs`).
- El campo antiguo `precio_gramo` se mantiene por compatibilidad, pero la fuente de costo es
  `costo_promedio_100g`.
- El histórico antiguo de `materiales_compras` / `materiales_items` queda archivado y no se
  usa en el flujo nuevo.
