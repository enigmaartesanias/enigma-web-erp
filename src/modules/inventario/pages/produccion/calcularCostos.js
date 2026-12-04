import {
    SUELDO_HORA_DEFECTO,
    PORCENTAJE_INDIRECTO,
    MARGEN_PRECIO,
    MARGEN_INSUMOS,
    FACTOR_COMPLEJIDAD_ALTA
} from './constantes.js';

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
            isValid: false
        };
    }

    const cantidad = parseInt(item.cantidad) || 1;
    const metalSeleccionado = metales.find(
        m => (m.nombre || '').trim().toLowerCase() === (item.metal || '').trim().toLowerCase()
    );
    const precioGramo = metalSeleccionado ? (parseFloat(metalSeleccionado.precio_gramo) || 0) : 0;
    const peso = parseFloat(formCostos.peso_material_gramos) || 0;
    const horas = parseFloat(formCostos.horas_trabajo_real) || 0;
    const sueldoHora = parseFloat(formCostos.sueldo_hora_objetivo) || SUELDO_HORA_DEFECTO;
    const insumosExtra = parseFloat(formCostos.costo_insumos_extra) || 0;

    const complejidadVal = item.complejidad || 'Normal';
    const factorComplejidad = (complejidadVal === 'Alta' || complejidadVal === 'Compleja')
        ? FACTOR_COMPLEJIDAD_ALTA
        : 1.0;

    const costoMetal = peso * precioGramo;
    const costoManoObra = horas * sueldoHora * factorComplejidad;
    const costoDesgaste = (costoMetal + costoManoObra) * PORCENTAJE_INDIRECTO;
    const costoTotalCalculado = costoMetal + costoManoObra + costoDesgaste + insumosExtra;
    const costoUnitarioCalculado = cantidad > 0 ? (costoTotalCalculado / cantidad) : 0;
    const precioSugeridoUnitario = cantidad > 0
        ? ((((costoMetal + costoManoObra + costoDesgaste) * MARGEN_PRECIO) + (insumosExtra * MARGEN_INSUMOS)) / cantidad)
        : 0;

    const isValid = horas > 0 && costoUnitarioCalculado > 0;

    return {
        costoMetal,
        costoManoObra,
        costoDesgaste,
        insumosExtra,
        costoTotalCalculado,
        costoUnitarioCalculado,
        precioSugeridoUnitario,
        precioGramo,
        isValid
    };
};
