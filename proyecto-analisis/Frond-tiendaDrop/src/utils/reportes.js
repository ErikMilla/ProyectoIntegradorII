/**
 * Utilidades de los reportes de ventas: periodos de fecha, cierre de caja y
 * exportación a CSV. Sin dependencias del DOM para poder probarlas.
 */

/** Fecha local en formato YYYY-MM-DD. No usa toISOString: eso pasa a UTC y en
 *  Lima, después de las 7 p. m., ya devolvería el día siguiente. */
export const fechaISO = (fecha) => {
  const y = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, '0');
  const d = String(fecha.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const PERIODOS = [
  { id: 'hoy', etiqueta: 'Hoy' },
  { id: '7dias', etiqueta: 'Últimos 7 días' },
  { id: 'mes', etiqueta: 'Este mes' },
  { id: 'todo', etiqueta: 'Todo' },
];

/** Rango { desde, hasta } de un periodo predefinido. 'todo' no filtra. */
export const rangoDePeriodo = (periodo, hoy = new Date()) => {
  const fin = fechaISO(hoy);
  if (periodo === 'hoy') return { desde: fin, hasta: fin };
  if (periodo === '7dias') {
    const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 6);
    return { desde: fechaISO(inicio), hasta: fin };
  }
  if (periodo === 'mes') {
    return { desde: fechaISO(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), hasta: fin };
  }
  return { desde: '', hasta: '' };
};

/** Qué periodo predefinido corresponde a un rango, o '' si es personalizado. */
export const periodoDeRango = ({ desde, hasta }, hoy = new Date()) => (
  PERIODOS.find((p) => {
    const rango = rangoDePeriodo(p.id, hoy);
    return rango.desde === desde && rango.hasta === hasta;
  })?.id || ''
);

/** El POS guarda EFECTIVO, TARJETA o YAPE/PLIN; la tienda online, tarjeta o yape. */
export const normalizarMetodo = (metodo) => {
  const valor = String(metodo || '').trim().toUpperCase();
  if (!valor) return 'SIN MÉTODO';
  if (valor.startsWith('YAPE') || valor.includes('PLIN')) return 'YAPE/PLIN';
  return valor;
};

/** Cierre de caja: cantidad y monto por método de pago, de mayor a menor monto. */
export const cierrePorMetodo = (ventas = []) => {
  const grupos = ventas.reduce((acumulado, venta) => {
    const metodo = normalizarMetodo(venta.metodo_pago);
    const actual = acumulado[metodo] || { metodo, ventas: 0, monto: 0 };
    acumulado[metodo] = { metodo, ventas: actual.ventas + 1, monto: actual.monto + Number(venta.total || 0) };
    return acumulado;
  }, {});
  return Object.values(grupos)
    .map((g) => ({ ...g, monto: Math.round(g.monto * 100) / 100 }))
    .sort((a, b) => b.monto - a.monto);
};

/** Marca de orden de bytes: sin ella Excel abre el CSV como ANSI y rompe las tildes. */
const BOM = String.fromCharCode(0xfeff);

const celda = (valor) => {
  if (valor === null || valor === undefined) return '';
  if (typeof valor === 'number') return Number.isFinite(valor) ? String(valor) : '';
  const texto = String(valor);
  return /[",\r\n]/.test(texto) || /^\s|\s$/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
};

/**
 * CSV que Excel abre directamente: BOM para que respete las tildes, coma como
 * separador y punto decimal (la configuración regional de Perú).
 * columnas: [{ titulo, valor: (fila) => ... }]
 */
export const aCsv = (columnas, filas) => {
  const lineas = [
    columnas.map((c) => celda(c.titulo)).join(','),
    ...filas.map((fila) => columnas.map((c) => celda(c.valor(fila))).join(',')),
  ];
  return `${BOM}${lineas.join('\r\n')}\r\n`;
};

/** Nombre de archivo con el rango: ventas_2026-11-01_a_2026-11-30.csv */
export const nombreArchivo = (base, { desde, hasta } = {}) => {
  if (desde && hasta) return `${base}_${desde}_a_${hasta}.csv`;
  if (desde) return `${base}_desde_${desde}.csv`;
  if (hasta) return `${base}_hasta_${hasta}.csv`;
  return `${base}_todo.csv`;
};

/** Monto redondeado a céntimos: el IGV llega como 82.61999999999999. */
export const dinero = (valor) => Math.round(Number(valor || 0) * 100) / 100;

/** Columnas comunes para exportar ventas. */
export const COLUMNAS_VENTAS = [
  { titulo: 'N.º', valor: (v) => `F-${String(v.id).padStart(5, '0')}` },
  { titulo: 'Fecha', valor: (v) => (v.fecha ? fechaHoraLocal(new Date(v.fecha)) : '') },
  { titulo: 'Cliente', valor: (v) => (v.usuario ? `${v.usuario.nombre || ''} ${v.usuario.apellido || ''}`.trim() : v.nombreCliente || '') },
  { titulo: 'DNI', valor: (v) => v.usuario?.dni || '' },
  { titulo: 'Canal', valor: (v) => v.tipo_venta || 'Online' },
  { titulo: 'Método de pago', valor: (v) => normalizarMetodo(v.metodo_pago) },
  { titulo: 'Subtotal', valor: (v) => dinero(v.subtotal) },
  { titulo: 'Descuento', valor: (v) => dinero(v.descuento) },
  { titulo: 'IGV', valor: (v) => dinero(v.igv) },
  { titulo: 'Total', valor: (v) => dinero(v.total) },
];

/** 2026-11-30 14:05 en hora local. */
export const fechaHoraLocal = (fecha) => {
  const h = String(fecha.getHours()).padStart(2, '0');
  const min = String(fecha.getMinutes()).padStart(2, '0');
  return `${fechaISO(fecha)} ${h}:${min}`;
};
