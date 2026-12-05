import {
    SUELDO_HORA_DEFECTO,
    PORCENTAJE_INDIRECTO,
    MARGEN_PRECIO,
    MARGEN_INSUMOS,
    FACTOR_COMPLEJIDAD_ALTA,
    MERMA_DEFECTO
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
            costoTotalCalculado: 0,
            costoUnitarioCalculado: 0,
            precioSugeridoUnitario: 0,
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
    const horas = parseFloat(formCostos.horas_trabajo_real) || 0;
    const sueldoHora = parseFloat(formCostos.sueldo_hora_objetivo) || SUELDO_HORA_DEFECTO;
    const insumosExtra = parseFloat(formCostos.costo_insumos_extra) || 0;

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

    const costoManoObra = horas * sueldoHora * factorComplejidad;
    const costoDesgaste = (costoMetal + costoManoObra) * PORCENTAJE_INDIRECTO;
    const costoTotalCalculado = costoMetal + costoManoObra + costoDesgaste + insumosExtra;
    const costoUnitarioCalculado = cantidad > 0 ? (costoTotalCalculado / cantidad) : 0;
    const precioSugeridoUnitario = cantidad > 0
        ? ((((costoMetal + costoManoObra + costoDesgaste) * MARGEN_PRECIO) + (insumosExtra * MARGEN_INSUMOS)) / cantidad)
        : 0;

    const isValid = horas > 0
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
        costoTotalCalculado,
        costoUnitarioCalculado,
        precioSugeridoUnitario,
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
