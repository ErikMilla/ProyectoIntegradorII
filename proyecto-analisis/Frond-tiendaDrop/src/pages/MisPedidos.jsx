import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/auth';
import VentaService from '../services/venta.service';
import { mensajeDeError, resolverUrlImagen } from '../services/api';
import { numeroPedido, soles, talla } from '../utils/formato';
import {
  entregaEstimada, esPresencial, estaCancelado, estadoDe, etiquetaEstado, lineaDeTiempo, metodoPagoLegible,
  progresoEnvio, puedeCancelarse,
} from '../utils/seguimiento';
import { igvSeSumoAparte } from '../utils/precios';
import Icon from '../components/Icon';
import '../css/MisPedidos.css';

const fechaLarga = (valor) => (valor
  ? new Intl.DateTimeFormat('es-PE', { dateStyle: 'long' }).format(new Date(valor))
  : '—');
const fechaCorta = (valor) => new Intl.DateTimeFormat('es-PE', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(valor));
const fechaHora = (valor) => new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(valor));

const FILTROS = [
  { id: 'todos', texto: 'Todos' },
  { id: 'curso', texto: 'En curso' },
  { id: 'entregados', texto: 'Entregados' },
  { id: 'cancelados', texto: 'Cancelados' },
];

/** Línea de tiempo del envío. */
function Seguimiento({ venta }) {
  if (estaCancelado(venta)) {
    return (
      <div className="tracking tracking--cancelled">
        <Icon name="close" size={22} />
        <p>
          <strong>Pedido cancelado</strong>
          {venta.fechaCancelacion ? `El ${fechaLarga(venta.fechaCancelacion)}. ` : ''}
          No se enviará. El reembolso se hace al mismo medio de pago.
        </p>
      </div>
    );
  }
  if (esPresencial(venta)) {
    return (
      <div className="tracking tracking--store">
        <Icon name="store" size={22} />
        <p><strong>Compra en tienda</strong> Te llevaste tu pedido el {fechaLarga(venta.fecha)}.</p>
      </div>
    );
  }

  const pasos = lineaDeTiempo(venta);
  return (
    <ol className="tracking" aria-label="Seguimiento del envío">
      {pasos.map((paso) => (
        <li key={paso.estado} className={`tracking-step is-${paso.situacion}`} aria-current={paso.situacion === 'actual' ? 'step' : undefined}>
          <span className="tracking-dot"><Icon name={paso.situacion === 'pendiente' ? paso.icono : 'check'} size={16} strokeWidth={2.25} /></span>
          <div>
            <strong>{paso.titulo}</strong>
            <span>{paso.situacion === 'pendiente' ? 'Pendiente' : paso.detalle}</span>
            {paso.fechaPaso && <time dateTime={new Date(paso.fechaPaso).toISOString()}>{fechaHora(paso.fechaPaso)}</time>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Detalle completo de un pedido: productos, envío, pago y totales. */
function DetallePedido({ venta, items }) {
  const unidades = items.reduce((suma, item) => suma + Number(item.cantidad || 0), 0);
  return (
    <div className="order-detail">
      <section className="order-block order-block--items" aria-label="Productos del pedido">
        <h3>Productos <small>{unidades} {unidades === 1 ? 'unidad' : 'unidades'}</small></h3>
        <ul className="order-items">
          {items.map((item) => (
            <li key={item.id}>
              <span className="order-item-media">
                {item.foto ? <img src={resolverUrlImagen(item.foto)} alt="" loading="lazy" /> : <Icon name="bag" size={22} />}
              </span>
              <span className="order-item-info">
                {item.marca && <small>{item.marca}</small>}
                <strong>{item.producto}</strong>
                <span>
                  Talla {talla(item.talla)}
                  {item.color && <> · {item.color}</>}
                  {' · '}{item.cantidad} × {soles(item.precioUnitario)}
                </span>
              </span>
              <span className="order-item-total">{soles(item.precioUnitario * item.cantidad)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="order-block" aria-label="Seguimiento">
        <h3>Seguimiento</h3>
        <Seguimiento venta={venta} />
      </section>

      <section className="order-block order-block--info">
        <div>
          <h3>Entrega</h3>
          <p className="order-info-line"><Icon name="mapPin" size={18} /> {venta.direccionEnvio || 'Sin dirección registrada'}</p>
          {venta.nombreCliente && <p className="order-info-line"><Icon name="user" size={18} /> {venta.nombreCliente}</p>}
          {venta.telefonoCliente && <p className="order-info-line"><Icon name="phone" size={18} /> {venta.telefonoCliente}</p>}
        </div>
        <div>
          <h3>Pago</h3>
          <p className="order-info-line"><Icon name={String(venta.metodo_pago).toLowerCase() === 'yape' ? 'phone' : 'card'} size={18} /> {metodoPagoLegible(venta.metodo_pago)}</p>
          <p className="order-info-line"><Icon name="check" size={18} /> Pagado el {fechaLarga(venta.fecha)}</p>
        </div>
      </section>

      <section className="order-block order-block--totals" aria-label="Resumen del pago">
        <h3>Resumen</h3>
        <dl className="order-totals">
          <div><dt>Subtotal</dt><dd>{soles(venta.subtotal)}</dd></div>
          {Number(venta.descuento) > 0 && (
            <div className="is-discount">
              <dt>Descuento{venta.codigoDescuento ? ` (${venta.codigoDescuento})` : ''}</dt>
              <dd>−{soles(venta.descuento)}</dd>
            </div>
          )}
          <div><dt>Envío</dt><dd>{Number(venta.costoEnvio) > 0 ? soles(venta.costoEnvio) : 'Gratis'}</dd></div>
          {igvSeSumoAparte(venta) && <div><dt>IGV (18 %)</dt><dd>{soles(venta.igv)}</dd></div>}
          <div className="order-totals-grand">
            <dt>{estaCancelado(venta) ? 'Total (cancelado)' : 'Total pagado'}</dt>
            <dd>{soles(venta.total)}</dd>
          </div>
          {!igvSeSumoAparte(venta) && <div className="igv-note"><dt>Incluye IGV (18 %)</dt><dd>{soles(venta.igv)}</dd></div>}
        </dl>
      </section>
    </div>
  );
}

/** Historial de compras del cliente que inició sesión, con seguimiento. */
function MisPedidos() {
  const { currentUser } = useAuth();
  const [pedidos, setPedidos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [abierto, setAbierto] = useState(null);
  const [detalles, setDetalles] = useState({});
  const [cargandoDetalle, setCargandoDetalle] = useState(null);
  const [filtro, setFiltro] = useState('todos');
  const [confirmando, setConfirmando] = useState(null);
  const [cancelando, setCancelando] = useState(null);
  const [avisoCancelacion, setAvisoCancelacion] = useState(null);

  useEffect(() => {
    if (!currentUser?.id) return;
    VentaService.getHistorial(currentUser.id)
      .then((respuesta) => {
        const lista = [...(respuesta.data || [])].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
        setPedidos(lista);
      })
      .catch((errorPeticion) => setError(mensajeDeError(errorPeticion, 'No pudimos cargar tus pedidos.')))
      .finally(() => setCargando(false));
  }, [currentUser?.id]);

  const visibles = useMemo(() => pedidos.filter((venta) => {
    const estado = estadoDe(venta);
    if (filtro === 'curso') return estado !== 'ENTREGADO' && estado !== 'CANCELADO';
    if (filtro === 'entregados') return estado === 'ENTREGADO';
    if (filtro === 'cancelados') return estado === 'CANCELADO';
    return true;
  }), [pedidos, filtro]);

  const enCurso = pedidos.filter((venta) => !['ENTREGADO', 'CANCELADO'].includes(estadoDe(venta))).length;
  const hayCancelados = pedidos.some(estaCancelado);

  /** Cancela el pedido y actualiza la tarjeta con lo que devuelve el backend. */
  const cancelar = async (venta) => {
    setCancelando(venta.id);
    setAvisoCancelacion(null);
    try {
      const { data } = await VentaService.cancelarPedido(venta.id);
      setPedidos((lista) => lista.map((v) => (v.id === venta.id ? { ...v, ...data } : v)));
      setDetalles((previo) => (previo[venta.id]?.venta
        ? { ...previo, [venta.id]: { ...previo[venta.id], venta: { ...previo[venta.id].venta, ...data } } }
        : previo));
      setAvisoCancelacion({ id: venta.id, tipo: 'ok', texto: `Cancelamos el pedido ${numeroPedido(venta.id)}.` });
    } catch (errorPeticion) {
      setAvisoCancelacion({ id: venta.id, tipo: 'error', texto: mensajeDeError(errorPeticion, 'No pudimos cancelar el pedido.') });
    } finally {
      setCancelando(null);
      setConfirmando(null);
    }
  };

  const alternar = async (ventaId) => {
    if (abierto === ventaId) {
      setAbierto(null);
      return;
    }
    setAbierto(ventaId);
    if (detalles[ventaId]) return;

    setCargandoDetalle(ventaId);
    try {
      const respuesta = await VentaService.getVenta(ventaId);
      setDetalles((previo) => ({ ...previo, [ventaId]: respuesta.data }));
    } catch {
      setDetalles((previo) => ({ ...previo, [ventaId]: { items: [] } }));
    } finally {
      setCargandoDetalle(null);
    }
  };

  return (
    <div className="container orders">
      <nav className="breadcrumb" aria-label="Ruta de navegación">
        <ol>
          <li><Link to="/">Inicio</Link></li>
          <li><span aria-current="page">Mis pedidos</span></li>
        </ol>
      </nav>

      <header className="orders-head">
        <div>
          <h1 className="page-title">Mis pedidos</h1>
          {!cargando && pedidos.length > 0 && (
            <p>
              {pedidos.length} {pedidos.length === 1 ? 'pedido' : 'pedidos'}
              {enCurso > 0 && <> · <strong>{enCurso} en curso</strong></>}
            </p>
          )}
        </div>
        {!cargando && pedidos.length > 0 && (
          <div className="orders-filters" role="group" aria-label="Filtrar pedidos">
            {FILTROS.filter((opcion) => opcion.id !== 'cancelados' || hayCancelados).map((opcion) => (
              <button
                key={opcion.id}
                type="button"
                aria-pressed={filtro === opcion.id}
                onClick={() => setFiltro(opcion.id)}
              >
                {opcion.texto}
              </button>
            ))}
          </div>
        )}
      </header>

      {cargando && (
        <div className="orders-list" aria-label="Cargando pedidos" role="status">
          {[0, 1, 2].map((i) => <div key={i} className="orders-skeleton skeleton" />)}
        </div>
      )}

      {error && <p className="notice notice--error" role="alert">{error}</p>}

      {!cargando && !error && pedidos.length === 0 && (
        <div className="orders-empty">
          <Icon name="receipt" size={40} strokeWidth={1.25} />
          <h2>Aún no tienes pedidos</h2>
          <p>Cuando compres, aquí verás cada pedido con sus productos, el pago y el seguimiento del envío.</p>
          <Link to="/catalogo" className="btn btn--primary">Ver zapatillas</Link>
        </div>
      )}

      {!cargando && pedidos.length > 0 && visibles.length === 0 && (
        <p className="orders-none">No tienes pedidos en esta categoría.</p>
      )}

      {visibles.length > 0 && (
        <ul className="orders-list">
          {visibles.map((venta) => {
            const estaAbierto = abierto === venta.id;
            const etiqueta = etiquetaEstado(venta);
            const presencial = esPresencial(venta);
            const entregado = estadoDe(venta) === 'ENTREGADO';
            const cancelado = estaCancelado(venta);
            const cancelable = puedeCancelarse(venta);
            const detalle = detalles[venta.id];
            // El detalle trae la venta completa; si aún no llega se usa la del listado.
            const ventaCompleta = detalle?.venta || venta;
            return (
              <li key={venta.id} className={`order${estaAbierto ? ' is-open' : ''}${cancelado ? ' is-cancelled' : ''}`}>
                <div className="order-summary">
                  <div className="order-summary-main">
                    <span className="order-number">Pedido {numeroPedido(venta.id)}</span>
                    <span className="order-date">{fechaLarga(venta.fecha)}</span>
                  </div>
                  <span className={`badge badge--${etiqueta.tono}`}>{etiqueta.texto}</span>
                  <span className="order-total">{soles(venta.total)}</span>
                  <button
                    type="button"
                    className="btn btn--outline btn--sm order-toggle"
                    aria-expanded={estaAbierto}
                    aria-controls={`pedido-${venta.id}`}
                    onClick={() => alternar(venta.id)}
                  >
                    {estaAbierto ? 'Ocultar' : 'Ver detalle'}
                    <Icon name="chevronDown" size={18} className="order-chevron" />
                  </button>
                </div>

                {!presencial && !entregado && !cancelado && (
                  <div className="order-progress">
                    <div className="order-progress-bar" aria-hidden="true">
                      <span style={{ width: `${Math.max(progresoEnvio(venta) * 100, 6)}%` }} />
                    </div>
                    <p>
                      <Icon name="truck" size={16} />
                      Llegada estimada: <strong>{fechaCorta(entregaEstimada(venta.fecha))}</strong>
                    </p>
                  </div>
                )}

                {avisoCancelacion?.id === venta.id && (
                  <p className={`notice notice--${avisoCancelacion.tipo} order-notice`} role="status">{avisoCancelacion.texto}</p>
                )}

                {cancelable && (
                  confirmando === venta.id ? (
                    <div className="order-cancel-confirm" role="alertdialog" aria-labelledby={`cancelar-${venta.id}`}>
                      <div>
                        <strong id={`cancelar-${venta.id}`}>¿Cancelar el pedido {numeroPedido(venta.id)}?</strong>
                        <span>No se enviará y no podrás deshacerlo. El reembolso de {soles(venta.total)} va al mismo medio de pago.</span>
                      </div>
                      <div className="order-cancel-actions">
                        <button type="button" className="btn btn--outline btn--sm" onClick={() => setConfirmando(null)} disabled={cancelando === venta.id}>
                          Mantener pedido
                        </button>
                        <button type="button" className="btn btn--red btn--sm" onClick={() => cancelar(venta)} disabled={cancelando === venta.id}>
                          {cancelando === venta.id ? 'Cancelando…' : 'Sí, cancelar'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="order-cancel-row">
                      <span>Puedes cancelarlo mientras no salga de la tienda.</span>
                      <button type="button" className="order-cancel-link" onClick={() => { setConfirmando(venta.id); setAvisoCancelacion(null); }}>
                        Cancelar pedido
                      </button>
                    </div>
                  )
                )}

                {estaAbierto && (
                  <div id={`pedido-${venta.id}`}>
                    {cargandoDetalle === venta.id && <div className="order-loading skeleton" role="status" aria-label="Cargando detalle" />}
                    {detalle && detalle.items?.length > 0 && <DetallePedido venta={ventaCompleta} items={detalle.items} />}
                    {detalle && !detalle.items?.length && (
                      <p className="order-muted">No encontramos el detalle de este pedido.</p>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default MisPedidos;
