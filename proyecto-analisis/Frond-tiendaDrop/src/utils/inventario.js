/**
 * Criterio único de "stock bajo" para todo el frontend.
 *
 * Antes este número estaba repetido en tres pantallas (Dashboard, Alertas de
 * stock y Reportes). Cambiarlo aquí cambia las tres a la vez.
 */

/** Con 5 unidades o menos se considera stock bajo (incluye agotado). */
export const UMBRAL_STOCK_BAJO = 5;

/**
 * Indica si una cantidad de unidades es stock bajo.
 * Se aplica a una talla (Dashboard, Alertas) o al total de un modelo (Reportes).
 */
export const esStockBajo = (unidades) => Number(unidades) <= UMBRAL_STOCK_BAJO;

// ---------------------------------------------------------------------------
// Listado de Inventario: filtros, orden y paginación sobre productos agrupados
// (ver agruparPorProducto). Todo ocurre en el navegador: el backend entrega el
// catálogo completo en una sola respuesta.
// ---------------------------------------------------------------------------

export const PRODUCTOS_POR_PAGINA = 20;

export const stockTotal = (producto) => producto.variantes
  .reduce((suma, v) => suma + Number(v.stock || 0), 0);

const sinTildes = (texto) => String(texto || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Marcas distintas de las tallas de un producto, en orden alfabético. */
export const marcasDe = (producto) => [...new Set(producto.variantes.map((v) => v.marca?.nombre).filter(Boolean))]
  .sort((a, b) => a.localeCompare(b, 'es'));

/**
 * filtros: { texto, marcaId, categoriaId, estado }
 *   estado 'bajo'    -> alguna talla con stock bajo (incluye agotadas)
 *   estado 'agotado' -> alguna talla sin unidades
 */
export const filtrarProductos = (productos, { texto = '', marcaId = '', categoriaId = '', estado = '' } = {}) => {
  const palabras = sinTildes(texto).split(/\s+/).filter(Boolean);
  return productos.filter((producto) => {
    if (categoriaId && String(producto.categoria_id?.id) !== String(categoriaId)) return false;
    if (marcaId && !producto.variantes.some((v) => String(v.marca?.id) === String(marcaId))) return false;
    if (estado === 'bajo' && !producto.variantes.some((v) => esStockBajo(v.stock))) return false;
    if (estado === 'agotado' && !producto.variantes.some((v) => Number(v.stock) === 0)) return false;
    if (palabras.length) {
      const pajar = sinTildes([
        producto.nombre, producto.modelo, producto.categoria_id?.nombre, ...marcasDe(producto),
        ...producto.variantes.map((v) => v.color),
      ].join(' '));
      if (!palabras.every((p) => pajar.includes(p))) return false;
    }
    return true;
  });
};

export const ORDENES = [
  { id: 'nombre', etiqueta: 'Nombre (A–Z)' },
  { id: 'stock', etiqueta: 'Menos stock primero' },
  { id: 'precio-desc', etiqueta: 'Precio (mayor a menor)' },
  { id: 'precio-asc', etiqueta: 'Precio (menor a mayor)' },
];

export const ordenarProductos = (productos, orden = 'nombre') => {
  const porNombre = (a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es');
  const precio = (p) => Number(p.prcio_venta || 0);
  const criterios = {
    nombre: porNombre,
    stock: (a, b) => stockTotal(a) - stockTotal(b) || porNombre(a, b),
    'precio-desc': (a, b) => precio(b) - precio(a) || porNombre(a, b),
    'precio-asc': (a, b) => precio(a) - precio(b) || porNombre(a, b),
  };
  return [...productos].sort(criterios[orden] || porNombre);
};

/** Página pedida (desde 0) ajustada al rango válido, con sus elementos. */
export const paginar = (lista, pagina, porPagina = PRODUCTOS_POR_PAGINA) => {
  const totalPaginas = Math.max(1, Math.ceil(lista.length / porPagina));
  const actual = Math.min(Math.max(0, pagina), totalPaginas - 1);
  const inicio = actual * porPagina;
  return {
    elementos: lista.slice(inicio, inicio + porPagina),
    pagina: actual,
    totalPaginas,
    desde: lista.length ? inicio + 1 : 0,
    hasta: Math.min(inicio + porPagina, lista.length),
  };
};

const talla = (valor) => String(Number(valor));

/**
 * Resumen de las tallas para la tabla: "38–43 · 6 tallas" y las que están en
 * stock bajo con sus unidades, de la más crítica a la menos.
 */
export const resumenTallas = (producto) => {
  const tallas = producto.variantes.map((v) => Number(v.talla)).filter(Number.isFinite).sort((a, b) => a - b);
  if (tallas.length === 0) return { rango: 'Sin tallas', bajas: [] };
  const n = tallas.length;
  const rango = n === 1
    ? `Talla ${talla(tallas[0])}`
    : `${talla(tallas[0])}–${talla(tallas[n - 1])} · ${n} tallas`;
  const bajas = producto.variantes
    .filter((v) => esStockBajo(v.stock))
    .sort((a, b) => Number(a.stock) - Number(b.stock) || Number(a.talla) - Number(b.talla))
    .map((v) => ({ talla: talla(v.talla), stock: Number(v.stock) }));
  return { rango, bajas };
};
