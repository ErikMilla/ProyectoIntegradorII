import { describe, expect, it } from 'vitest';
import {
  COLUMNAS_VENTAS, aCsv, cierrePorMetodo, fechaISO, nombreArchivo, normalizarMetodo, periodoDeRango, rangoDePeriodo,
} from './reportes';

const hoy = new Date(2026, 10, 30, 21, 30); // 30/11/2026 9:30 p. m., hora local

describe('fechaISO', () => {
  it('usa la fecha local y no la de UTC', () => {
    expect(fechaISO(hoy)).toBe('2026-11-30');
  });
});

describe('rangoDePeriodo', () => {
  it('hoy, últimos 7 días, este mes y todo', () => {
    expect(rangoDePeriodo('hoy', hoy)).toEqual({ desde: '2026-11-30', hasta: '2026-11-30' });
    expect(rangoDePeriodo('7dias', hoy)).toEqual({ desde: '2026-11-24', hasta: '2026-11-30' });
    expect(rangoDePeriodo('mes', hoy)).toEqual({ desde: '2026-11-01', hasta: '2026-11-30' });
    expect(rangoDePeriodo('todo', hoy)).toEqual({ desde: '', hasta: '' });
  });

  it('los 7 días cruzan el cambio de mes', () => {
    expect(rangoDePeriodo('7dias', new Date(2026, 11, 3))).toEqual({ desde: '2026-11-27', hasta: '2026-12-03' });
  });

  it('reconoce el periodo de un rango y marca como personalizado el resto', () => {
    expect(periodoDeRango({ desde: '2026-11-01', hasta: '2026-11-30' }, hoy)).toBe('mes');
    expect(periodoDeRango({ desde: '', hasta: '' }, hoy)).toBe('todo');
    expect(periodoDeRango({ desde: '2026-11-02', hasta: '2026-11-02' }, hoy)).toBe('');
  });
});

describe('cierrePorMetodo', () => {
  it('agrupa los métodos del POS y de la tienda online', () => {
    const ventas = [
      { metodo_pago: 'EFECTIVO', total: 541.62 },
      { metodo_pago: 'yape', total: 123.2 },
      { metodo_pago: 'YAPE/PLIN', total: 100 },
      { metodo_pago: 'tarjeta', total: 1665.46 },
      { metodo_pago: 'EFECTIVO', total: 10.1 },
      { metodo_pago: null, total: 5 },
    ];
    expect(normalizarMetodo('yape')).toBe('YAPE/PLIN');
    expect(cierrePorMetodo(ventas)).toEqual([
      { metodo: 'TARJETA', ventas: 1, monto: 1665.46 },
      { metodo: 'EFECTIVO', ventas: 2, monto: 551.72 },
      { metodo: 'YAPE/PLIN', ventas: 2, monto: 223.2 },
      { metodo: 'SIN MÉTODO', ventas: 1, monto: 5 },
    ]);
  });

  it('sin ventas devuelve una lista vacía', () => {
    expect(cierrePorMetodo([])).toEqual([]);
  });
});

describe('aCsv', () => {
  it('agrega BOM, encabezados y escapa comas y comillas', () => {
    const csv = aCsv(
      [{ titulo: 'Cliente', valor: (f) => f.nombre }, { titulo: 'Total', valor: (f) => f.total }],
      [{ nombre: 'Torres, Ana', total: 123.2 }, { nombre: 'Dice "hola"', total: 0 }],
    );
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.slice(1).split('\r\n')).toEqual([
      'Cliente,Total',
      '"Torres, Ana",123.2',
      '"Dice ""hola""",0',
      '',
    ]);
  });
});

describe('COLUMNAS_VENTAS', () => {
  it('redondea los montos a céntimos y normaliza el método', () => {
    const venta = {
      id: 2, fecha: null, usuario: { nombre: 'Ana', apellido: 'Torres', dni: '70000004' },
      tipo_venta: 'Presencial', metodo_pago: 'yape', subtotal: 459, descuento: null, igv: 82.61999999999999, total: 541.62,
    };
    const fila = Object.fromEntries(COLUMNAS_VENTAS.map((c) => [c.titulo, c.valor(venta)]));
    expect(fila).toEqual({
      'N.º': 'F-00002', Fecha: '', Cliente: 'Ana Torres', DNI: '70000004', Canal: 'Presencial',
      'Método de pago': 'YAPE/PLIN', Subtotal: 459, Descuento: 0, IGV: 82.62, Total: 541.62,
    });
  });
});

describe('nombreArchivo', () => {
  it('incluye el rango en el nombre', () => {
    expect(nombreArchivo('ventas', { desde: '2026-11-01', hasta: '2026-11-30' })).toBe('ventas_2026-11-01_a_2026-11-30.csv');
    expect(nombreArchivo('ventas', {})).toBe('ventas_todo.csv');
  });
});
