import { describe, expect, it } from 'vitest';
import { escalaEje, ingresosPorDia, solesCorto } from './dashboard';

describe('dashboard', () => {
  it('agrupa los ingresos por día y rellena los días sin ventas', () => {
    const hoy = new Date(2026, 10, 30, 18);
    const ventas = [
      { fecha: new Date(2026, 10, 30, 10), total: 100 },
      { fecha: new Date(2026, 10, 30, 12), total: 50 },
      { fecha: new Date(2026, 10, 28, 9), total: 20 },
      { fecha: new Date(2026, 9, 1), total: 999 },
    ];
    const dias = ingresosPorDia(ventas, 3, hoy);
    expect(dias.map((d) => d.total)).toEqual([20, 0, 150]);
    expect(dias[2].ventas).toBe(2);
  });

  it('elige un tope de eje redondo', () => {
    expect(escalaEje(971)).toEqual({ tope: 1000, valores: [0, 500, 1000] });
    expect(escalaEje(0).tope).toBe(100);
  });

  it('abrevia montos grandes', () => {
    expect(solesCorto(1500)).toBe('S/ 1.5 mil');
    expect(solesCorto(320.4)).toBe('S/ 320');
  });
});
