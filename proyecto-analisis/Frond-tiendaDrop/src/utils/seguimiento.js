/**
 * Seguimiento del pedido (tracking). Los estados y su orden son los mismos que
 * SeguimientoPedido.java en el backend.
 */

export const PASOS_ENVIO = [
  { estado: 'CONFIRMADO', titulo: 'Pedido confirmado', detalle: 'Recibimos tu pago y tu pedido.', campoFecha: 'fecha', icono: 'check' },
  { estado: 'PREPARANDO', titulo: 'En preparación', detalle: 'Estamos empacando tus zapatillas.', campoFecha: 'fechaPreparacion', icono: 'box' },
  { estado: 'EN_CAMINO', titulo: 'En camino', detalle: 'El courier ya tiene tu pedido.', campoFecha: 'fechaEnvio', icono: 'truck' },
  { estado: 'ENTREGADO', titulo: 'Entregado', detalle: 'Tu pedido llegó a su destino.', campoFecha: 'fechaEntrega', icono: 'mapPin' },
];

const ETIQUETAS = {
  CONFIRMADO: { texto: 'Confirmado', tono: 'ink' },
  PREPARANDO: { texto: 'En preparación', tono: 'warn' },
  EN_CAMINO: { texto: 'En camino', tono: 'info' },
  ENTREGADO: { texto: 'Entregado', tono: 'ok' },
  CANCELADO: { texto: 'Cancelado', tono: 'danger' },
};

export const esPresencial = (venta) => Boolean(venta?.tipo_venta) && venta.tipo_venta.toLowerCase() !== 'online';

/** Estado efectivo (el backend ya lo completa; esto cubre respuestas viejas). */
export const estadoDe = (venta) => {
  if (venta?.estadoEnvio && ETIQUETAS[venta.estadoEnvio]) return venta.estadoEnvio;
  return esPresencial(venta) ? 'ENTREGADO' : 'CONFIRMADO';
};

export const estaCancelado = (venta) => estadoDe(venta) === 'CANCELADO';

/** Ventas que cuentan para ingresos y reportes: las canceladas no. */
export const vigentes = (ventas = []) => ventas.filter((venta) => !estaCancelado(venta));

/**
 * El cliente puede cancelar un pedido online mientras no haya salido de la
 * tienda (confirmado o en preparación). Misma regla que el backend.
 */
export const puedeCancelarse = (venta) => !esPresencial(venta)
  && ['CONFIRMADO', 'PREPARANDO'].includes(estadoDe(venta));

/** Texto y tono (clase .badge--tono) del estado. */
export const etiquetaEstado = (venta) => {
  const base = ETIQUETAS[estadoDe(venta)];
  if (esPresencial(venta) && !estaCancelado(venta)) return { texto: 'Entregado en tienda', tono: 'ok' };
  return base;
};

/**
 * Pasos de la línea de tiempo con su situación: "hecho", "actual" o
 * "pendiente", y la fecha en que ocurrió (si ocurrió).
 */
export const lineaDeTiempo = (venta) => {
  const actual = PASOS_ENVIO.findIndex((paso) => paso.estado === estadoDe(venta));
  return PASOS_ENVIO.map((paso, indice) => ({
    ...paso,
    situacion: indice < actual ? 'hecho' : indice === actual ? 'actual' : 'pendiente',
    fechaPaso: indice <= actual ? venta?.[paso.campoFecha] || null : null,
  }));
};

/** Progreso de 0 a 1 para la barra de avance. */
export const progresoEnvio = (venta) => PASOS_ENVIO.findIndex((paso) => paso.estado === estadoDe(venta)) / (PASOS_ENVIO.length - 1);

/** Entrega estimada: 3 días hábiles después de la compra (solo informativo). */
export const entregaEstimada = (fechaCompra) => {
  if (!fechaCompra) return null;
  const fecha = new Date(fechaCompra);
  let habiles = 0;
  while (habiles < 3) {
    fecha.setDate(fecha.getDate() + 1);
    const dia = fecha.getDay();
    if (dia !== 0 && dia !== 6) habiles += 1;
  }
  return fecha;
};

const METODOS = { tarjeta: 'Tarjeta de crédito o débito', yape: 'Yape o Plin', efectivo: 'Efectivo' };

/** "tarjeta" -> "Tarjeta de crédito o débito". */
export const metodoPagoLegible = (metodo) => {
  if (!metodo) return 'Sin definir';
  return METODOS[String(metodo).toLowerCase()] || metodo.charAt(0).toUpperCase() + metodo.slice(1).toLowerCase();
};
