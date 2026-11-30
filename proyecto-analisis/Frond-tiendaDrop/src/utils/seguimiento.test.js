import { describe, expect, it } from 'vitest';
import {
  entregaEstimada, estadoDe, etiquetaEstado, lineaDeTiempo, metodoPagoLegible, progresoEnvio, puedeCancelarse, vigentes,
} from './seguimiento';

describe('seguimiento', () => {
  it('usa el estado del backend o deduce uno para ventas antiguas', () => {
    expect(estadoDe({ estadoEnvio: 'EN_CAMINO' })).toBe('EN_CAMINO');
    expect(estadoDe({ tipo_venta: 'Online' })).toBe('CONFIRMADO');
    expect(estadoDe({ tipo_venta: 'Presencial' })).toBe('ENTREGADO');
    expect(etiquetaEstado({ tipo_venta: 'Presencial' }).texto).toBe('Entregado en tienda');
  });

  it('marca los pasos hechos, el actual y los pendientes', () => {
    const pasos = lineaDeTiempo({ estadoEnvio: 'PREPARANDO', fecha: '2026-11-30', fechaPreparacion: '2026-12-01' });
    expect(pasos.map((paso) => paso.situacion)).toEqual(['hecho', 'actual', 'pendiente', 'pendiente']);
    expect(pasos[1].fechaPaso).toBe('2026-12-01');
    expect(pasos[2].fechaPaso).toBeNull();
    expect(progresoEnvio({ estadoEnvio: 'PREPARANDO' })).toBeCloseTo(1 / 3);
  });

  it('la entrega estimada salta el fin de semana', () => {
    // Viernes 4 de diciembre de 2026 -> miércoles 9.
    const estimada = entregaEstimada(new Date(2026, 11, 4, 10));
    expect(estimada.getDate()).toBe(9);
  });

  it('muestra el método de pago con un nombre legible', () => {
    expect(metodoPagoLegible('yape')).toBe('Yape o Plin');
    expect(metodoPagoLegible('EFECTIVO')).toBe('Efectivo');
  });
});

describe('cancelación', () => {
  it('solo se cancela hasta "en preparación" y nunca una venta en tienda', () => {
    expect(puedeCancelarse({ tipo_venta: 'Online', estadoEnvio: 'CONFIRMADO' })).toBe(true);
    expect(puedeCancelarse({ tipo_venta: 'Online', estadoEnvio: 'PREPARANDO' })).toBe(true);
    expect(puedeCancelarse({ tipo_venta: 'Online', estadoEnvio: 'EN_CAMINO' })).toBe(false);
    expect(puedeCancelarse({ tipo_venta: 'Online', estadoEnvio: 'CANCELADO' })).toBe(false);
    expect(puedeCancelarse({ tipo_venta: 'Presencial' })).toBe(false);
  });

  it('las canceladas no cuentan y se etiquetan como tales', () => {
    const ventas = [{ total: 10, estadoEnvio: 'CANCELADO' }, { total: 5, estadoEnvio: 'ENTREGADO' }];
    expect(vigentes(ventas)).toHaveLength(1);
    expect(etiquetaEstado(ventas[0])).toEqual({ texto: 'Cancelado', tono: 'danger' });
  });
});
