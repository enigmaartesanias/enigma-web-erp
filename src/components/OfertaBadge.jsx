import React from 'react';
import '../styles/oferta.css';

/**
 * Destello dorado que marca una pieza con precio especial.
 * Reemplaza la etiqueta de texto ("Oferta" / "10% de descuento") en las vitrinas.
 * Es decorativo: se anuncia a lectores de pantalla como "Precio especial".
 */
const OfertaBadge = () => (
    <span
        className="of-badge"
        role="img"
        aria-label="Precio especial"
        title="Precio especial"
    >
        <svg
            className="of-badge__star"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            focusable="false"
        >
            <path
                d="M12 1.5c.9 5.7 2 7.6 10.5 10.5C14 14.9 12.9 16.8 12 22.5 11.1 16.8 10 14.9 1.5 12 10 9.1 11.1 7.2 12 1.5Z"
                fill="currentColor"
            />
            <path
                d="M19.35 2.1c.2 1.15.42 1.5 1.65 1.8-1.23.3-1.45.65-1.65 1.8-.2-1.15-.42-1.5-1.65-1.8 1.23-.3 1.45-.65 1.65-1.8Z"
                fill="currentColor"
                opacity="0.9"
            />
        </svg>
    </span>
);

export default OfertaBadge;
