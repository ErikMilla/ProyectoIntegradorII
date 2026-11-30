/**
 * Reglas de formato para DNI, RUC y celular (Peru). Son las mismas que valida
 * el backend en ValidacionDocumentos.java; aqui sirven para avisar antes de enviar.
 */

/** Patrones para el atributo HTML `pattern` (el navegador los ancla solo). */
export const PATRON_DNI = '\\d{8}';
export const PATRON_DNI_O_RUC = '\\d{8}|\\d{11}';
export const PATRON_CELULAR = '9\\d{8}';

export const MENSAJE_DNI = 'El DNI debe tener 8 dígitos numéricos.';
export const MENSAJE_DNI_O_RUC = 'El DNI debe tener 8 dígitos o el RUC 11 dígitos, solo números.';
export const MENSAJE_CELULAR = 'El celular debe tener 9 dígitos y empezar con 9.';

export const esDni = (valor = '') => /^\d{8}$/.test(String(valor).trim());
export const esDniORuc = (valor = '') => /^(\d{8}|\d{11})$/.test(String(valor).trim());
export const esCelular = (valor = '') => /^9\d{8}$/.test(String(valor).trim());

/** Deja solo los digitos y corta al maximo permitido (para usar en onChange). */
export const soloDigitos = (valor = '', maximo = Infinity) =>
  String(valor).replace(/\D/g, '').slice(0, maximo);
