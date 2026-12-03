import React from 'react';
import { MONEDAS, tipoCambioValido } from '../utils/moneda';

const SelectorMoneda = ({ moneda = 'PEN', onMonedaChange, tipoCambio, onTipoCambioChange }) => {
  const esUSD = moneda === 'USD';
  const tcValido = tipoCambioValido(tipoCambio);

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 gap-1.5 bg-gray-100 p-1 rounded-xl border border-gray-200">
        {Object.values(MONEDAS).map((item) => {
          const activo = moneda === item.codigo;
          return (
            <button
              key={item.codigo}
              type="button"
              onClick={() => onMonedaChange(item.codigo)}
              className={`py-2 px-3 rounded-lg text-xs font-bold transition-all text-center ${
                activo
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-gray-600 hover:bg-gray-200'
              }`}
            >
              {item.simbolo} {item.nombre}
            </button>
          );
        })}
      </div>

      {esUSD && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 bg-blue-50 border border-blue-100 rounded-xl px-3 py-2">
            <label htmlFor="tipo-cambio-input" className="text-xs font-semibold text-blue-900 whitespace-nowrap">
              Tipo de cambio:
            </label>
            <input
              id="tipo-cambio-input"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              value={tipoCambio}
              onChange={(e) => onTipoCambioChange(e.target.value)}
              placeholder="3.75"
              className="w-24 h-9 bg-white rounded-lg px-2.5 text-center text-sm font-bold text-gray-900 border border-blue-200 focus:ring-2 focus:ring-blue-500 outline-none"
            />
            <span className="text-xs font-medium text-blue-800 whitespace-nowrap">S/ por USD</span>
          </div>

          {!tcValido && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2 text-xs font-semibold">
              Ingresa un tipo de cambio válido mayor a 0 para cotizar en dólares.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default SelectorMoneda;
