import { useEffect, useMemo, useState } from 'react';
import InventoryService from '../../services/inventory.service';
import UserService from '../../services/user.service';
import VentaService from '../../services/venta.service';
import { mensajeDeError } from '../../services/api';
import { useAuth } from '../../context/auth';
import { UMBRAL_STOCK_BAJO, esStockBajo } from '../../utils/inventario';
import { escalaEje, ingresosPorDia, solesCorto } from '../../utils/dashboard';
import { esPresencial, estadoDe, etiquetaEstado, vigentes } from '../../utils/seguimiento';
import Icon from '../Icon';

const soles = (valor) => `S/ ${Number(valor || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const numeroFactura = (id) => `F-${String(id).padStart(5, '0')}`;
const diaCorto = (fecha) => new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short' }).format(fecha);
const diaLargo = (fecha) => new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long' }).format(fecha);
const saludo = () => {
  const hora = new Date().getHours();
  if (hora < 12) return 'Buenos días';
  if (hora < 19) return 'Buenas tardes';
  return 'Buenas noches';
};

/** Tarjeta de indicador: un número grande con su contexto. */
function Indicador({ icono, titulo, valor, detalle, tono = '', onClick }) {
  const Contenedor = onClick ? 'button' : 'article';
  return (
    <Contenedor className={`kpi ${tono ? `kpi--${tono}` : ''}`} onClick={onClick} type={onClick ? 'button' : undefined}>
      <span className="kpi-icon"><Icon name={icono} size={20} /></span>
      <span className="kpi-title">{titulo}</span>
      <strong className="kpi-value">{valor}</strong>
      <small className="kpi-detail">{detalle}</small>
    </Contenedor>
  );
}

/**
 * Ingresos por día (una sola serie). Cada columna se puede enfocar con el
 * teclado y muestra su valor en un tooltip; la tabla oculta da la misma
 * información a lectores de pantalla.
 */
function GraficoIngresos({ dias }) {
  const [activo, setActivo] = useState(null);
  const maximo = Math.max(...dias.map((d) => d.total));
  const { tope, valores } = escalaEje(maximo);
  const total = dias.reduce((suma, d) => suma + d.total, 0);
  const conVentas = dias.filter((d) => d.ventas > 0).length;

  return (
    <div className="data-card chart-card">
      <header className="card-heading">
        <div>
          <h2>Ingresos de los últimos {dias.length} días</h2>
          <span>{soles(total)} en {conVentas} {conVentas === 1 ? 'día con ventas' : 'días con ventas'}</span>
        </div>
      </header>
      <div className="revenue-chart" onMouseLeave={() => setActivo(null)}>
        <div className="revenue-axis" aria-hidden="true">
          {[...valores].reverse().map((valor) => (
            <span key={valor} style={{ bottom: `${(valor / tope) * 100}%` }}>{solesCorto(valor)}</span>
          ))}
        </div>
        <div className="revenue-plot">
          {valores.map((valor) => (
            <span key={valor} className="revenue-grid" style={{ bottom: `${(valor / tope) * 100}%` }} aria-hidden="true" />
          ))}
          {dias.map((dia, indice) => {
            const esHoy = indice === dias.length - 1;
            const altura = dia.total > 0 ? Math.max((dia.total / tope) * 100, 1.5) : 0;
            const etiqueta = `${diaLargo(dia.fecha)}: ${soles(dia.total)}, ${dia.ventas} ${dia.ventas === 1 ? 'venta' : 'ventas'}`;
            return (
              <div
                key={dia.fecha.toISOString()}
                className={`revenue-col${activo === indice ? ' is-active' : ''}${esHoy ? ' is-today' : ''}`}
                onMouseEnter={() => setActivo(indice)}
                onFocus={() => setActivo(indice)}
                onBlur={() => setActivo(null)}
                tabIndex={0}
                aria-label={etiqueta}
              >
                <span className="revenue-bar" style={{ height: `${altura}%` }} />
                {activo === indice && (
                  <span className={`revenue-tooltip${indice > dias.length - 4 ? ' is-left' : ''}`} role="tooltip">
                    <small>{diaLargo(dia.fecha)}</small>
                    <strong>{soles(dia.total)}</strong>
                    <small>{dia.ventas} {dia.ventas === 1 ? 'venta' : 'ventas'}</small>
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <div className="revenue-labels" aria-hidden="true">
          {dias.map((dia, indice) => (
            <span key={dia.fecha.toISOString()}>
              {indice === dias.length - 1 ? 'Hoy' : indice % 2 === 1 ? diaCorto(dia.fecha) : ''}
            </span>
          ))}
        </div>
      </div>
      <table className="visually-hidden">
        <caption>Ingresos por día</caption>
        <thead><tr><th>Día</th><th>Ingresos</th><th>Ventas</th></tr></thead>
        <tbody>
          {dias.map((dia) => (
            <tr key={dia.fecha.toISOString()}><td>{diaLargo(dia.fecha)}</td><td>{soles(dia.total)}</td><td>{dia.ventas}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Pantalla de inicio del administrador: los numeros del negocio en vivo,
 * leidos directamente de la base de datos.
 */
function DashboardOverview({ onNavigate }) {
  const { currentUser } = useAuth() || {};
  const [ventas, setVentas] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [variantes, setVariantes] = useState([]);
  const [resumen, setResumen] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      VentaService.getAllVentas(),
      UserService.getClientes(),
      InventoryService.getAllProductos(),
      VentaService.getResumenReportes(),
    ])
      .then(([resVentas, resClientes, resVariantes, resResumen]) => {
        setVentas(resVentas.data || []);
        setClientes(resClientes.data || []);
        setVariantes(resVariantes.data || []);
        setResumen(resResumen.data || {});
      })
      .catch((errorPeticion) => setError(mensajeDeError(errorPeticion, 'No se pudieron cargar los indicadores.')))
      .finally(() => setCargando(false));
  }, []);

  // Los pedidos cancelados se listan, pero no cuentan como ingreso.
  const validas = useMemo(() => vigentes(ventas), [ventas]);
  const ingresos = useMemo(() => validas.reduce((suma, venta) => suma + Number(venta.total || 0), 0), [validas]);
  const dias = useMemo(() => ingresosPorDia(validas, 14), [validas]);
  const hoy = dias[dias.length - 1] || { total: 0, ventas: 0 };
  const ticketPromedio = validas.length ? ingresos / validas.length : 0;
  const unidadesEnStock = useMemo(() => variantes.reduce((suma, v) => suma + Number(v.stock || 0), 0), [variantes]);
  const stockBajo = useMemo(
    () => variantes.filter((v) => esStockBajo(v.stock)).sort((a, b) => a.stock - b.stock),
    [variantes],
  );
  const porDespachar = useMemo(
    () => validas.filter((venta) => !esPresencial(venta) && estadoDe(venta) !== 'ENTREGADO'),
    [validas],
  );
  const enCamino = porDespachar.filter((venta) => estadoDe(venta) === 'EN_CAMINO').length;
  const masVendidos = (resumen?.productosMasVendidos || []).map((p) => ({ nombre: p.nombre, unidades: Number(p.unidades || 0) }));
  const online = Number(resumen?.ventasOnline || 0);
  const presenciales = Number(resumen?.ventasPresenciales || 0);
  const totalCanales = online + presenciales || 1;
  // Margen sobre la venta neta (sin IGV ni envío), igual que la ganancia.
  const ventasNetas = Number(resumen?.ventasNetas || 0);
  const margen = ventasNetas > 0 ? Math.round((Number(resumen?.gananciaEstimada || 0) / ventasNetas) * 100) : 0;

  return (
    <section className="admin-module dashboard">
      <header className="module-header">
        <div>
          <p>{saludo()}{currentUser?.nombre ? `, ${currentUser.nombre}` : ''} · {diaLargo(new Date())}</p>
          <h1>Resumen</h1>
        </div>
        <div className="module-actions">
          <button type="button" className="secondary-button" onClick={() => onNavigate('reportes')}>Ver reportes</button>
          <button type="button" className="primary-button" onClick={() => onNavigate('pos')}>+ Nueva venta</button>
        </div>
      </header>

      {error && <div className="admin-notice" role="alert">{error}</div>}

      {cargando ? (
        <div className="dashboard-skeleton" role="status" aria-label="Cargando indicadores">
          {[0, 1, 2, 3].map((i) => <span key={i} className="skeleton" />)}
          <span className="skeleton dashboard-skeleton-wide" />
        </div>
      ) : (
        <>
          <div className="kpi-grid">
            <Indicador
              icono="wallet"
              titulo="Ingresos totales"
              valor={soles(ingresos)}
              detalle={hoy.total > 0 ? `+${soles(hoy.total)} hoy · ${validas.length} ventas` : `${validas.length} ventas · sin ventas hoy`}
              tono="dark"
            />
            <Indicador
              icono="trending"
              titulo="Ganancia estimada"
              valor={soles(resumen?.gananciaEstimada)}
              detalle={`Margen ${margen} % · ticket promedio ${soles(ticketPromedio)}`}
            />
            <Indicador
              icono="truck"
              titulo="Pedidos por despachar"
              valor={porDespachar.length}
              detalle={porDespachar.length ? `${enCamino} en camino · gestionar en Facturación` : 'Todo entregado'}
              tono={porDespachar.length ? 'info' : ''}
              onClick={() => onNavigate('facturacion')}
            />
            <Indicador
              icono="alert"
              titulo="Tallas con stock bajo"
              valor={stockBajo.length}
              detalle={`${unidadesEnStock.toLocaleString('es-PE')} unidades en ${variantes.length} tallas`}
              tono={stockBajo.length ? 'warning' : ''}
              onClick={() => onNavigate('inventario')}
            />
          </div>

          <div className="dashboard-grid">
            <GraficoIngresos dias={dias} />

            <div className="data-card">
              <header className="card-heading">
                <h2>Canales de venta</h2>
                <span>{clientes.length} clientes</span>
              </header>
              <ul className="channel-list">
                {[
                  { id: 'online', nombre: 'Tienda online', icono: 'bag', cantidad: online },
                  { id: 'tienda', nombre: 'Tienda física', icono: 'store', cantidad: presenciales },
                ].map((canal) => (
                  <li key={canal.id}>
                    <span className="channel-icon"><Icon name={canal.icono} size={18} /></span>
                    <span className="channel-info">
                      <strong>{canal.nombre}</strong>
                      <span className="channel-track"><span style={{ width: `${(canal.cantidad / totalCanales) * 100}%` }} /></span>
                    </span>
                    <span className="channel-value">
                      <strong>{canal.cantidad}</strong>
                      <small>{Math.round((canal.cantidad / totalCanales) * 100)} %</small>
                    </span>
                  </li>
                ))}
              </ul>

              <header className="card-heading card-heading--sub">
                <h2>Más vendidos</h2>
              </header>
              {masVendidos.length === 0 ? (
                <div className="empty-state empty-state--compact">
                  <strong>Aún no hay datos</strong>
                  <span>Aparecerá apenas se registre una venta.</span>
                </div>
              ) : (
                <ol className="top-products">
                  {masVendidos.map((fila, indice) => (
                    <li key={fila.nombre}>
                      <span className="top-rank">{indice + 1}</span>
                      <span className="top-info">
                        <strong title={fila.nombre}>{fila.nombre}</strong>
                        <span className="top-track"><span style={{ width: `${(fila.unidades / masVendidos[0].unidades) * 100}%` }} /></span>
                      </span>
                      <span className="top-value">{fila.unidades} u.</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div className="data-card">
              <header className="card-heading">
                <h2>Ventas recientes</h2>
                <button type="button" className="text-button" onClick={() => onNavigate('facturacion')}>Ver todas</button>
              </header>
              {ventas.length === 0 ? (
                <div className="empty-state">
                  <strong>Aún no hay ventas</strong>
                  <span>Registra la primera desde Punto de venta.</span>
                </div>
              ) : (
                <div className="table-scroll">
                  <table className="admin-table">
                    <thead>
                      <tr><th>Venta</th><th>Cliente</th><th>Estado</th><th>Fecha</th><th className="align-right">Total</th></tr>
                    </thead>
                    <tbody>
                      {ventas.slice(0, 6).map((venta) => {
                        const etiqueta = etiquetaEstado(venta);
                        const nombre = venta.nombreCliente || `${venta.usuario?.nombre || ''} ${venta.usuario?.apellido || ''}`.trim();
                        return (
                          <tr key={venta.id}>
                            <td><strong>{numeroFactura(venta.id)}</strong><small>{venta.tipo_venta || 'Online'}</small></td>
                            <td>
                              <span className="client-cell">
                                <span className="client-avatar" aria-hidden="true">{(nombre || '?').charAt(0).toUpperCase()}</span>
                                {nombre || 'Cliente'}
                              </span>
                            </td>
                            <td><span className={`badge badge--${etiqueta.tono}`}>{etiqueta.texto}</span></td>
                            <td>{new Date(venta.fecha).toLocaleDateString('es-PE')}</td>
                            <td className="align-right"><strong>{soles(venta.total)}</strong></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="data-card">
              <header className="card-heading">
                <h2>Atención de inventario</h2>
                <button type="button" className="text-button" onClick={() => onNavigate('inventario')}>Gestionar</button>
              </header>
              {stockBajo.length === 0 ? (
                <div className="empty-state empty-state--compact">
                  <strong>Sin alertas</strong>
                  <span>Ninguna talla tiene {UMBRAL_STOCK_BAJO} unidades o menos.</span>
                </div>
              ) : (
                <ul className="stock-alerts">
                  {stockBajo.slice(0, 6).map((variante) => (
                    <li key={variante.id}>
                      <span>
                        <strong>{variante.producto?.nombre}</strong>
                        <small>Talla {Number(variante.talla)}{variante.color ? ` · ${variante.color}` : ''}</small>
                      </span>
                      <span className={`stock-pill${Number(variante.stock) === 0 ? ' is-out' : ''}`}>
                        {Number(variante.stock) === 0 ? 'Agotado' : `${variante.stock} u.`}
                      </span>
                    </li>
                  ))}
                  {stockBajo.length > 6 && <li className="stock-more">y {stockBajo.length - 6} tallas más</li>}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export default DashboardOverview;
