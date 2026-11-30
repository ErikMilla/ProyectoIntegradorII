import { useEffect, useMemo, useState } from 'react';
import InventoryService from '../../services/inventory.service';
import UserService from '../../services/user.service';
import VentaService from '../../services/venta.service';
import { agruparPorProducto } from '../../utils/productGrouping';
import { esStockBajo } from '../../utils/inventario';
import { mensajeDeError } from '../../services/api';
import {
  COLUMNAS_VENTAS, aCsv, fechaISO, nombreArchivo, periodoDeRango, rangoDePeriodo,
} from '../../utils/reportes';
import { descargarTexto } from '../../utils/descarga';
import FiltroFechas from './FiltroFechas';
import { vigentes } from '../../utils/seguimiento';
import { TASA_IGV } from '../../utils/precios';

const soles = (valor) => `S/${Number(valor || 0).toFixed(2)}`;
const fechaCorta = (valor) => (valor ? new Date(valor).toLocaleDateString('es-PE') : '—');
const stockDe = (producto) => producto.variantes.reduce((suma, v) => suma + Number(v.stock || 0), 0);
/** Margen sobre el precio sin IGV: el IGV del precio de lista no es ganancia. */
const margenDe = (producto) => {
  const costo = Number(producto.precio_compra || 0);
  const ventaNeta = Number(producto.prcio_venta || 0) / (1 + TASA_IGV);
  return ventaNeta > 0 ? ((ventaNeta - costo) / ventaNeta) * 100 : 0;
};

/**
 * Reportes para la toma de decisiones del administrador.
 *
 * Las ventas se piden al backend con el periodo elegido (por defecto, el mes
 * en curso). La ganancia estimada y los productos más vendidos vienen de un
 * resumen que el backend calcula sobre todo el historial: cuando hay un
 * periodo activo se indica para no confundirlos con cifras del periodo.
 */
function Reportes() {
  const [pestana, setPestana] = useState('ventas');
  const [rango, setRango] = useState(() => rangoDePeriodo('mes'));
  const [ventas, setVentas] = useState([]);
  const [productos, setProductos] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [cargandoVentas, setCargandoVentas] = useState(true);
  const [mensaje, setMensaje] = useState('');
  const [resumen, setResumen] = useState(null);
  const [verClientes, setVerClientes] = useState(true);

  // Catálogo, clientes y resumen: una sola vez.
  useEffect(() => {
    const cargar = async () => {
      // Cada consulta falla por separado: el almacenero no tiene permiso para
      // listar clientes y eso no debe dejar sin datos al resto del reporte.
      const [resProductos, resClientes, resResumen] = await Promise.allSettled([
        InventoryService.getAllProductos(),
        UserService.getClientes(),
        VentaService.getResumenReportes(),
      ]);

      if (resProductos.status === 'fulfilled') setProductos(agruparPorProducto(resProductos.value.data));
      if (resResumen.status === 'fulfilled') setResumen(resResumen.value.data || {});
      if (resClientes.status === 'fulfilled') {
        setClientes(resClientes.value.data || []);
      } else {
        setVerClientes(false);
      }

      const obligatoria = [resProductos, resResumen].find((r) => r.status === 'rejected');
      if (obligatoria) {
        setMensaje(mensajeDeError(obligatoria.reason, 'No se pudieron cargar los reportes.'));
      }
      setCargando(false);
    };
    cargar();
  }, []);

  // Ventas: cada vez que cambia el periodo.
  useEffect(() => {
    let vigente = true;
    setCargandoVentas(true);
    VentaService.buscarTodas(rango)
      .then((lista) => { if (vigente) setVentas(lista); })
      .catch((error) => { if (vigente) setMensaje(mensajeDeError(error, 'No se pudieron cargar las ventas del periodo.')); })
      .finally(() => { if (vigente) setCargandoVentas(false); });
    return () => { vigente = false; };
  }, [rango]);

  const conPeriodo = periodoDeRango(rango) !== 'todo';

  // Los pedidos cancelados no son ingresos.
  const validas = useMemo(() => vigentes(ventas), [ventas]);
  const ingresos = useMemo(
    () => validas.reduce((suma, venta) => suma + Number(venta.total || 0), 0),
    [validas],
  );

  /** Valor del inventario a precio de costo: lo que la tienda tiene inmovilizado. */
  const valorInventario = useMemo(
    () => productos.reduce((total, p) => total + stockDe(p) * Number(p.precio_compra || 0), 0),
    [productos],
  );

  /** Cuántos pedidos y cuánto compró cada cliente en el periodo. */
  const comprasPorCliente = useMemo(() => vigentes(ventas).reduce((acumulado, venta) => {
    const id = venta.usuario?.id;
    if (!id) return acumulado;
    const actual = acumulado[id] || { pedidos: 0, total: 0 };
    acumulado[id] = { pedidos: actual.pedidos + 1, total: actual.total + Number(venta.total || 0) };
    return acumulado;
  }, {}), [ventas]);

  const descargar = () => {
    if (pestana === 'ventas') {
      descargarTexto(nombreArchivo('ventas', rango), aCsv(COLUMNAS_VENTAS, ventas));
    } else if (pestana === 'inventario') {
      descargarTexto(`inventario_${fechaISO(new Date())}.csv`, aCsv([
        { titulo: 'Producto', valor: (p) => p.nombre },
        { titulo: 'Modelo', valor: (p) => p.modelo || '' },
        { titulo: 'Costo', valor: (p) => Number(p.precio_compra || 0) },
        { titulo: 'Precio de venta', valor: (p) => Number(p.prcio_venta || 0) },
        { titulo: 'Margen %', valor: (p) => Math.round(margenDe(p)) },
        { titulo: 'Stock', valor: stockDe },
        { titulo: 'Valor a costo', valor: (p) => Math.round(stockDe(p) * Number(p.precio_compra || 0) * 100) / 100 },
        { titulo: 'Estado', valor: (p) => (esStockBajo(stockDe(p)) ? 'Stock bajo' : 'Disponible') },
      ], productos));
    } else {
      descargarTexto(nombreArchivo('clientes', rango), aCsv([
        { titulo: 'Cliente', valor: (c) => `${c.nombre || ''} ${c.apellido || ''}`.trim() },
        { titulo: 'DNI', valor: (c) => c.dni || '' },
        { titulo: 'Correo', valor: (c) => c.correo || '' },
        { titulo: 'Teléfono', valor: (c) => c.telefono || '' },
        { titulo: 'Registro', valor: (c) => (c.fechacreacion ? fechaISO(new Date(c.fechacreacion)) : '') },
        { titulo: 'Pedidos en el periodo', valor: (c) => comprasPorCliente[c.id]?.pedidos || 0 },
        { titulo: 'Total en el periodo', valor: (c) => Math.round((comprasPorCliente[c.id]?.total || 0) * 100) / 100 },
      ], clientes));
    }
  };

  if (cargando) {
    return (
      <section className="admin-module">
        <header className="module-header"><div><h1>Reportes</h1></div></header>
        <div className="empty-state">Cargando reportes…</div>
      </section>
    );
  }

  const sinDatos = (pestana === 'ventas' && ventas.length === 0)
    || (pestana === 'inventario' && productos.length === 0)
    || (pestana === 'clientes' && clientes.length === 0);

  return (
    <section className="admin-module">
      <header className="module-header">
        <div>
          <h1>Reportes</h1>
        </div>
        <button
          type="button"
          className="secondary-button"
          onClick={descargar}
          disabled={sinDatos || (pestana !== 'inventario' && cargandoVentas)}
        >
          Descargar Excel
        </button>
      </header>

      <nav className="section-tabs" aria-label="Tipos de reporte">
        <button className={pestana === 'ventas' ? 'active' : ''} onClick={() => setPestana('ventas')}>Ventas</button>
        <button className={pestana === 'inventario' ? 'active' : ''} onClick={() => setPestana('inventario')}>Inventario</button>
        {verClientes && (
          <button className={pestana === 'clientes' ? 'active' : ''} onClick={() => setPestana('clientes')}>Clientes</button>
        )}
      </nav>

      {pestana !== 'inventario' && (
        <div className="module-toolbar">
          <FiltroFechas rango={rango} onChange={setRango} />
        </div>
      )}

      {mensaje && <div className="admin-notice" role="status">{mensaje}</div>}

      {pestana === 'ventas' && (
        <>
          <div className="dashboard-metrics">
            <article><span>Ingresos</span><strong>{soles(ingresos)}</strong><small>{validas.length} ventas en el periodo{validas.length < ventas.length ? ` · ${ventas.length - validas.length} canceladas` : ''}</small></article>
            <article>
              <span>Ganancia estimada</span>
              <strong>{soles(resumen?.gananciaEstimada)}</strong>
              <small>{conPeriodo ? 'Todo el historial · sin IGV' : 'Sin IGV, después de costo y descuentos'}</small>
            </article>
            <article>
              <span>Ticket promedio</span>
              <strong>{soles(validas.length ? ingresos / validas.length : 0)}</strong>
              <small>Por venta en el periodo</small>
            </article>
            <article>
              <span>Ventas online</span>
              <strong>{ventas.filter((v) => v.tipo_venta === 'Online').length}</strong>
              <small>{ventas.filter((v) => v.tipo_venta === 'Presencial').length} presenciales</small>
            </article>
          </div>

          <div className="data-card">
            <header className="card-heading">
              <h2>Productos más vendidos</h2>
              {conPeriodo && <span>Todo el historial</span>}
            </header>
            {(resumen?.productosMasVendidos || []).length === 0 ? (
              <div className="empty-state">Aún no hay productos vendidos.</div>
            ) : (
              <ul className="brand-chart">
                {resumen.productosMasVendidos.map((producto) => (
                  <li key={producto.productoId}>
                    <span className="brand-chart-label">{producto.nombre}</span>
                    <span className="brand-chart-track"><span className="brand-chart-bar" style={{ width: `${(Number(producto.unidades) / Number(resumen.productosMasVendidos[0].unidades)) * 100}%` }} /></span>
                    <span className="brand-chart-value">{producto.unidades} u.</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="data-card">
            {cargandoVentas ? (
              <div className="empty-state">Cargando ventas…</div>
            ) : ventas.length === 0 ? (
              conPeriodo ? (
                <div className="empty-state">
                  <strong>Sin ventas en este periodo</strong>
                  <span>Elige otro rango de fechas o revisa todo el historial.</span>
                  <button className="secondary-button" onClick={() => setRango(rangoDePeriodo('todo'))}>Ver todo</button>
                </div>
              ) : (
                <div className="empty-state"><strong>Aún no hay ventas</strong><span>Registra la primera en Punto de venta o en la tienda.</span></div>
              )
            ) : (
              <div className="table-scroll">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>N.º</th><th>Fecha</th><th>Cliente</th><th>Canal</th>
                      <th>Método</th><th>Subtotal</th><th>IGV</th><th>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ventas.map((venta) => (
                      <tr key={venta.id}>
                        <td>F-{String(venta.id).padStart(5, '0')}</td>
                        <td>{fechaCorta(venta.fecha)}</td>
                        <td>{venta.usuario ? `${venta.usuario.nombre} ${venta.usuario.apellido}` : '—'}</td>
                        <td><span className="status-pill">{venta.tipo_venta || 'Online'}</span></td>
                        <td>{venta.metodo_pago || '—'}</td>
                        <td>{soles(venta.subtotal)}</td>
                        <td>{soles(venta.igv)}</td>
                        <td><strong>{soles(venta.total)}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {pestana === 'inventario' && (
        <>
          <div className="dashboard-metrics">
            <article>
              <span>Valorización (costo)</span>
              <strong>{soles(valorInventario)}</strong>
              <small>Capital inmovilizado</small>
            </article>
            <article><span>Modelos</span><strong>{productos.length}</strong><small>Productos distintos</small></article>
            <article>
              <span>Unidades en stock</span>
              <strong>{productos.reduce((s, p) => s + stockDe(p), 0)}</strong>
              <small>Sumando todas las tallas</small>
            </article>
          </div>

          <div className="data-card">
            {productos.length === 0 ? (
              <div className="empty-state"><strong>No hay productos</strong><span>Registra el primero en Inventario.</span></div>
            ) : (
              <div className="table-scroll">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Producto</th><th>Modelo</th><th>Costo</th>
                      <th>P. venta</th><th>Margen</th><th>Stock</th><th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {productos.map((producto) => {
                      const stock = stockDe(producto);
                      return (
                        <tr key={producto.id}>
                          <td><strong>{producto.nombre}</strong></td>
                          <td>{producto.modelo || '—'}</td>
                          <td>{soles(producto.precio_compra)}</td>
                          <td>{soles(producto.prcio_venta)}</td>
                          <td>{margenDe(producto).toFixed(0)}%</td>
                          <td><strong>{stock}</strong></td>
                          <td>
                            <span className="status-pill">
                              {esStockBajo(stock) ? 'Stock bajo' : 'Disponible'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {pestana === 'clientes' && verClientes && (
        <div className="data-card">
          <header className="card-heading">
            <h2>Cartera de clientes</h2>
            <span>{clientes.length} registrados · compras {conPeriodo ? 'del periodo' : 'de todo el historial'}</span>
          </header>

          {clientes.length === 0 ? (
            <div className="empty-state"><strong>No hay clientes</strong><span>Créalos en el módulo Clientes.</span></div>
          ) : (
            <div className="table-scroll">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Cliente</th><th>DNI</th><th>Correo</th>
                    <th>Teléfono</th><th>Registro</th><th>Pedidos</th><th>Total comprado</th>
                  </tr>
                </thead>
                <tbody>
                  {clientes.map((cliente) => (
                    <tr key={cliente.id}>
                      <td><strong>{cliente.nombre} {cliente.apellido}</strong></td>
                      <td>{cliente.dni || '—'}</td>
                      <td>{cliente.correo}</td>
                      <td>{cliente.telefono || '—'}</td>
                      <td>{fechaCorta(cliente.fechacreacion)}</td>
                      <td>{comprasPorCliente[cliente.id]?.pedidos || 0}</td>
                      <td><strong>{soles(comprasPorCliente[cliente.id]?.total)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default Reportes;
