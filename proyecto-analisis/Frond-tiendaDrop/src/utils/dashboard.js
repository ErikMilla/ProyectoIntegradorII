/** Cálculos del resumen del panel. Todo con la fecha local del navegador. */

const claveDia = (fecha) => {
  const d = new Date(fecha);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Ingresos y número de ventas por día de los últimos `dias` días (incluido
 * hoy), en orden cronológico. Los días sin ventas aparecen con 0.
 */
export const ingresosPorDia = (ventas = [], dias = 14, hoy = new Date()) => {
  const porDia = new Map();
  ventas.forEach((venta) => {
    if (!venta.fecha) return;
    const clave = claveDia(venta.fecha);
    const actual = porDia.get(clave) || { total: 0, ventas: 0 };
    porDia.set(clave, { total: actual.total + Number(venta.total || 0), ventas: actual.ventas + 1 });
  });

  return Array.from({ length: dias }, (_, indice) => {
    const fecha = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - (dias - 1 - indice));
    const datos = porDia.get(claveDia(fecha)) || { total: 0, ventas: 0 };
    return { fecha, ...datos };
  });
};

/** Escala "bonita" para el eje: 0, paso, 2·paso… hasta cubrir el máximo. */
export const escalaEje = (maximo, marcas = 3) => {
  if (!maximo || maximo <= 0) return { tope: 100, valores: [0, 50, 100] };
  const bruto = maximo / marcas;
  const magnitud = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 2.5, 5, 10].map((m) => m * magnitud).find((p) => p >= bruto);
  const tope = paso * Math.ceil(maximo / paso);
  const valores = [];
  for (let v = 0; v <= tope + paso / 2; v += paso) valores.push(v);
  return { tope, valores };
};

/** "S/ 1.2 mil" para etiquetas de eje cortas. */
export const solesCorto = (valor) => {
  if (valor >= 1000) return `S/ ${(valor / 1000).toLocaleString('es-PE', { maximumFractionDigits: 1 })} mil`;
  return `S/ ${Math.round(valor)}`;
};
