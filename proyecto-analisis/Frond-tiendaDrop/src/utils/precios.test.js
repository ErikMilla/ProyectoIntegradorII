import { describe, expect, it } from 'vitest';
import { calcularTotales, igvIncluido, igvSeSumoAparte } from './precios';

describe('precios con IGV incluido', () => {
  it('el total no supera el precio de la zapatilla: el IGV ya está dentro', () => {
    const totales = calcularTotales({ subtotal: 899 });
    expect(totales.total).toBe(899);
    expect(totales.igv).toBe(137.14);
    expect(totales.valorVenta).toBe(761.86);
  });

  it('aplica cupón y envío sin agregar IGV encima', () => {
    const totales = calcularTotales({ subtotal: 899, descuento: 89.9, envio: 17 });
    expect(totales.total).toBe(826.1);
    expect(totales.igv).toBe(igvIncluido(826.1));
  });

  it('coincide con el backend: 200 -> IGV 30.51 y 180 -> 27.46', () => {
    expect(igvIncluido(200)).toBe(30.51);
    expect(igvIncluido(180)).toBe(27.46);
  });
});

describe('ventas antiguas', () => {
  it('detecta las que sumaron el IGV aparte', () => {
    expect(igvSeSumoAparte({ subtotal: 899, descuento: 89.9, costoEnvio: 17, igv: 145.64, total: 971.74 })).toBe(true);
    expect(igvSeSumoAparte({ subtotal: 899, descuento: 89.9, costoEnvio: 17, igv: 126.02, total: 826.1 })).toBe(false);
  });
});
