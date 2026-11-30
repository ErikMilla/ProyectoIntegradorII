import { describe, expect, it } from 'vitest';
import { calcularVuelto, filtrarClientes, montosSugeridos, pareceDni } from './caja';

const clientes = [
  { id: 1, nombre: 'Ana', apellido: 'Torres', dni: '70000004', correo: 'ana@correo.com', telefono: '987000004' },
  { id: 2, nombre: 'Kevin', apellido: 'Clemente', dni: '72451256', correo: 'kevin@correo.com', telefono: '' },
  { id: 3, nombre: 'Erik', apellido: 'Milla', dni: '', correo: 'erik@correo.com', telefono: '999111222' },
  { id: 4, nombre: 'Ángela', apellido: 'Núñez', dni: '40000001', correo: 'angela@correo.com', telefono: null },
];

describe('filtrarClientes', () => {
  it('sin texto no sugiere a nadie', () => {
    expect(filtrarClientes(clientes, '   ')).toEqual([]);
  });

  it('busca por nombre, apellido, DNI, correo o teléfono, sin tildes', () => {
    expect(filtrarClientes(clientes, 'torres').map((c) => c.id)).toEqual([1]);
    expect(filtrarClientes(clientes, '72451256').map((c) => c.id)).toEqual([2]);
    expect(filtrarClientes(clientes, 'erik@').map((c) => c.id)).toEqual([3]);
    expect(filtrarClientes(clientes, '999111').map((c) => c.id)).toEqual([3]);
    expect(filtrarClientes(clientes, 'angela nunez').map((c) => c.id)).toEqual([4]);
  });

  it('exige todas las palabras', () => {
    expect(filtrarClientes(clientes, 'ana milla')).toEqual([]);
  });

  it('pone primero a quien empieza por el texto', () => {
    // "mil" es el inicio de Milla, pero solo está en medio de Camila.
    const conCamila = [...clientes, { id: 5, nombre: 'Camila', apellido: 'Rojas', dni: '', correo: 'camila@correo.com' }];
    expect(filtrarClientes(conCamila, 'mil').map((c) => c.id)).toEqual([3, 5]);
  });

  it('respeta el límite', () => {
    expect(filtrarClientes(clientes, 'correo', 2)).toHaveLength(2);
  });
});

describe('pareceDni', () => {
  it('8 dígitos', () => {
    expect(pareceDni('70000004')).toBe(true);
    expect(pareceDni('7000')).toBe(false);
    expect(pareceDni('ana')).toBe(false);
  });
});

describe('calcularVuelto', () => {
  it('sin monto no calcula nada', () => {
    expect(calcularVuelto(541.62, '')).toBe(null);
    expect(calcularVuelto(541.62, 'abc')).toBe(null);
  });

  it('vuelto con céntimos exactos, sin errores de coma flotante', () => {
    expect(calcularVuelto(541.62, '600')).toEqual({ vuelto: 58.38, falta: 0 });
    expect(calcularVuelto(0.3, '0.1')).toEqual({ vuelto: 0, falta: 0.2 });
    expect(calcularVuelto(541.62, '541,62')).toEqual({ vuelto: 0, falta: 0 });
  });

  it('indica cuánto falta si no alcanza', () => {
    expect(calcularVuelto(541.62, 500)).toEqual({ vuelto: 0, falta: 41.62 });
  });
});

describe('montosSugeridos', () => {
  it('exacto y billetes siguientes, sin repetir', () => {
    expect(montosSugeridos(541.62)).toEqual([541.62, 550, 600]);
    expect(montosSugeridos(37.5)).toEqual([37.5, 40, 50, 100]);
    expect(montosSugeridos(200)).toEqual([200]);
  });

  it('sin total no sugiere', () => {
    expect(montosSugeridos(0)).toEqual([]);
  });
});
