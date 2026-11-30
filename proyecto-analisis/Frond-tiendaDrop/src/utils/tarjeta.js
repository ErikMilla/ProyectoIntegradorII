/**
 * Validaciones de tarjeta para la pasarela de demostración. Nada de esto sale
 * del navegador: el pedido solo envía el método de pago, nunca los datos.
 */

const MARCAS = [
  { id: 'amex', nombre: 'American Express', patron: /^3[47]/, longitud: 15, cvv: 4, grupos: [4, 6, 5] },
  { id: 'diners', nombre: 'Diners Club', patron: /^3(0[0-5]|[68])/, longitud: 14, cvv: 3, grupos: [4, 6, 4] },
  { id: 'visa', nombre: 'Visa', patron: /^4/, longitud: 16, cvv: 3, grupos: [4, 4, 4, 4] },
  { id: 'mastercard', nombre: 'Mastercard', patron: /^(5[1-5]|2[2-7])/, longitud: 16, cvv: 3, grupos: [4, 4, 4, 4] },
];

const GENERICA = { id: 'generica', nombre: 'Tarjeta', longitud: 16, cvv: 3, grupos: [4, 4, 4, 4] };

export const soloNumeros = (valor = '') => String(valor).replace(/\D/g, '');

/** Marca según los primeros dígitos. */
export const marcaTarjeta = (numero = '') => {
  const digitos = soloNumeros(numero);
  return MARCAS.find((marca) => marca.patron.test(digitos)) || GENERICA;
};

/** "4111111111111111" -> "4111 1111 1111 1111" (Amex: 4-6-5). */
export const formatearNumero = (valor = '') => {
  const marca = marcaTarjeta(valor);
  const digitos = soloNumeros(valor).slice(0, marca.longitud);
  const partes = [];
  let inicio = 0;
  for (const largo of marca.grupos) {
    if (inicio >= digitos.length) break;
    partes.push(digitos.slice(inicio, inicio + largo));
    inicio += largo;
  }
  return partes.join(' ');
};

/** "1227" -> "12/27" */
export const formatearVencimiento = (valor = '') => {
  const digitos = soloNumeros(valor).slice(0, 4);
  return digitos.length > 2 ? `${digitos.slice(0, 2)}/${digitos.slice(2)}` : digitos;
};

/** Algoritmo de Luhn: detecta números mal digitados. */
export const pasaLuhn = (numero = '') => {
  const digitos = soloNumeros(numero);
  if (digitos.length < 12) return false;
  let suma = 0;
  for (let i = 0; i < digitos.length; i += 1) {
    let digito = Number(digitos[digitos.length - 1 - i]);
    if (i % 2 === 1) {
      digito *= 2;
      if (digito > 9) digito -= 9;
    }
    suma += digito;
  }
  return suma % 10 === 0;
};

/** null si es válida; si no, el motivo para mostrarlo al cliente. */
export const errorNumero = (numero) => {
  const marca = marcaTarjeta(numero);
  if (soloNumeros(numero).length !== marca.longitud) return `Ingresa los ${marca.longitud} dígitos de la tarjeta.`;
  if (!pasaLuhn(numero)) return 'El número de tarjeta no es válido. Revisa los dígitos.';
  return null;
};

export const errorVencimiento = (valor, hoy = new Date()) => {
  const coincide = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(valor || '');
  if (!coincide) return 'Usa el formato MM/AA, por ejemplo 08/28.';
  const mes = Number(coincide[1]);
  const anio = 2000 + Number(coincide[2]);
  // La tarjeta vale hasta el último día del mes indicado.
  if (anio < hoy.getFullYear() || (anio === hoy.getFullYear() && mes < hoy.getMonth() + 1)) {
    return 'La tarjeta está vencida.';
  }
  return null;
};

export const errorCvv = (cvv, numero) => {
  const largo = marcaTarjeta(numero).cvv;
  return soloNumeros(cvv).length === largo ? null : `El código de seguridad tiene ${largo} dígitos.`;
};

/** "4111 1111 1111 1111" -> "•••• •••• •••• 1111" para la vista previa. */
export const enmascarar = (numero = '') => {
  const formateado = formatearNumero(numero);
  if (!formateado) return '•••• •••• •••• ••••';
  const digitos = soloNumeros(numero);
  return formateado.replace(/\d/g, (digito, indice) => {
    const posicion = formateado.slice(0, indice + 1).replace(/\D/g, '').length;
    return posicion > digitos.length - 4 ? digito : '•';
  });
};
