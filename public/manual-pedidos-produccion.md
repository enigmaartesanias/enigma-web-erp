# Manual básico: Pedidos y Producción

Guía corta para entender cómo trabaja el módulo de **Producción** junto con **Pedidos**, cómo se calculan los costos reales y cómo se lee la utilidad de cada pieza.

---

## 1. Idea general

Un pedido es lo que el cliente compra. Una producción es lo que tú fabricas para cumplirlo (o para stock).

```
PEDIDO (cliente, producto, precio)
   │
   ├──> PRODUCCIÓN DE PEDIDO (una por cada línea/modelo)
   │        │
   │        ├── Terminar: registrar costos reales
   │        ├── Descontar metal del stock (Materiales)
   │        └── Ver precio real, costo, utilidad y distribución
   │
   └──> Entrega / cobro al cliente

PRODUCCIÓN DE STOCK (sin pedido)
   │
   ├── Terminar: registrar costos reales
   └── Ingresa automáticamente al inventario (precio se fija en Inventario)
```

Regla simple: **el precio de venta viene del pedido; el costo viene de producción; el envío no entra en la utilidad del producto.**

---

## 2. Qué guarda un pedido

En **Pedidos** se registra:

- cliente y fecha,
- productos (líneas de `detalles_pedido`),
- **precio unitario** de cada producto y cantidad,
- precio total del pedido.

El precio del producto es la base para calcular la venta real de producción. El **envío cobrado** al cliente es aparte: entra y sale para el courier, no es parte de la utilidad de la pieza. El envío que asumes tú tampoco se incluye en el costo de fabricar.

---

## 3. Iniciar producción desde un pedido

1. En **Inventario Home** aparecen los **pedidos pendientes**.
2. Elige el pedido y confirma **Iniciar Producción**. Se abre `/produccion` con el pedido seleccionado.
3. También puedes ir a **Producción**, elegir tipo **PEDIDO** y seleccionar el producto exacto del pedido.
4. El sistema carga automáticamente:
   - cliente y número de pedido,
   - nombre del producto,
   - metal,
   - cantidad,
   - **precio unitario real del pedido** (se guarda con la producción y ya no se edita en el modal).
5. Guarda la producción. Nace en estado **En proceso**.

Importante:

- Se crea **una producción por cada línea/modelo** del pedido.
- Si un pedido tiene dos pulseras con distinto modelo o distinto costo, se separan en dos producciones.
- El selector de pendientes oculta las líneas que ya tienen una producción activa (no anulada).
- Cada producción de pedido guarda su línea (`detalle_pedido_id`) y su precio unitario (`precio_venta_unitario`).

---

## 4. Producción para stock (sin pedido)

Cuando fabricas para vender después:

1. En **Producción** elige tipo **STOCK**.
2. Completa producto, metal, detalle, cantidad y complejidad.
3. Al terminarla, se registran los costos reales igual que en un pedido.
4. El sistema **la ingresa automáticamente al inventario** con el costo unitario real.
5. El precio de venta nace en **0**: se define después en **Inventario**.
6. En el modal de costos, el campo de precio es solo una **referencia visual** para simular; no se guarda.

---

## 5. Terminar producción: costos reales

Al marcar una producción como terminada se abre el modal **Registrar Costos**. Lo que ingresas:

| Campo | Unidad | Nota |
|---|---|---|
| Horas / pieza | Por pieza | Se multiplica por la cantidad del lote |
| Insumos (S/) | Por pieza | Piedras, cuero, resina, pigmentos, pátina, etc. |
| Precio ref. / Precio pedido | Por pieza | En PEDIDO viene bloqueado del pedido; en STOCK es referencia |
| Peso total (g) | Total del lote | Gramos de metal de todas las piezas |
| Merma | 3% o 5% | Se aplica sobre el peso del lote |

El sistema calcula en vivo:

```
costo metal        = (peso lote / 100) × costo promedio por 100 g
costo merma        = (peso lote × merma% / 100) × costo promedio
insumos lote       = insumos por pieza × cantidad
mano de obra lote  = horas por pieza × cantidad × sueldo/hora × factor complejidad
desgaste           = 15% × (costo metal + mano de obra)
costo total lote   = costo metal + insumos lote + mano de obra lote + desgaste
costo por pieza    = costo total lote / cantidad
```

- El **metal y la merma** se descuentan del stock en **Materiales**. Si no hay stock suficiente, no deja terminar.
- La **mano de obra** es tu pago como trabajador (tu sueldo), no es utilidad.
- En la base de datos los costos y las horas se guardan como **totales del lote**; el modal los muestra **por pieza**.
- La complejidad **Alta** multiplica la mano de obra por 1.5.

---

## 6. Distribución del precio

Con el precio real del pedido, el modal muestra cómo se reparte cada sol del precio:

```
Utilidad por pieza = precio de venta − costo total por pieza
Margen %           = utilidad / precio de venta × 100
```

| Pozo | Qué representa |
|---|---|
| Materiales | Metal + merma |
| Insumos | Piedras, cuero, resina, etc. |
| Tu sueldo | Mano de obra |
| Desgaste | Herramientas / indirectos de fabricación |
| Utilidad | Lo que queda libre después de cubrir todo el costo |

Estados posibles:

- **Con utilidad:** utilidad mayor a 0. Se muestra la barra y el reparto de referencia.
- **Sin utilidad:** el precio es igual al costo. Solo cubre costos y tu sueldo; no queda para ahorro ni reinversión.
- **Precio por debajo del costo:** avisa cuánto falta por pieza y por lote.

### Reparto de utilidad (solo referencia visual)

La utilidad se muestra repartida con porcentajes configurable en `constantes.js`:

- **Reinversión 50%** → comprar más material/stock.
- **Ahorro 30%** → reserva que no se toca.
- **Retiro 20%** → para ti, además de tu sueldo.

Ese reparto **no se guarda** ni crea cuentas aparte: se calcula al vuelo desde los datos reales. La utilidad es dinero disponible cuando el pedido está cobrado; un pedido con abono parcial todavía no es utilidad cobrada.

### Ejemplo (1 pieza)

- Metal: 20 g a S/ 100 por 100 g → S/ 20.00
- Merma 5%: 1 g → S/ 1.00
- Insumos: S/ 19.00
- Mano de obra: 1 h × S/ 15.00 → S/ 15.00
- Desgaste 15% de (21.00 + 15.00) → S/ 5.40
- **Costo total: S/ 60.40**
- **Precio del pedido: S/ 100.00**
- **Utilidad: S/ 39.60 (39.6%)**

Reparto de referencia de esa utilidad: reinversión S/ 19.80, ahorro S/ 11.88, retiro S/ 7.92. Cifras redondeadas.

---

## 7. Después de terminar

- **Producción de PEDIDO:** queda terminada y vinculada al pedido; el material consumido ya salió del stock. El cobro y la entrega se manejan en el flujo del pedido.
- **Producción de STOCK:** queda terminada, pasa automáticamente al inventario y se le fija precio en **Inventario**.
- **Anular:** una producción terminada se anula con motivo y el sistema devuelve el material al stock. Una producción en proceso se puede eliminar (también revierte el consumo si lo hubiera).
- **Editar:** si cambias una producción terminada, el sistema revierte el consumo y lo vuelve a registrar con el nuevo peso/merma.

---

## 8. Reglas para que los números cuadren

1. **Un modelo/línea del pedido = una producción.** No mezcles piezas de distinto costo o modelo en un solo lote si quieres ver utilidad real por producto.
2. **El precio de venta del producto sale del pedido**, sin envío. Si el pedido tiene varias líneas, cada producción usa el precio de su propia línea.
3. **Los gastos fijos del taller** (luz, internet, alquiler, servicios) no van dentro del costo de cada pieza; se registran en **Gastos** y sirven para el punto de equilibrio.
4. **El reparto 50/30/20 es visual.** No reemplaza el reporte de ventas ni crea pozos persistidos.
5. Si compras metal nuevo, registra primero el ingreso en **Materiales** para actualizar el costo promedio y el stock.
