import { useEffect, useMemo, useState } from 'react';
import VentaService from '../../services/venta.service';
import { mensajeDeError } from '../../services/api';
import Icon from '../Icon';
import FiltroFechas from './FiltroFechas';
import {
  COLUMNAS_VENTAS, aCsv, cierrePorMetodo, nombreArchivo, periodoDeRango, rangoDePeriodo,
} from '../../utils/reportes';
import { descargarTexto } from '../../utils/descarga';
import { vigentes } from '../../utils/seguimiento';

const soles = (valor) => `S/${Number(valor || 0).toFixed(2)}`;
const fechaHora = (valor) => (valor
  ? new Intl.DateTimeFormat('es-PE', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(valor))
  : '—');
const fechaLarga = (iso) => new Intl.DateTimeFormat('es-PE', { dateStyle: 'long' })
  .format(new Date(`${iso}T12:00:00`));

/**
 * Ventas registradas, para la pantalla del vendedor.
 *
 * Muestra todas las ventas del dia a dia, no solo las de un usuario: en la
 * tienda la caja la atienden varias personas y a todas les sirve ver lo que se
 * ha cobrado. Cada venta queda asociada al CLIENTE que compro.
 *
 * Abre en "Hoy" y resume el cierre de caja por método de pago, para cuadrar
 * el efectivo y los cobros con tarjeta o Yape/Plin al terminar el turno.
 */
function HistorialVentas() {
  const [ventas, setVentas] = useState([]);
  const [rango, setRango] = useState(() => rangoDePeriodo('hoy'));
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    VentaService.buscarTodas(rango)
      .then((lista) => { if (vigente) { setVentas(lista); setError(''); } })
      .catch((errorPeticion) => { if (vigente) setError(mensajeDeError(errorPeticion, 'No se pudo cargar el historial.')); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [rango]);

  const visibles = useMemo(() => {
    const termino = busqueda.trim().toLowerCase();
    if (!termino) return ventas;
    return ventas.filter((venta) => {
      const cliente = `${venta.usuario?.nombre || ''} ${venta.usuario?.apellido || ''}`;
      return `${venta.id} ${cliente} ${venta.metodo_pago || ''}`.toLowerCase().includes(termino);
    });
  }, [ventas, busqueda]);

  const totalMostrado = useMemo(
    () => vigentes(visibles).reduce((suma, venta) => suma + Number(venta.total || 0), 0),
    [visibles],
  );

  // El cierre usa todas las ventas del periodo, no solo las de la búsqueda.
  const cierre = useMemo(() => cierrePorMetodo(vigentes(ventas)), [ventas]);
  const totalCierre = cierre.reduce((suma, fila) => suma + fila.monto, 0);

  const periodo = periodoDeRango(rango);
  const tituloCierre = periodo === 'hoy'
    ? 'Cierre de caja de hoy'
    : rango.desde && rango.desde === rango.hasta
      ? `Cierre de caja del ${fechaLarga(rango.desde)}`
      : 'Cobros por método de pago';

  const descargarVentas = () => descargarTexto(nombreArchivo('ventas', rango), aCsv(COLUMNAS_VENTAS, visibles));
  const descargarCierre = () => descargarTexto(nombreArchivo('cierre', rango), aCsv([
    { titulo: 'Método de pago', valor: (f) => f.metodo },
    { titulo: 'Ventas', valor: (f) => f.ventas },
    { titulo: 'Monto', valor: (f) => f.monto },
  ], [...cierre, { metodo: 'TOTAL', ventas: ventas.length, monto: Math.round(totalCierre * 100) / 100 }]));

  return (
    <section className="admin-module">
      <header className="module-header">
        <div>
          <h1>Ventas registradas</h1>
        </div>
        <button
          type="button"
          className="secondary-button"
          onClick={descargarVentas}
          disabled={cargando || visibles.length === 0}
        >
          Descargar Excel
        </button>
      </header>
      <div className="module-toolbar">
        <label className="admin-search">
          <Icon name="search" size={18} />
          <input
            value={busqueda}
            onChange={(evento) => setBusqueda(evento.target.value)}
            placeholder="Buscar venta o cliente"
            aria-label="Buscar venta o cliente"
          />
        </label>
        <FiltroFechas rango={rango} onChange={setRango} />
      </div>

      {error && <div className="admin-notice" role="alert">{error}</div>}

      <div className="dashboard-metrics">
        <article>
          <span>Ventas mostradas</span>
          <strong>{visibles.length}</strong>
          <small>de {ventas.length} en el periodo</small>
        </article>
        <article>
          <span>Monto acumulado</span>
          <strong>{soles(totalMostrado)}</strong>
          <small>Suma de lo mostrado</small>
        </article>
      </div>

      <div className="data-card">
        <header className="card-heading">
          <h2>{tituloCierre}</h2>
          <button
            type="button"
            className="text-button"
            onClick={descargarCierre}
            disabled={cargando || ventas.length === 0}
          >
            Descargar cierre
          </button>
        </header>
        {cargando ? (
          <div className="empty-state">Calculando…</div>
        ) : cierre.length === 0 ? (
          <div className="empty-state"><span>Sin cobros en este periodo.</span></div>
        ) : (
          <dl className="cash-close">
            {cierre.map((fila) => (
              <div key={fila.metodo}>
                <dt>{fila.metodo}</dt>
                <dd><small>{fila.ventas} {fila.ventas === 1 ? 'venta' : 'ventas'}</small></dd>
                <dd>{soles(fila.monto)}</dd>
              </div>
            ))}
            <div className="cash-close-total">
              <dt>Total cobrado</dt>
              <dd><small>{ventas.length} {ventas.length === 1 ? 'venta' : 'ventas'}</small></dd>
              <dd>{soles(totalCierre)}</dd>
            </div>
          </dl>
        )}
      </div>

      <div className="data-card">
        {cargando ? (
          <div className="empty-state">Cargando historial…</div>
        ) : visibles.length === 0 ? (
          ventas.length > 0 || periodo !== 'todo' ? (
            <div className="empty-state">
              <strong>Sin ventas con estos filtros</strong>
              <span>Prueba con otro periodo o con otra búsqueda.</span>
              <button
                className="secondary-button"
                onClick={() => { setBusqueda(''); setRango(rangoDePeriodo('todo')); }}
              >
                Ver todo el historial
              </button>
            </div>
          ) : (
            <div className="empty-state">
              <strong>No hay ventas registradas</strong>
              <span>Cobra la primera desde Nueva venta.</span>
            </div>
          )
        ) : (
          <div className="table-scroll">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>N.º</th><th>Fecha</th><th>Cliente</th>
                  <th>Canal</th><th>Método</th><th>Total</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((venta) => (
                  <tr key={venta.id}>
                    <td>F-{String(venta.id).padStart(5, '0')}</td>
                    <td>{fechaHora(venta.fecha)}</td>
                    <td>
                      <strong>{venta.usuario?.nombre} {venta.usuario?.apellido}</strong>
                      <small>{venta.usuario?.correo}</small>
                    </td>
                    <td><span className="status-pill">{venta.tipo_venta || 'Online'}</span></td>
                    <td>{venta.metodo_pago || '—'}</td>
                    <td><strong>{soles(venta.total)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

export default HistorialVentas;
