/**
 * Totales de una compra. Los precios del catálogo YA incluyen el IGV (18 %),
 * así que el IGV no se suma: solo se informa qué parte del total es impuesto.
 * Es el mismo cálculo que VentaServiceImpl en el backend.
 */

export const TASA_IGV = 0.18;

const redondear = (monto) => Math.round(monto * 100) / 100;

/** Parte de un monto con IGV incluido que corresponde al impuesto. */
export const igvIncluido = (montoConIgv) => redondear(montoConIgv - montoConIgv / (1 + TASA_IGV));

/**
 * { subtotal: 899, descuento: 89.9, envio: 17 } ->
 * { subtotal: 899, descuento: 89.9, envio: 17, total: 826.1, igv: 126.02, valorVenta: 700.08 }
 */
export const calcularTotales = ({ subtotal = 0, descuento = 0, envio = 0 } = {}) => {
  const total = redondear(subtotal - descuento + envio);
  const igv = igvIncluido(total);
  return {
    subtotal: redondear(subtotal),
    descuento: redondear(descuento),
    envio,
    total,
    igv,
    valorVenta: redondear(total - igv),
  };
};

/**
 * Ventas registradas antes de esta corrección sumaban el IGV encima del
 * precio. Para que su desglose siga cuadrando con lo que se cobró, se detecta
 * ese caso y el IGV se muestra como una línea sumada y no como "incluido".
 */
export const igvSeSumoAparte = (venta) => {
  const sinIgv = Number(venta?.subtotal || 0) - Number(venta?.descuento || 0) + Number(venta?.costoEnvio || 0);
  return Number(venta?.igv || 0) > 0 && Math.abs(Number(venta?.total || 0) - (sinIgv + Number(venta.igv))) < 0.02;
};
