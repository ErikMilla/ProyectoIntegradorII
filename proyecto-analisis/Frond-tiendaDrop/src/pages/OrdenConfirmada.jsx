import { Link, useLocation } from 'react-router-dom';
import { numeroPedido, soles } from '../utils/formato';
import { entregaEstimada, metodoPagoLegible } from '../utils/seguimiento';
import Icon from '../components/Icon';
import '../css/Checkout.css';

const diaEstimado = (fecha) => new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long' }).format(fecha);

function OrdenConfirmada() {
  const location = useLocation();
  const { ventaId, total, metodo, tarjeta, direccion, fecha } = location.state || {};
  const estimada = entregaEstimada(fecha || new Date());

  const metodoTexto = tarjeta
    ? `${tarjeta.marca === 'Tarjeta' ? 'Tarjeta' : tarjeta.marca} •••• ${tarjeta.ultimos}`
    : metodoPagoLegible(metodo);

  return (
    <div className="container order-done">
      <span className="order-done-icon"><Icon name="check" size={32} strokeWidth={2.25} /></span>
      <h1 className="page-title">¡Pago aprobado!</h1>
      <p>
        Gracias por tu compra. Te avisaremos cada vez que tu pedido avance; puedes seguirlo en Mis pedidos.
      </p>

      {ventaId && (
        <dl className="order-receipt">
          <div><dt>Número de pedido</dt><dd>{numeroPedido(ventaId)}</dd></div>
          {metodo && <div><dt>Método de pago</dt><dd>{metodoTexto}</dd></div>}
          {direccion && <div><dt>Entrega en</dt><dd>{direccion}</dd></div>}
          <div><dt>Llegada estimada</dt><dd>{diaEstimado(estimada)}</dd></div>
          {total && <div className="order-receipt-total"><dt>Total pagado</dt><dd>{soles(total)}</dd></div>}
        </dl>
      )}

      <ol className="order-next" aria-label="Lo que sigue">
        <li className="is-actual"><Icon name="check" size={20} />Confirmado</li>
        <li><Icon name="box" size={20} />Preparación</li>
        <li><Icon name="truck" size={20} />En camino</li>
      </ol>

      <div className="order-done-actions">
        <Link to="/mis-pedidos" className="btn btn--primary">Seguir mi pedido</Link>
        <Link to="/catalogo" className="btn btn--outline">Seguir comprando</Link>
      </div>
    </div>
  );
}

export default OrdenConfirmada;
