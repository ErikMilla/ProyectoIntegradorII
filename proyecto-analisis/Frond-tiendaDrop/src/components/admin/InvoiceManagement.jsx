import { useCallback, useEffect, useState } from 'react';
import VentaService from '../../services/venta.service';
import { mensajeDeError } from '../../services/api';
import Icon from '../Icon';
import FiltroFechas from '../shared/FiltroFechas';
import { useAvisos } from '../shared/avisos-context';
import { COLUMNAS_VENTAS, aCsv, nombreArchivo } from '../../utils/reportes';
import { descargarTexto } from '../../utils/descarga';
import {
  PASOS_ENVIO, esPresencial, estaCancelado, estadoDe, etiquetaEstado, metodoPagoLegible,
} from '../../utils/seguimiento';
import { igvSeSumoAparte } from '../../utils/precios';

const soles = (valor) => `S/${Number(valor || 0).toFixed(2)}`;
const fecha = (valor) => (valor ? new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium' }).format(new Date(valor)) : '—');
const hora = (valor) => (valor ? new Intl.DateTimeFormat('es-PE', { timeStyle: 'short' }).format(new Date(valor)) : '');
const fechaHora = (valor) => (valor
  ? new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(valor))
  : '—');

/**
 * Facturacion: listado de comprobantes generados por cada venta.
 *
 * Anular una venta no solo borra el comprobante: el backend devuelve al
 * inventario las unidades que se habian descontado.
 */
function InvoiceManagement({ onCreateSale }) {
  const [ventas, setVentas] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [seleccionada, setSeleccionada] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState('');
  const [mostrarIgv, setMostrarIgv] = useState(true);
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [pagina, setPagina] = useState(0);
  const [totalPaginas, setTotalPaginas] = useState(0);
  const [descargando, setDescargando] = useState(false);
  const { confirmar, avisar } = useAvisos();

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const respuesta = await VentaService.buscarVentas({ page: pagina, size: 20, q: busqueda, desde: fechaDesde, hasta: fechaHasta });
      setVentas(respuesta.data?.content || []);
      setTotalPaginas(respuesta.data?.totalPages || 0);
      setMensaje('');
    } catch (error) {
      setMensaje(mensajeDeError(error, 'No se pudieron cargar las facturas. Verifica que el backend esté activo.'));
    } finally {
      setCargando(false);
    }
  }, [pagina, busqueda, fechaDesde, fechaHasta]);

  useEffect(() => {
    const espera = setTimeout(cargar, 250);
    return () => clearTimeout(espera);
  }, [cargar]);

  const visibles = ventas;

  const abrirDetalle = async (id) => {
    try {
      setSeleccionada((await VentaService.getVenta(id)).data);
    } catch (error) {
      setMensaje(mensajeDeError(error, 'No se pudo obtener el detalle de la factura.'));
    }
  };

  const anular = async (id) => {
    const numero = `F-${String(id).padStart(5, '0')}`;
    const seguro = await confirmar({
      titulo: `¿Anular la venta ${numero}?`,
      detalle: 'El comprobante deja de ser válido y las unidades vendidas vuelven al inventario. No se puede deshacer.',
      accion: 'Anular venta',
    });
    if (!seguro) return;
    try {
      await VentaService.deleteVenta(id);
      setSeleccionada(null);
      await cargar();
      avisar(`Venta ${numero} anulada. El stock se restauró.`);
    } catch (error) {
      setMensaje(mensajeDeError(error, 'No se pudo anular la venta.'));
    }
  };

  /** Descarga todas las facturas del filtro, no solo la página visible. */
  const descargar = async () => {
    setDescargando(true);
    try {
      const rango = { desde: fechaDesde, hasta: fechaHasta };
      const todas = await VentaService.buscarTodas({ q: busqueda, ...rango });
      descargarTexto(nombreArchivo('facturas', rango), aCsv(COLUMNAS_VENTAS, todas));
    } catch (error) {
      setMensaje(mensajeDeError(error, 'No se pudo preparar el archivo de facturas.'));
    } finally {
      setDescargando(false);
    }
  };

  /** Avanza o corrige el estado de envío; el cliente lo ve en Mis pedidos. */
  const cambiarEstado = async (venta, estado) => {
    const anterior = estadoDe(venta);
    if (estado === anterior) return;
    setVentas((lista) => lista.map((v) => (v.id === venta.id ? { ...v, estadoEnvio: estado } : v)));
    try {
      const { data } = await VentaService.cambiarEstadoEnvio(venta.id, estado);
      setVentas((lista) => lista.map((v) => (v.id === venta.id ? { ...v, ...data } : v)));
      const paso = PASOS_ENVIO.find((p) => p.estado === estado);
      avisar(`Pedido F-${String(venta.id).padStart(5, '0')}: ${paso.titulo.toLowerCase()}.`);
    } catch (error) {
      setVentas((lista) => lista.map((v) => (v.id === venta.id ? { ...v, estadoEnvio: anterior } : v)));
      setMensaje(mensajeDeError(error, 'No se pudo actualizar el estado del envío.'));
    }
  };

  const imprimir = async (id) => {
    await abrirDetalle(id);
    // Pequena espera para que el modal termine de pintarse antes de imprimir.
    setTimeout(() => window.print(), 200);
  };

  return (
    <section className="admin-module">
      <header className="module-header">
        <div>
          <h1>Facturas</h1>
        </div>
        <div className="module-actions">
          <button
            type="button"
            className="secondary-button"
            onClick={descargar}
            disabled={descargando || (!cargando && visibles.length === 0)}
          >
            {descargando ? 'Preparando…' : 'Descargar Excel'}
          </button>
          <button className="primary-button" onClick={onCreateSale}>+ Nueva venta</button>
        </div>
      </header>
      <div className="module-toolbar">
        <label className="admin-search">
          <Icon name="search" size={18} />
          <input
            value={busqueda}
            onChange={(evento) => { setBusqueda(evento.target.value); setPagina(0); }}
            placeholder="Buscar factura o cliente"
            aria-label="Buscar factura o cliente"
          />
        </label>
        <FiltroFechas
          rango={{ desde: fechaDesde, hasta: fechaHasta }}
          onChange={({ desde, hasta }) => { setFechaDesde(desde); setFechaHasta(hasta); setPagina(0); }}
        />
        <button
          type="button"
          className="secondary-button toggle-button"
          onClick={() => setMostrarIgv(!mostrarIgv)}
          aria-pressed={mostrarIgv}
        >
          {mostrarIgv ? 'Ocultar IGV' : 'Mostrar IGV'}
        </button>
      </div>

      {mensaje && <div className="admin-notice" role="status">{mensaje}</div>}

      <div className="data-card">
        {cargando ? (
          <div className="empty-state">Cargando facturas…</div>
        ) : visibles.length === 0 && (busqueda || fechaDesde || fechaHasta) ? (
          <div className="empty-state">
            <strong>Sin facturas con estos filtros</strong>
            <span>Prueba con otro periodo o con otra búsqueda.</span>
            <button
              className="secondary-button"
              onClick={() => { setBusqueda(''); setFechaDesde(''); setFechaHasta(''); setPagina(0); }}
            >
              Quitar filtros
            </button>
          </div>
        ) : visibles.length === 0 ? (
          <div className="empty-state">
            <strong>No hay facturas registradas</strong>
            <span>Registra una venta en Punto de venta para que aparezca aquí.</span>
            <button className="primary-button" onClick={onCreateSale}>Ir a Punto de venta</button>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="admin-table invoice-table">
              <thead>
                <tr>
                  <th>N.º</th><th>Cliente</th><th>Fecha</th><th>Envío</th><th>Método</th>
                  <th>Subtotal</th><th>Descuento</th>{mostrarIgv && <th>IGV</th>}<th>Total</th><th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((venta) => (
                  <tr key={venta.id} className={estaCancelado(venta) ? 'is-cancelled' : undefined}>
                    <td className="nowrap"><strong>F-{String(venta.id).padStart(5, '0')}</strong><small>{venta.tipo_venta || 'Online'}</small></td>
                    <td>
                      <strong>{venta.usuario?.nombre} {venta.usuario?.apellido}</strong>
                      <small>{venta.usuario?.correo}</small>
                    </td>
                    <td className="nowrap">{fecha(venta.fecha)}<small>{hora(venta.fecha)}</small></td>
                    <td>
                      {estaCancelado(venta) ? (
                        <span className="badge badge--danger">Cancelado</span>
                      ) : esPresencial(venta) ? (
                        <span className={`badge badge--${etiquetaEstado(venta).tono}`}>En tienda</span>
                      ) : (
                        <select
                          className={`shipping-select shipping-select--${etiquetaEstado(venta).tono}`}
                          value={estadoDe(venta)}
                          onChange={(evento) => cambiarEstado(venta, evento.target.value)}
                          aria-label={`Estado de envío de F-${String(venta.id).padStart(5, '0')}`}
                        >
                          {PASOS_ENVIO.map((paso) => <option key={paso.estado} value={paso.estado}>{paso.titulo}</option>)}
                        </select>
                      )}
                    </td>
                    <td><span className="status-pill">{metodoPagoLegible(venta.metodo_pago).split(' ')[0]}</span></td>
                    <td className="nowrap">{soles(venta.subtotal)}</td>
                    <td className="nowrap">{venta.descuento ? `− ${soles(venta.descuento)}` : '—'}</td>
                    {mostrarIgv && <td className="nowrap">{soles(venta.igv)}</td>}
                    <td className="nowrap"><strong>{soles(venta.total)}</strong></td>
                    <td>
                      <div className="row-actions">
                        <button onClick={() => abrirDetalle(venta.id)}>Ver</button>
                        <button onClick={() => imprimir(venta.id)}>Imprimir</button>
                        <button className="danger" onClick={() => anular(venta.id)}>Anular</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {totalPaginas > 1 && (
          <nav className="table-pagination" aria-label="Páginas de facturas">
            <button disabled={pagina === 0} onClick={() => setPagina((actual) => actual - 1)}>Anterior</button>
            <span>Página {pagina + 1} de {totalPaginas}</span>
            <button disabled={pagina + 1 >= totalPaginas} onClick={() => setPagina((actual) => actual + 1)}>Siguiente</button>
          </nav>
        )}
      </div>

      {seleccionada && (
        <div className="admin-modal-backdrop" role="presentation" onMouseDown={() => setSeleccionada(null)}>
          <article
            className="admin-modal invoice-print"
            role="dialog"
            aria-modal="true"
            aria-labelledby="invoice-title"
            onMouseDown={(evento) => evento.stopPropagation()}
          >
            <header>
              <div>
                <p>Drop Store</p>
                <h2 id="invoice-title">
                  Factura F-{String(seleccionada.venta.id).padStart(5, '0')}
                </h2>
              </div>
              <button className="icon-button" onClick={() => setSeleccionada(null)} aria-label="Cerrar">×</button>
            </header>

            <dl className="invoice-meta">
              <div>
                <dt>Cliente</dt>
                <dd>
                  {seleccionada.venta.nombreCliente
                    || `${seleccionada.venta.usuario?.nombre || ''} ${seleccionada.venta.usuario?.apellido || ''}`}
                </dd>
              </div>
              <div><dt>Fecha</dt><dd>{fechaHora(seleccionada.venta.fecha)}</dd></div>
              <div><dt>Método</dt><dd>{seleccionada.venta.metodo_pago}</dd></div>
              <div><dt>Canal</dt><dd>{seleccionada.venta.tipo_venta || 'Online'}</dd></div>
              {seleccionada.venta.direccionEnvio && (
                <div><dt>Entrega</dt><dd>{seleccionada.venta.direccionEnvio}</dd></div>
              )}
              {seleccionada.venta.telefonoCliente && (
                <div><dt>Teléfono</dt><dd>{seleccionada.venta.telefonoCliente}</dd></div>
              )}
            </dl>

            <table className="admin-table">
              <thead>
                <tr><th>Producto</th><th>Talla</th><th>Cant.</th><th>Precio</th><th>Importe</th></tr>
              </thead>
              <tbody>
                {seleccionada.items.map((item) => (
                  <tr key={item.id}>
                    <td>{item.producto}</td>
                    <td>{item.talla}</td>
                    <td>{item.cantidad}</td>
                    <td>{soles(item.precioUnitario)}</td>
                    <td>{soles(item.precioUnitario * item.cantidad)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {estaCancelado(seleccionada.venta) && (
              <p className="admin-notice invoice-cancelled">Pedido cancelado por el cliente: no cuenta en ingresos y su stock volvió al inventario.</p>
            )}

            {/* Precios con IGV incluido: el IGV se informa, no se suma (salvo ventas antiguas). */}
            <dl className="invoice-meta">
              <div><dt>Subtotal</dt><dd>{soles(seleccionada.venta.subtotal)}</dd></div>
              <div><dt>Descuento</dt><dd>− {soles(seleccionada.venta.descuento)}</dd></div>
              <div><dt>Envío</dt><dd>{soles(seleccionada.venta.costoEnvio)}</dd></div>
              {igvSeSumoAparte(seleccionada.venta) ? (
                <div><dt>IGV (18%) sumado</dt><dd>{soles(seleccionada.venta.igv)}</dd></div>
              ) : (
                <>
                  <div><dt>Valor de venta</dt><dd>{soles(Number(seleccionada.venta.total) - Number(seleccionada.venta.igv))}</dd></div>
                  <div><dt>IGV (18%) incluido</dt><dd>{soles(seleccionada.venta.igv)}</dd></div>
                </>
              )}
            </dl>

            <div className="invoice-total">
              <span>Total{igvSeSumoAparte(seleccionada.venta) ? '' : ' (IGV incluido)'}</span>
              <strong>{soles(seleccionada.venta.total)}</strong>
            </div>

            <footer>
              <button className="secondary-button" onClick={() => setSeleccionada(null)}>Cerrar</button>
              <button className="primary-button" onClick={() => window.print()}>Imprimir</button>
            </footer>
          </article>
        </div>
      )}
    </section>
  );
}

export default InvoiceManagement;
