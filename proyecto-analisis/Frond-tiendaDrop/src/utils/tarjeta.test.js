import { describe, expect, it } from 'vitest';
import {
  enmascarar, errorCvv, errorNumero, errorVencimiento, formatearNumero, marcaTarjeta, pasaLuhn,
} from './tarjeta';

describe('tarjeta', () => {
  it('detecta la marca por los primeros dígitos', () => {
    expect(marcaTarjeta('4111').id).toBe('visa');
    expect(marcaTarjeta('5500').id).toBe('mastercard');
    expect(marcaTarjeta('3782').id).toBe('amex');
    expect(marcaTarjeta('9999').id).toBe('generica');
  });

  it('agrupa los dígitos según la marca', () => {
    expect(formatearNumero('4111111111111111')).toBe('4111 1111 1111 1111');
    expect(formatearNumero('378282246310005')).toBe('3782 822463 10005');
    expect(formatearNumero('41a11')).toBe('4111');
  });

  it('valida el número con Luhn y la longitud de la marca', () => {
    expect(pasaLuhn('4111 1111 1111 1111')).toBe(true);
    expect(pasaLuhn('4111 1111 1111 1112')).toBe(false);
    expect(errorNumero('4111 1111 1111 1111')).toBeNull();
    expect(errorNumero('4111 1111')).toMatch(/16 dígitos/);
  });

  it('rechaza tarjetas vencidas o con fecha mal escrita', () => {
    const hoy = new Date(2026, 10, 30);
    expect(errorVencimiento('11/26', hoy)).toBeNull();
    expect(errorVencimiento('10/26', hoy)).toBe('La tarjeta está vencida.');
    expect(errorVencimiento('13/30', hoy)).toMatch(/MM\/AA/);
  });

  it('exige 4 dígitos de CVV en Amex y 3 en el resto', () => {
    expect(errorCvv('123', '4111')).toBeNull();
    expect(errorCvv('123', '3782')).toMatch(/4 dígitos/);
  });

  it('solo muestra los últimos 4 dígitos en la vista previa', () => {
    expect(enmascarar('4111111111111234')).toBe('•••• •••• •••• 1234');
  });
});
