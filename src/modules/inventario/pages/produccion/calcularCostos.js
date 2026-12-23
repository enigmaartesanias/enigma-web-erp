import {
    SUELDO_HORA_DEFECTO,
    PORCENTAJE_INDIRECTO,
    MARGEN_PRECIO,
    MARGEN_INSUMOS,
    FACTOR_COMPLEJIDAD_ALTA,
    MERMA_DEFECTO,
    REPARTO_UTILIDAD
} from './constantes.js';

const factorUnidad = (unidad) => (String(unidad || '').toLowerCase().startsWith('gramo') ? 100 : 1);
const normalizarTexto = (s) => String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();

export const calcularCostos = (item, formCostos, metales) => {
    if (!item) {
        return {
            costoMetal: 0,
            costoManoObra: 0,
            costoDesgaste: 0,
            insumosExtra: 0,
            insumosUnitario: 0,
            costoTotalCalculado: 0,
            costoTotalLote: 0,
            costoUnitarioCalculado: 0,
            precioSugeridoUnitario: 0,
            precioSugeridoLote: 0,
            horasPorPieza: 0,
            horasTotales: 0,
            precioVenta: 0,
            precioTotal: 0,
            ganancia: 0,
            gananciaTotal: 0,
            margenPct: 0,
            tarifaHoraReal: 0,
            bajoCosto: false,
            estadoUtilidad: 'sin_precio',
            repartoUtilidad: { reinversion: 0, ahorro: 0, retiro: 0 },
            precio100g: 0,
            precioGramo: 0,
            mermaPorcentaje: MERMA_DEFECTO,
            pesoConMerma: 0,
            costoBase: 0,
            costoMerma: 0,
            stockDisponible: 0,
            stockSuficiente: false,
            materialEncontrado: false,
            isValid: false
        };
    }

    const cantidad = parseInt(item.cantidad) || 1;
    const material = metales.find(
        m => normalizarTexto(m.nombre) === normalizarTexto(item.metal)
    );

    const precio100g = material
        ? (Number(material.costo_promedio_100g) > 0
            ? Number(material.costo_promedio_100g)
            : (Number(material.precio_100g) || 0))
        : 0;

    const factor = material ? factorUnidad(material.unidad) : 100;
    const peso = parseFloat(formCostos.peso_material_gramos) || 0;
    const mermaPorcentaje = formCostos.merma_porcentaje === '' || formCostos.merma_porcentaje === undefined
        ? MERMA_DEFECTO
        : (parseFloat(formCostos.merma_porcentaje) || 0);
    // Horas, insumos y precio de venta se ingresan POR PIEZA.
    // El peso se ingresa como TOTAL DEL LOTE.
    const horasPorPieza = parseFloat(formCostos.horas_trabajo_real) || 0;
    const sueldoHora = parseFloat(formCostos.sueldo_hora_objetivo) || SUELDO_HORA_DEFECTO;
    const insumosPorPieza = parseFloat(formCostos.costo_insumos_extra) || 0;
    const precioVenta = parseFloat(formCostos.precio_venta) || 0;

    const complejidadVal = item.complejidad || 'Normal';
    const factorComplejidad = (complejidadVal === 'Alta' || complejidadVal === 'Compleja')
        ? FACTOR_COMPLEJIDAD_ALTA
        : 1.0;

    const pesoConMerma = peso * (1 + mermaPorcentaje / 100);
    const costoBase = (peso / factor) * precio100g;
    const costoMerma = ((pesoConMerma - peso) / factor) * precio100g;
    const costoMetal = costoBase + costoMerma;

    const stockDisponible = material ? (Number(material.stock_actual) || 0) : 0;
    const materialEncontrado = !!material;
    const stockSuficiente = materialEncontrado
        ? pesoConMerma <= stockDisponible + 0.0001
        : false;

    const horasTotales = horasPorPieza * cantidad;
    const insumosExtra = insumosPorPieza * cantidad; // total del lote
    const insumosUnitario = cantidad > 0 ? insumosExtra / cantidad : 0;

    const costoManoObra = horasTotales * sueldoHora * factorComplejidad; // total del lote
    const costoDesgaste = (costoMetal + costoManoObra) * PORCENTAJE_INDIRECTO;
    const costoTotalCalculado = costoMetal + costoManoObra + costoDesgaste + insumosExtra; // total del lote
    const costoUnitarioCalculado = cantidad > 0 ? (costoTotalCalculado / cantidad) : 0;
    const precioSugeridoUnitario = cantidad > 0
        ? ((((costoMetal + costoManoObra + costoDesgaste) * MARGEN_PRECIO) + (insumosExtra * MARGEN_INSUMOS)) / cantidad)
        : 0;
    const precioSugeridoLote = precioSugeridoUnitario * cantidad;

    // Rentabilidad real si se ingresa el precio de venta (por pieza).
    const costoMaterialUnitario = cantidad > 0 ? costoMetal / cantidad : 0;
    const costoInsumosUnitario = insumosUnitario;
    const precioTotal = precioVenta * cantidad;
    const ganancia = precioVenta > 0 ? precioVenta - costoUnitarioCalculado : 0;
    const gananciaTotal = ganancia * cantidad;
    const margenPct = precioVenta > 0 ? (ganancia / precioVenta) * 100 : 0;
    const tarifaHoraReal = (precioVenta > 0 && horasPorPieza > 0)
        ? (precioVenta - costoMaterialUnitario - costoInsumosUnitario) / horasPorPieza
        : 0;
    const bajoCosto = precioVenta > 0 && precioVenta < costoUnitarioCalculado;

    // Estado de utilidad (tolerancia de medio céntimo por redondeo)
    let estadoUtilidad = 'sin_precio';
    if (precioVenta > 0) {
        if (precioVenta < costoUnitarioCalculado - 0.005) estadoUtilidad = 'bajo_costo';
        else if (Math.abs(precioVenta - costoUnitarioCalculado) <= 0.005) estadoUtilidad = 'sin_utilidad';
        else estadoUtilidad = 'ok';
    }

    const repartoUtilidad = estadoUtilidad === 'ok'
        ? {
            reinversion: gananciaTotal * (REPARTO_UTILIDAD.reinversion / 100),
            ahorro: gananciaTotal * (REPARTO_UTILIDAD.ahorro / 100),
            retiro: gananciaTotal * (REPARTO_UTILIDAD.retiro / 100)
        }
        : { reinversion: 0, ahorro: 0, retiro: 0 };

    const isValid = horasPorPieza > 0
        && costoUnitarioCalculado > 0
        && materialEncontrado
        && stockSuficiente;

    return {
        costoMetal,
        costoBase,
        costoMerma,
        costoManoObra,
        costoDesgaste,
        insumosExtra,
        insumosUnitario,
        costoTotalCalculado,
        costoTotalLote: costoTotalCalculado,
        costoUnitarioCalculado,
        precioSugeridoUnitario,
        precioSugeridoLote,
        horasPorPieza,
        horasTotales,
        precioVenta,
        precioTotal,
        ganancia,
        gananciaTotal,
        margenPct,
        tarifaHoraReal,
        bajoCosto,
        estadoUtilidad,
        repartoUtilidad,
        precio100g,
        precioGramo: factor > 0 ? precio100g / factor : 0,
        mermaPorcentaje,
        pesoConMerma,
        stockDisponible,
        stockSuficiente,
        materialEncontrado,
        isValid
    };
};
