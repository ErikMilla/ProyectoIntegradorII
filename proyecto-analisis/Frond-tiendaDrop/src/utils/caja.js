import { normalizar } from './busqueda';

/**
 * Lógica de la caja del punto de venta: buscar al cliente y calcular el vuelto.
 * Sin dependencias del DOM para poder probarla.
 */

const centimos = (valor) => Math.round(Number(valor || 0) * 100);

/**
 * Clientes que coinciden con el texto, en nombre, apellido, DNI, correo o
 * teléfono. Todas las palabras deben aparecer ("ana torres", "torres 7000").
 * Primero los que empiezan por el texto (un DNI tecleado entero va arriba).
 */
export const filtrarClientes = (clientes = [], texto = '', limite = 8) => {
  const palabras = normalizar(texto).split(' ').filter(Boolean);
  if (palabras.length === 0) return [];
  const consulta = palabras.join(' ');

  return clientes
    .map((cliente) => {
      const campos = [cliente.nombre, cliente.apellido, cliente.dni, cliente.correo, cliente.telefono]
        .map((c) => normalizar(c || ''));
      const texto = campos.join(' ');
      if (!palabras.every((p) => texto.includes(p))) return null;
      const exacto = campos.some((c) => c === consulta);
      const empieza = campos.some((c) => c.startsWith(palabras[0]));
      return { cliente, puntaje: (exacto ? 2 : 0) + (empieza ? 1 : 0) };
    })
    .filter(Boolean)
    .sort((a, b) => b.puntaje - a.puntaje
      || `${a.cliente.nombre} ${a.cliente.apellido}`.localeCompare(`${b.cliente.nombre} ${b.cliente.apellido}`, 'es'))
    .slice(0, limite)
    .map((r) => r.cliente);
};

/** Si el texto de búsqueda parece un DNI (8 dígitos), para precargar el alta. */
export const pareceDni = (texto = '') => /^\d{8}$/.test(String(texto).trim());

/**
 * Vuelto del pago en efectivo, en soles con céntimos exactos.
 * Sin monto recibido no hay vuelto que calcular (devuelve null).
 */
export const calcularVuelto = (total, recibido) => {
  if (recibido === '' || recibido === null || recibido === undefined) return null;
  const monto = Number(String(recibido).replace(',', '.'));
  if (!Number.isFinite(monto) || monto < 0) return null;
  const diferencia = centimos(monto) - centimos(total);
  return diferencia >= 0
    ? { vuelto: diferencia / 100, falta: 0 }
    : { vuelto: 0, falta: -diferencia / 100 };
};

/**
 * Montos rápidos para el efectivo: el exacto y los billetes con los que la
 * gente suele pagar (siguiente múltiplo de 10, 50, 100 y 200), sin repetir.
 */
export const montosSugeridos = (total) => {
  const exacto = centimos(total) / 100;
  if (exacto <= 0) return [];
  const redondeos = [10, 50, 100, 200].map((paso) => Math.ceil(exacto / paso) * paso);
  return [...new Set([exacto, ...redondeos])]
    .filter((monto) => monto >= exacto)
    .sort((a, b) => a - b)
    .slice(0, 4);
};
