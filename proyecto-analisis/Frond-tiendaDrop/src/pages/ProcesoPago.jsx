import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCart } from '../context/cart';
import { useAuth } from '../context/auth';
import VentaService from '../services/venta.service';
import { mensajeDeError, resolverUrlImagen } from '../services/api';
import { soles, talla } from '../utils/formato';
import { debeVolverAlCarrito } from '../utils/checkout';
import { calcularTotales } from '../utils/precios';
import { MENSAJE_CELULAR, PATRON_CELULAR, esCelular, soloDigitos } from '../utils/documentos';
import {
  enmascarar, errorCvv, errorNumero, errorVencimiento, formatearNumero, formatearVencimiento, marcaTarjeta,
} from '../utils/tarjeta';
import Icon from '../components/Icon';
import '../css/Checkout.css';

const COSTO_ENVIO = 17.00;

const METODOS = [
  { id: 'tarjeta', icono: 'card', label: 'Tarjeta', detalle: 'Crédito o débito' },
  { id: 'yape', icono: 'phone', label: 'Yape o Plin', detalle: 'Paga con QR desde tu celular' },
];

const ETAPAS_PAGO = {
  tarjeta: ['Validando los datos de la tarjeta', 'Autorizando el pago con el banco', 'Confirmando tu pedido'],
  yape: ['Verificando el código de aprobación', 'Confirmando el pago con la billetera', 'Confirmando tu pedido'],
};

/** Duración mínima de la animación de pago, para que se pueda leer. */
const DURACION_ETAPA_MS = 750;
const esperar = (ms) => new Promise((resolver) => { setTimeout(resolver, ms); });

/** Pasos de la compra: el cliente siempre sabe dónde está. */
function PasosCompra() {
  const pasos = [
    { id: 'carrito', texto: 'Carrito', estado: 'hecho' },
    { id: 'datos', texto: 'Envío y pago', estado: 'actual' },
    { id: 'listo', texto: 'Confirmación', estado: 'pendiente' },
  ];
  return (
    <ol className="checkout-progress" aria-label="Pasos de la compra">
      {pasos.map((paso, indice) => (
        <li key={paso.id} className={`is-${paso.estado}`} aria-current={paso.estado === 'actual' ? 'step' : undefined}>
          <span>{paso.estado === 'hecho' ? <Icon name="check" size={14} strokeWidth={2.5} /> : indice + 1}</span>
          {paso.texto}
        </li>
      ))}
    </ol>
  );
}

/** Vista previa de la tarjeta; gira para mostrar el reverso al escribir el CVV. */
function VistaTarjeta({ datos, girada }) {
  const marca = marcaTarjeta(datos.numero);
  return (
    <div className={`card-preview card-preview--${marca.id}${girada ? ' is-flipped' : ''}`} aria-hidden="true">
      <div className="card-preview-inner">
        <div className="card-face card-face--front">
          <div className="card-face-top">
            <span className="card-chip" />
            <span className="card-brand">{marca.id === 'generica' ? '' : marca.nombre}</span>
          </div>
          <span className="card-number">{enmascarar(datos.numero)}</span>
          <div className="card-face-bottom">
            <span><small>Titular</small>{datos.titular.trim() || 'NOMBRE APELLIDO'}</span>
            <span><small>Vence</small>{datos.fecha || 'MM/AA'}</span>
          </div>
        </div>
        <div className="card-face card-face--back">
          <span className="card-stripe" />
          <span className="card-cvv"><small>CVV</small>{datos.cvv ? '•'.repeat(datos.cvv.length) : '•••'}</span>
        </div>
      </div>
    </div>
  );
}

/** QR decorativo de demostración (no es un QR real ni cobra nada). */
function QrDemo() {
  const celdas = useMemo(() => {
    const lista = [];
    let semilla = 7;
    for (let y = 0; y < 21; y += 1) {
      for (let x = 0; x < 21; x += 1) {
        const enMarco = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
        semilla = (semilla * 9301 + 49297) % 233280;
        if (!enMarco && semilla / 233280 > 0.52) lista.push(`${x},${y}`);
      }
    }
    return lista;
  }, []);
  const marco = (x, y) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width="7" height="7" rx="1.2" fill="currentColor" />
      <rect x={x + 1} y={y + 1} width="5" height="5" rx=".8" fill="#fff" />
      <rect x={x + 2} y={y + 2} width="3" height="3" rx=".5" fill="currentColor" />
    </g>
  );
  return (
    <svg className="yape-qr" viewBox="-1 -1 23 23" role="img" aria-label="Código QR de demostración">
      {celdas.map((celda) => {
        const [x, y] = celda.split(',').map(Number);
        return <rect key={celda} x={x} y={y} width="1" height="1" fill="currentColor" />;
      })}
      {marco(0, 0)}{marco(14, 0)}{marco(0, 14)}
    </svg>
  );
}

function ProcesoPago() {
  const { cartItems, cartTotal, clearCart } = useCart();
  const { currentUser } = useAuth();
  const navigate = useNavigate();

  const [procesando, setProcesando] = useState(false);
  const [etapa, setEtapa] = useState(0);
  const [error, setError] = useState('');
  const [errores, setErrores] = useState({});
  // Se marca antes de vaciar el carrito para que el efecto de abajo no
  // reemplace la confirmación por /carrito (INC06).
  const compraTerminada = useRef(false);

  const [formData, setFormData] = useState({
    nombre: currentUser ? [currentUser.nombre, currentUser.apellido].filter(Boolean).join(' ') : '',
    email: currentUser ? (currentUser.correo || '') : '',
    direccion: currentUser ? (currentUser.direccion || '') : '',
    telefono: currentUser ? soloDigitos(currentUser.telefono || '', 9) : '',
  });

  const [metodoPago, setMetodoPago] = useState('tarjeta');
  const [cardData, setCardData] = useState({ numero: '', titular: '', fecha: '', cvv: '', cuotas: '1' });
  const [mostrarReverso, setMostrarReverso] = useState(false);
  const [yapeData, setYapeData] = useState({ celular: formData.telefono, codigo: '' });
  const [cupon, setCupon] = useState('');
  const [cuponAplicado, setCuponAplicado] = useState(false);
  const [mensajeCupon, setMensajeCupon] = useState('');

  // Los precios ya incluyen IGV: el total es productos − cupón + envío.
  const { subtotal, descuento, igv, total: totalFinal } = calcularTotales({
    subtotal: cartTotal,
    descuento: cuponAplicado ? cartTotal * 0.10 : 0,
    envio: COSTO_ENVIO,
  });
  const unidades = cartItems.reduce((suma, item) => suma + item.quantity, 0);
  const marca = marcaTarjeta(cardData.numero);

  const aplicarCupon = () => {
    const valido = cupon.trim().toUpperCase() === 'DROP10';
    setCuponAplicado(valido);
    setMensajeCupon(valido ? 'Cupón DROP10 aplicado: 10 % de descuento.' : 'Ese cupón no existe o ya venció.');
  };

  const limpiarError = (campo) => setErrores((previo) => (previo[campo] ? { ...previo, [campo]: null } : previo));

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: name === 'telefono' ? soloDigitos(value, 9) : value }));
    limpiarError(name);
  };

  const handleCardChange = (e) => {
    const { name, value } = e.target;
    const formateado = {
      numero: formatearNumero,
      titular: (v) => v.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ' -]/g, '').toUpperCase().slice(0, 26),
      fecha: formatearVencimiento,
      cvv: (v) => soloDigitos(v, marca.cvv),
      cuotas: (v) => v,
    }[name](value);
    setCardData((prev) => ({ ...prev, [name]: formateado }));
    limpiarError(name);
  };

  const handleYapeChange = (e) => {
    const { name, value } = e.target;
    setYapeData((prev) => ({ ...prev, [name]: soloDigitos(value, name === 'codigo' ? 6 : 9) }));
    limpiarError(`yape-${name}`);
  };

  /** Valida todo antes de enviar; devuelve los errores por campo. */
  const validar = () => {
    const nuevos = {};
    if (!formData.nombre.trim()) nuevos.nombre = 'Escribe tu nombre completo.';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(formData.email.trim())) nuevos.email = 'Ingresa un correo válido.';
    if (!esCelular(formData.telefono)) nuevos.telefono = MENSAJE_CELULAR;
    if (formData.direccion.trim().length < 6) nuevos.direccion = 'Escribe la dirección completa de entrega.';
    if (metodoPago === 'tarjeta') {
      nuevos.numero = errorNumero(cardData.numero);
      nuevos.titular = cardData.titular.trim().split(/\s+/).length < 2 ? 'Escribe el nombre como aparece en la tarjeta.' : null;
      nuevos.fecha = errorVencimiento(cardData.fecha);
      nuevos.cvv = errorCvv(cardData.cvv, cardData.numero);
    } else {
      nuevos['yape-celular'] = esCelular(yapeData.celular) ? null : MENSAJE_CELULAR;
      nuevos['yape-codigo'] = yapeData.codigo.length === 6 ? null : 'El código de aprobación tiene 6 dígitos.';
    }
    return Object.fromEntries(Object.entries(nuevos).filter(([, valor]) => valor));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!currentUser || !currentUser.id) {
      setError('Tu sesión expiró. Vuelve a iniciar sesión para pagar.');
      return;
    }

    const encontrados = validar();
    setErrores(encontrados);
    if (Object.keys(encontrados).length > 0) {
      setError('Revisa los datos marcados antes de pagar.');
      document.getElementById(Object.keys(encontrados)[0])?.focus();
      return;
    }

    setProcesando(true);
    setEtapa(0);
    setError('');

    // Los datos de la tarjeta NUNCA se envían: el pedido solo registra el método.
    const ventaDto = {
      usuarioId: currentUser.id,
      metodoPago,
      tipoVenta: 'Online',
      codigoDescuento: cuponAplicado ? 'DROP10' : null,
      subtotal,
      costoEnvio: COSTO_ENVIO,
      igv,
      total: totalFinal,
      cliente: {
        nombre: formData.nombre,
        email: formData.email,
        direccion: formData.direccion,
        telefono: formData.telefono,
      },
      items: cartItems.map((item) => ({
        detalleProductoId: item.varianteId,
        cantidad: item.quantity,
        precioUnitario: item.prcio_venta,
      })),
    };

    try {
      await esperar(DURACION_ETAPA_MS);
      setEtapa(1);
      const [respuesta] = await Promise.all([VentaService.crearVenta(ventaDto), esperar(DURACION_ETAPA_MS)]);
      setEtapa(2);
      await esperar(DURACION_ETAPA_MS * 0.6);
      compraTerminada.current = true;
      clearCart();
      navigate('/orden-confirmada', {
        state: {
          ventaId: respuesta.data?.id,
          total: totalFinal,
          metodo: metodoPago,
          tarjeta: metodoPago === 'tarjeta' ? { marca: marca.nombre, ultimos: cardData.numero.slice(-4) } : null,
          direccion: formData.direccion,
          fecha: respuesta.data?.fecha,
        },
      });
    } catch (errorPeticion) {
      // El backend avisa aqui, por ejemplo, si otro cliente se llevo la
      // ultima unidad mientras este llenaba el formulario.
      setProcesando(false);
      setError(mensajeDeError(errorPeticion, 'No pudimos procesar el pago. Revisa los datos e inténtalo otra vez.'));
    }
  };

  // Si se entra a pagar con el carrito vacio, se vuelve al carrito. Va en un
  // efecto porque navegar durante el render provoca una advertencia de React.
  // Tras una compra el carrito tambien queda vacio, pero ahi se va a la
  // confirmacion (INC06).
  useEffect(() => {
    if (debeVolverAlCarrito(cartItems.length, compraTerminada.current)) navigate('/carrito', { replace: true });
  }, [cartItems.length, navigate]);

  if (cartItems.length === 0 && !compraTerminada.current) return null;

  const campoError = (id) => errores[id] && <small className="field-error" id={`${id}-error`}>{errores[id]}</small>;
  const ariaError = (id) => (errores[id] ? { 'aria-invalid': true, 'aria-describedby': `${id}-error` } : {});

  return (
    <div className="container checkout">
      <header className="checkout-head">
        <div>
          <Link to="/carrito" className="checkout-back"><Icon name="chevronRight" size={16} className="checkout-back-icon" /> Volver al carrito</Link>
          <h1 className="page-title">Finalizar compra</h1>
        </div>
        <PasosCompra />
      </header>

      <form onSubmit={handleSubmit} className="checkout-layout" noValidate>
        <div className="checkout-steps">
          <section className="checkout-step" aria-labelledby="paso-envio">
            <h2 id="paso-envio"><span>1</span> Datos de envío</h2>
            <div className="checkout-fields">
              <div className="field checkout-field--wide">
                <label htmlFor="nombre">Nombre completo</label>
                <input id="nombre" className="input" name="nombre" value={formData.nombre} onChange={handleInputChange} autoComplete="name" required {...ariaError('nombre')} />
                {campoError('nombre')}
              </div>
              <div className="field">
                <label htmlFor="email">Correo electrónico</label>
                <input id="email" className="input" type="email" name="email" value={formData.email} onChange={handleInputChange} autoComplete="email" required {...ariaError('email')} />
                {campoError('email')}
              </div>
              <div className="field">
                <label htmlFor="telefono">Celular</label>
                <input id="telefono" className="input" type="tel" name="telefono" value={formData.telefono} onChange={handleInputChange} autoComplete="tel" inputMode="tel" maxLength="9" pattern={PATRON_CELULAR} placeholder="9XXXXXXXX" required {...ariaError('telefono')} />
                {campoError('telefono')}
              </div>
              <div className="field checkout-field--wide">
                <label htmlFor="direccion">Dirección de entrega</label>
                <input id="direccion" className="input" name="direccion" value={formData.direccion} onChange={handleInputChange} autoComplete="street-address" placeholder="Calle, número, distrito y ciudad" required {...ariaError('direccion')} />
                {campoError('direccion')}
              </div>
            </div>
            <p className="checkout-delivery"><Icon name="truck" size={18} /> Envío a domicilio en 2 a 3 días hábiles · {soles(COSTO_ENVIO)}</p>
          </section>

          <section className="checkout-step checkout-step--pay" aria-labelledby="paso-pago">
            <div className="pay-header">
              <h2 id="paso-pago"><span>2</span> Pago</h2>
              <span className="pay-secure"><Icon name="lock" size={16} /> Pago protegido</span>
            </div>

            <fieldset className="pay-options">
              <legend className="visually-hidden">Método de pago</legend>
              {METODOS.map((metodo) => (
                <label key={metodo.id} className="pay-option">
                  <input
                    type="radio"
                    name="metodoPago"
                    value={metodo.id}
                    checked={metodoPago === metodo.id}
                    onChange={() => { setMetodoPago(metodo.id); setErrores({}); setError(''); }}
                  />
                  <span className="pay-option-icon"><Icon name={metodo.icono} size={22} /></span>
                  <span className="pay-option-text"><strong>{metodo.label}</strong>{metodo.detalle}</span>
                  <span className="pay-option-check" aria-hidden="true"><Icon name="check" size={14} strokeWidth={3} /></span>
                </label>
              ))}
            </fieldset>

            {metodoPago === 'tarjeta' ? (
              <div className="pay-panel pay-panel--card">
                <VistaTarjeta datos={cardData} girada={mostrarReverso} />
                <div className="checkout-fields">
                  <div className="field checkout-field--wide">
                    <label htmlFor="numero">Número de tarjeta</label>
                    <div className="input-with-addon">
                      <input
                        id="numero"
                        className="input"
                        name="numero"
                        value={cardData.numero}
                        onChange={handleCardChange}
                        inputMode="numeric"
                        autoComplete="cc-number"
                        placeholder="0000 0000 0000 0000"
                        {...ariaError('numero')}
                      />
                      <span className={`card-chip-brand card-chip-brand--${marca.id}`}>{marca.id === 'generica' ? <Icon name="card" size={18} /> : marca.nombre}</span>
                    </div>
                    {campoError('numero')}
                  </div>
                  <div className="field checkout-field--wide">
                    <label htmlFor="titular">Nombre del titular</label>
                    <input id="titular" className="input" name="titular" value={cardData.titular} onChange={handleCardChange} autoComplete="cc-name" placeholder="Como aparece en la tarjeta" {...ariaError('titular')} />
                    {campoError('titular')}
                  </div>
                  <div className="field">
                    <label htmlFor="fecha">Vencimiento</label>
                    <input id="fecha" className="input" name="fecha" value={cardData.fecha} onChange={handleCardChange} inputMode="numeric" autoComplete="cc-exp" placeholder="MM/AA" {...ariaError('fecha')} />
                    {campoError('fecha')}
                  </div>
                  <div className="field">
                    <label htmlFor="cvv">CVV</label>
                    <input
                      id="cvv"
                      className="input"
                      name="cvv"
                      type="password"
                      value={cardData.cvv}
                      onChange={handleCardChange}
                      onFocus={() => setMostrarReverso(true)}
                      onBlur={() => setMostrarReverso(false)}
                      inputMode="numeric"
                      autoComplete="cc-csc"
                      placeholder={marca.cvv === 4 ? '4 dígitos' : '3 dígitos'}
                      {...ariaError('cvv')}
                    />
                    {campoError('cvv')}
                  </div>
                  <div className="field checkout-field--wide">
                    <label htmlFor="cuotas">Cuotas</label>
                    <select id="cuotas" className="input" name="cuotas" value={cardData.cuotas} onChange={handleCardChange}>
                      <option value="1">Sin cuotas · {soles(totalFinal)}</option>
                      {[3, 6, 12].map((n) => (
                        <option key={n} value={n}>{n} cuotas de {soles(totalFinal / n)} · sin intereses</option>
                      ))}
                    </select>
                  </div>
                </div>
                <p className="pay-hint"><Icon name="shield" size={16} /><span>Modo demostración: no se cobra nada y los datos de la tarjeta no se guardan ni se envían. Para probar usa la tarjeta <button type="button" className="link-button" onClick={() => setCardData((prev) => ({ ...prev, numero: '4111 1111 1111 1111' }))}>4111 1111 1111 1111</button>.</span></p>
              </div>
            ) : (
              <div className="pay-panel pay-panel--yape">
                <div className="yape-qr-box">
                  <QrDemo />
                  <span className="yape-amount">{soles(totalFinal)}</span>
                  <small>QR de demostración</small>
                </div>
                <div className="yape-steps">
                  <ol>
                    <li>Abre Yape o Plin y escanea el código QR.</li>
                    <li>Confirma el pago de <strong>{soles(totalFinal)}</strong> a <strong>Drop Store</strong>.</li>
                    <li>Escribe aquí tu celular y el código de aprobación de 6 dígitos.</li>
                  </ol>
                  <div className="checkout-fields">
                    <div className="field">
                      <label htmlFor="yape-celular">Celular de la billetera</label>
                      <input id="yape-celular" className="input" name="celular" value={yapeData.celular} onChange={handleYapeChange} inputMode="tel" placeholder="9XXXXXXXX" {...ariaError('yape-celular')} />
                      {campoError('yape-celular')}
                    </div>
                    <div className="field">
                      <label htmlFor="yape-codigo">Código de aprobación</label>
                      <input id="yape-codigo" className="input input--code" name="codigo" value={yapeData.codigo} onChange={handleYapeChange} inputMode="numeric" autoComplete="one-time-code" placeholder="000000" {...ariaError('yape-codigo')} />
                      {campoError('yape-codigo')}
                    </div>
                  </div>
                  <p className="pay-hint"><Icon name="shield" size={16} /><span>Modo demostración: cualquier código de 6 dígitos sirve y no se cobra nada.</span></p>
                </div>
              </div>
            )}
          </section>
        </div>

        <aside className="checkout-summary" aria-labelledby="resumen-title">
          <h2 id="resumen-title">Tu pedido <small>{unidades} {unidades === 1 ? 'producto' : 'productos'}</small></h2>
          <ul className="summary-lines">
            {cartItems.map((item) => (
              <li key={item.varianteId}>
                <span className="summary-thumb">
                  <img src={resolverUrlImagen(item.foto)} alt="" />
                  <span className="summary-qty">{item.quantity}</span>
                </span>
                <span className="summary-name">
                  {item.nombre}
                  <small>Talla {talla(item.talla)}</small>
                </span>
                <span>{soles(item.prcio_venta * item.quantity)}</span>
              </li>
            ))}
          </ul>

          <div className="checkout-coupon">
            <label htmlFor="cupon">Cupón de descuento</label>
            <div>
              <input id="cupon" className="input" value={cupon} onChange={(e) => setCupon(e.target.value)} placeholder="Ej. DROP10" />
              <button type="button" className="btn btn--outline btn--sm" onClick={aplicarCupon} disabled={!cupon.trim()}>Aplicar</button>
            </div>
            {mensajeCupon && <small className={cuponAplicado ? 'is-ok' : 'is-error'} role="status">{mensajeCupon}</small>}
          </div>

          <dl className="checkout-totals">
            <div><dt>Subtotal</dt><dd>{soles(subtotal)}</dd></div>
            {descuento > 0 && <div className="is-discount"><dt>Descuento</dt><dd>−{soles(descuento)}</dd></div>}
            <div><dt>Envío</dt><dd>{soles(COSTO_ENVIO)}</dd></div>
            <div className="checkout-grand"><dt>Total</dt><dd>{soles(totalFinal)}</dd></div>
            <div className="igv-note"><dt>Incluye IGV (18 %)</dt><dd>{soles(igv)}</dd></div>
          </dl>

          {error && <p className="notice notice--error" role="alert">{error}</p>}

          <button type="submit" className="btn btn--red btn--block checkout-cta" disabled={procesando}>
            <Icon name="lock" size={18} />
            {procesando ? 'Procesando pago…' : `Pagar ${soles(totalFinal)}`}
          </button>
          <ul className="checkout-trust">
            <li><Icon name="shield" size={16} /> Compra protegida</li>
            <li><Icon name="swap" size={16} /> Cambios en 30 días</li>
            <li><Icon name="truck" size={16} /> Envío a todo Lima</li>
          </ul>
        </aside>
      </form>

      {procesando && (
        <div className="pay-processing" role="dialog" aria-modal="true" aria-labelledby="pay-processing-title">
          <div className="pay-processing-card">
            <span className="pay-spinner" aria-hidden="true" />
            <h2 id="pay-processing-title">Procesando tu pago</h2>
            <p>No cierres ni recargues esta página.</p>
            <ol className="pay-stages" aria-live="polite">
              {ETAPAS_PAGO[metodoPago].map((texto, indice) => (
                <li key={texto} className={indice < etapa ? 'is-done' : indice === etapa ? 'is-active' : ''}>
                  <span>{indice < etapa ? <Icon name="check" size={14} strokeWidth={3} /> : null}</span>
                  {texto}
                </li>
              ))}
            </ol>
            <strong className="pay-processing-amount">{soles(totalFinal)}</strong>
          </div>
        </div>
      )}
    </div>
  );
}

export default ProcesoPago;
