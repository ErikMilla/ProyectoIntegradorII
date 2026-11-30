import { describe, expect, it } from 'vitest';
import {
  UMBRAL_STOCK_BAJO, esStockBajo, filtrarProductos, marcasDe, ordenarProductos, paginar, resumenTallas, stockTotal,
} from './inventario';

const nike = { id: 1, nombre: 'Nike' };
const adidas = { id: 2, nombre: 'Adidas' };
const urbano = { id: 1, nombre: 'Urbano' };
const running = { id: 2, nombre: 'Running' };
const productos = [
  {
    id: 10, nombre: 'Nike Air Force 1 07', modelo: 'AF1-07-WHT', prcio_venta: 459, categoria_id: urbano,
    variantes: [
      { talla: 40, stock: 9, marca: nike, color: 'Blanco' },
      { talla: 39, stock: 5, marca: nike, color: 'Blanco' },
      { talla: 41, stock: 0, marca: nike, color: 'Blanco' },
    ],
  },
  {
    id: 11, nombre: 'Adidas Samba OG', modelo: 'SMB-OG-WHT', prcio_venta: 399, categoria_id: urbano,
    variantes: [{ talla: 42, stock: 20, marca: adidas, color: 'Blanco/Negro' }],
  },
  {
    id: 12, nombre: 'Nike Pegasus 41', modelo: 'PEG-41', prcio_venta: 520, categoria_id: running,
    variantes: [{ talla: 42.5, stock: 3, marca: nike, color: 'Azul' }, { talla: 43, stock: 12, marca: nike, color: 'Azul' }],
  },
];
const ids = (lista) => lista.map((p) => p.id);

describe('listado de inventario', () => {
  it('suma el stock y lista las marcas sin repetir', () => {
    expect(stockTotal(productos[0])).toBe(14);
    expect(marcasDe(productos[0])).toEqual(['Nike']);
  });

  it('filtra por texto (nombre, modelo, marca, categoría o color) sin tildes', () => {
    expect(ids(filtrarProductos(productos, { texto: 'samba' }))).toEqual([11]);
    expect(ids(filtrarProductos(productos, { texto: 'peg-41' }))).toEqual([12]);
    expect(ids(filtrarProductos(productos, { texto: 'nike azul' }))).toEqual([12]);
    expect(ids(filtrarProductos(productos, { texto: 'URBANO' }))).toEqual([10, 11]);
  });

  it('filtra por marca, categoría y estado del stock', () => {
    expect(ids(filtrarProductos(productos, { marcaId: '2' }))).toEqual([11]);
    expect(ids(filtrarProductos(productos, { categoriaId: 2 }))).toEqual([12]);
    expect(ids(filtrarProductos(productos, { estado: 'bajo' }))).toEqual([10, 12]);
    expect(ids(filtrarProductos(productos, { estado: 'agotado' }))).toEqual([10]);
    expect(ids(filtrarProductos(productos, { marcaId: '1', estado: 'agotado', texto: 'air' }))).toEqual([10]);
  });

  it('ordena por nombre, stock o precio sin modificar la lista original', () => {
    expect(ids(ordenarProductos(productos, 'nombre'))).toEqual([11, 10, 12]);
    expect(ids(ordenarProductos(productos, 'stock'))).toEqual([10, 12, 11]);
    expect(ids(ordenarProductos(productos, 'precio-desc'))).toEqual([12, 10, 11]);
    expect(ids(ordenarProductos(productos, 'precio-asc'))).toEqual([11, 10, 12]);
    expect(ids(productos)).toEqual([10, 11, 12]);
  });

  it('pagina y ajusta una página fuera de rango', () => {
    const lista = Array.from({ length: 45 }, (_, i) => i);
    expect(paginar(lista, 0, 20)).toMatchObject({ pagina: 0, totalPaginas: 3, desde: 1, hasta: 20 });
    expect(paginar(lista, 2, 20)).toMatchObject({ pagina: 2, desde: 41, hasta: 45 });
    expect(paginar(lista, 9, 20).pagina).toBe(2);
    expect(paginar([], 0, 20)).toMatchObject({ elementos: [], pagina: 0, totalPaginas: 1, desde: 0, hasta: 0 });
  });

  it('resume las tallas y marca las de stock bajo, la más crítica primero', () => {
    expect(resumenTallas(productos[0])).toEqual({
      rango: '39–41 · 3 tallas',
      bajas: [{ talla: '41', stock: 0 }, { talla: '39', stock: 5 }],
    });
    expect(resumenTallas(productos[1])).toEqual({ rango: 'Talla 42', bajas: [] });
    expect(resumenTallas(productos[2]).rango).toBe('42.5–43 · 2 tallas');
  });
});

describe('criterio de stock bajo', () => {
  it('el umbral es de 5 unidades', () => {
    expect(UMBRAL_STOCK_BAJO).toBe(5);
  });

  it('considera bajo el stock igual o menor al umbral, incluido el agotado', () => {
    expect(esStockBajo(0)).toBe(true);
    expect(esStockBajo(3)).toBe(true);
    expect(esStockBajo(UMBRAL_STOCK_BAJO)).toBe(true);
  });

  it('no considera bajo el stock por encima del umbral', () => {
    expect(esStockBajo(UMBRAL_STOCK_BAJO + 1)).toBe(false);
    expect(esStockBajo(40)).toBe(false);
  });

  it('acepta cantidades que llegan como texto desde la API o formularios', () => {
    expect(esStockBajo('4')).toBe(true);
    expect(esStockBajo('12')).toBe(false);
  });

  it('un valor ausente no se marca como stock bajo', () => {
    expect(esStockBajo(undefined)).toBe(false);
  });
});
