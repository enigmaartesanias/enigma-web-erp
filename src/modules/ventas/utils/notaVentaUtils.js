// Utilidades compartidas para construir los datos que muestra la Nota de Venta.

const FORMAS_PAGO = {
    billeteramovil: 'Billetera móvil',
    billetera_movil: 'Billetera móvil',
    billetera: 'Billetera móvil',
    yape: 'Yape',
    plin: 'Plin',
    efectivo: 'Efectivo',
    credito: 'Crédito',
    crédito: 'Crédito',
    transferencia: 'Transferencia',
    tarjeta: 'Tarjeta'
};

export const formatFormaPago = (formaPago) => {
    if (!formaPago) return '';
    const texto = String(formaPago).trim();
    const clave = texto
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, '');
    return FORMAS_PAGO[clave] || texto;
};

export const formatFechaNota = (value) => {
    if (!value) return '';

    if (value instanceof Date) {
        if (isNaN(value.getTime())) return '';
        const year = value.getFullYear();
        const month = String(value.getMonth() + 1).padStart(2, '0');
        const day = String(value.getDate()).padStart(2, '0');
        return `${day}/${month}/${year}`;
    }

    const texto = String(value);
    const match = texto.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
        return `${match[3]}/${match[2]}/${match[1]}`;
    }

    const date = new Date(value);
    if (isNaN(date.getTime())) return '';

    return date.toLocaleDateString('es-PE', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        timeZone: 'America/Lima'
    });
};

export const normalizarClienteNota = (cliente) => {
    if (!cliente) {
        return { nombre: 'Cliente General', telefono: '', documento: '' };
    }

    if (typeof cliente === 'string') {
        return { nombre: cliente, telefono: '', documento: '' };
    }

    return {
        nombre: cliente.nombre || cliente.cliente_nombre || 'Cliente General',
        telefono: cliente.telefono || '',
        documento: cliente.documento || cliente.cliente_documento || ''
    };
};

export const buildNotaVentaData = ({
    numeroVenta = '',
    fecha = '',
    cliente = null,
    productos = [],
    subtotal = 0,
    igv = 0,
    descuento = 0,
    total = 0,
    formaPago = '',
    esCredito = false,
    pagado = 0,
    saldoPendiente = 0,
    fechaVencimiento = '',
    esPreview = false,
    esAnulada = false
}) => ({
    numeroVenta: numeroVenta ? String(numeroVenta) : '',
    fecha: formatFechaNota(fecha),
    cliente: normalizarClienteNota(cliente),
    productos: (productos || []).map((p) => ({
        codigo: p.codigo ?? p.producto_codigo ?? '',
        nombre: p.nombre ?? p.producto_nombre ?? 'Producto',
        cantidad: Number(p.cantidad) || 0,
        precioUnitario: Number(p.precioUnitario ?? p.precio_unitario) || 0
    })),
    subtotal: Number(subtotal) || 0,
    igv: Number(igv) || 0,
    descuento: Number(descuento) || 0,
    total: Number(total) || 0,
    formaPago: formatFormaPago(formaPago),
    esCredito: Boolean(esCredito) || Number(saldoPendiente) > 0,
    pagado: Number(pagado) || 0,
    saldoPendiente: Math.max(0, Number(saldoPendiente) || 0),
    fechaVencimiento: fechaVencimiento ? formatFechaNota(fechaVencimiento) : '',
    esPreview: Boolean(esPreview),
    esAnulada: Boolean(esAnulada)
});

export const buildNotaVentaFromVenta = (venta) => {
    const total = Number(venta?.total) || 0;
    const saldoPendiente = Math.max(0, Number(venta?.saldo_pendiente) || 0);
    const esCredito = Boolean(venta?.es_credito) || saldoPendiente > 0;
    const pagado = esCredito ? Math.max(0, total - saldoPendiente) : total;

    return buildNotaVentaData({
        numeroVenta: venta?.codigo_venta,
        fecha: venta?.fecha_venta,
        cliente: {
            nombre: venta?.cliente_nombre,
            documento: venta?.cliente_documento,
            telefono: ''
        },
        productos: venta?.detalles || [],
        subtotal: venta?.subtotal,
        igv: venta?.impuesto_monto,
        descuento: venta?.descuento_monto,
        total,
        formaPago: venta?.forma_pago,
        esCredito,
        pagado,
        saldoPendiente,
        fechaVencimiento: venta?.fecha_vencimiento || '',
        esAnulada: venta?.estado === 'ANULADA'
    });
};

/** Devuelve { nombre, documento } para guardar la venta aunque el cliente llegue como texto. */
export const getClienteVentaPayload = (cliente) => {
    if (!cliente) return { nombre: null, documento: '' };
    if (typeof cliente === 'string') return { nombre: cliente, documento: '' };
    return {
        nombre: cliente.nombre || null,
        documento: cliente.documento || ''
    };
};
