import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from '../Icon';
import { AvisosContext } from './avisos-context';

/**
 * Avisos de la intranet: confirmaciones y mensajes breves (toasts).
 *
 *   const { confirmar, avisar } = useAvisos();
 *   if (!(await confirmar({ titulo: '¿Eliminar a Ana?', detalle: '...', accion: 'Eliminar' }))) return;
 *   avisar('Cliente eliminado.');
 *
 * El proveedor va en cada panel (Admin, Almacén, Vendedor), por encima del
 * cambio de sección: un aviso de "Venta registrada" sigue visible aunque el
 * punto de venta lleve al historial.
 *
 * Los errores no van aquí: se quedan junto a la sección, porque hay que poder
 * leerlos hasta corregir el problema.
 */

const DURACION_MS = 4500;
const MAXIMO = 3;

function DialogoConfirmacion({ pedido, onResponder }) {
  const dialogRef = useRef(null);
  const cancelarRef = useRef(null);

  useEffect(() => {
    const dialogo = dialogRef.current;
    if (!pedido || !dialogo) return undefined;
    if (!dialogo.open) dialogo.showModal();
    // Cancelar primero: en una acción destructiva, Enter no debe borrar nada.
    cancelarRef.current?.focus();
    return () => { if (dialogo.open) dialogo.close(); };
  }, [pedido]);

  if (!pedido) return null;

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog"
      aria-labelledby="confirm-titulo"
      aria-describedby={pedido.detalle ? 'confirm-detalle' : undefined}
      onCancel={(evento) => { evento.preventDefault(); onResponder(false); }}
      onClick={(evento) => { if (evento.target === dialogRef.current) onResponder(false); }}
    >
      <div className="confirm-body">
        <h2 id="confirm-titulo">{pedido.titulo}</h2>
        {pedido.detalle && <p id="confirm-detalle">{pedido.detalle}</p>}
      </div>
      <footer>
        <button ref={cancelarRef} type="button" className="secondary-button" onClick={() => onResponder(false)}>
          Cancelar
        </button>
        <button
          type="button"
          className={pedido.peligro === false ? 'primary-button' : 'primary-button danger-button'}
          onClick={() => onResponder(true)}
        >
          {pedido.accion || 'Confirmar'}
        </button>
      </footer>
    </dialog>
  );
}

function Toasts({ lista, onCerrar }) {
  return (
    <div className="toast-region">
      {/* Una región por tipo: los éxitos se anuncian con calma, los errores de inmediato. */}
      <div role="status" aria-live="polite">
        {lista.filter((t) => t.tipo !== 'error').map((t) => (
          <ToastItem key={t.id} toast={t} onCerrar={onCerrar} />
        ))}
      </div>
      <div role="alert">
        {lista.filter((t) => t.tipo === 'error').map((t) => (
          <ToastItem key={t.id} toast={t} onCerrar={onCerrar} />
        ))}
      </div>
    </div>
  );
}

function ToastItem({ toast, onCerrar }) {
  return (
    <div className={`toast toast-${toast.tipo}`}>
      <Icon name={toast.tipo === 'error' ? 'alert' : 'check'} size={18} />
      <span>{toast.texto}</span>
      <button type="button" className="toast-cerrar" onClick={() => onCerrar(toast.id)} aria-label="Cerrar aviso">
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}

export function AvisosProvider({ children }) {
  const [pedido, setPedido] = useState(null);
  const resolverRef = useRef(null);
  const [toasts, setToasts] = useState([]);
  const siguienteId = useRef(1);
  const timers = useRef(new Map());

  const origenRef = useRef(null);

  const confirmar = useCallback((opciones) => new Promise((resolver) => {
    // Si ya había una confirmación abierta, la anterior se da por cancelada.
    resolverRef.current?.(false);
    resolverRef.current = resolver;
    origenRef.current = document.activeElement;
    setPedido(opciones);
  }), []);

  const responder = useCallback((respuesta) => {
    resolverRef.current?.(respuesta);
    resolverRef.current = null;
    setPedido(null);
    // El diálogo se desmonta, así que el navegador no devuelve el foco: lo hacemos aquí.
    const origen = origenRef.current;
    origenRef.current = null;
    setTimeout(() => { if (origen?.isConnected) origen.focus(); }, 0);
  }, []);

  const cerrar = useCallback((id) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((actual) => actual.filter((t) => t.id !== id));
  }, []);

  const avisar = useCallback((texto, tipo = 'exito') => {
    const id = siguienteId.current++;
    setToasts((actual) => [...actual, { id, texto, tipo }].slice(-MAXIMO));
    timers.current.set(id, setTimeout(() => cerrar(id), DURACION_MS));
  }, [cerrar]);

  useEffect(() => {
    const pendientes = timers.current;
    return () => pendientes.forEach((timer) => clearTimeout(timer));
  }, []);

  return (
    <AvisosContext.Provider value={{ confirmar, avisar }}>
      {children}
      <DialogoConfirmacion pedido={pedido} onResponder={responder} />
      <Toasts lista={toasts} onCerrar={cerrar} />
    </AvisosContext.Provider>
  );
}
