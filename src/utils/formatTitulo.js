// Unifica la presentación de títulos de productos:
// - Quita espacios sobrantes al inicio/final.
// - Si el título está todo en mayúsculas (como algunos nombres enviados del ERP),
//   lo muestra en formato Título para que no se vea más grande o distinto en el grid.
// - Si ya viene en formato mixto, lo deja tal cual.
const CONECTORES = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'en', 'con', 'para', 'por', 'al', 'a']);

export const formatearTitulo = (titulo) => {
    const limpio = String(titulo || '').replace(/\s+/g, ' ').trim();
    if (!limpio) return '';

    const tieneMayusculas = /[A-ZÁÉÍÓÚÜÑ]/.test(limpio);
    const tieneMinusculas = /[a-záéíóúüñ]/.test(limpio);
    if (!tieneMayusculas || tieneMinusculas) return limpio;

    return limpio
        .toLocaleLowerCase('es-PE')
        .split(' ')
        .map((palabra, index) => {
            if (index > 0 && CONECTORES.has(palabra)) return palabra;
            return palabra.replace(/(^|[/-])([a-záéíóúüñ])/g, (match, sep, letra) => `${sep}${letra.toLocaleUpperCase('es-PE')}`);
        })
        .join(' ');
};
