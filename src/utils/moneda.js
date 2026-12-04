export const MONEDAS = {
  PEN: { codigo: 'PEN', simbolo: 'S/', nombre: 'Soles' },
  USD: { codigo: 'USD', simbolo: '$', nombre: 'Dólares' },
};

export const tipoCambioValido = (tc) => {
  const num = Number(tc);
  return Number.isFinite(num) && num > 0;
};

export const aMostrar = (valorSoles, moneda, tipoCambio) => {
  const soles = Number(valorSoles) || 0;
  if (moneda === 'USD') {
    if (!tipoCambioValido(tipoCambio)) return 0;
    return soles / Number(tipoCambio);
  }
  return soles;
};

export const aSoles = (valorIngresado, moneda, tipoCambio) => {
  const valor = Number(valorIngresado) || 0;
  if (moneda === 'USD') {
    if (!tipoCambioValido(tipoCambio)) return 0;
    return valor * Number(tipoCambio);
  }
  return valor;
};

export const formatear = (valorSoles, moneda, tipoCambio) => {
  const config = MONEDAS[moneda] || MONEDAS.PEN;
  const monto = aMostrar(valorSoles, moneda, tipoCambio);
  return `${config.simbolo} ${monto.toFixed(2)}`;
};
