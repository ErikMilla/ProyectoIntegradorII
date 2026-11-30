import { useEffect, useMemo, useState } from 'react';
import UserService from '../../services/user.service';
import VentaService from '../../services/venta.service';
import { mensajeDeError } from '../../services/api';
import ClientPurchaseHistory from './ClientPurchaseHistory';
import Icon from '../Icon';
import { useAvisos } from '../shared/avisos-context';
import {
  MENSAJE_CELULAR, MENSAJE_DNI_O_RUC, PATRON_CELULAR, PATRON_DNI_O_RUC, soloDigitos,
} from '../../utils/documentos';
import { estaCancelado } from '../../utils/seguimiento';

const clienteVacio = {
  nombre: '', apellido: '', correo: '', dni: '', telefono: '', direccion: '', rol: 'CLIENTE',
};

const soles = (valor) => `S/${Number(valor || 0).toFixed(2)}`;

/**
 * Cartera de clientes.
 *
 * Nota: los clientes creados aqui quedan SIN contrasena. Pueden comprar en el
 * POS, pero para entrar a la tienda web deben registrarse con ese mismo correo;
 * el registro reconoce la cuenta y solo le anade la contrasena.
 */
function ClientManagement() {
  const [clientes, setClientes] = useState([]);
  const [ventas, setVentas] = useState([]);
  const [formulario, setFormulario] = useState(clienteVacio);
  const [editandoId, setEditandoId] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState('');
  const [clienteHistorial, setClienteHistorial] = useState(null);
  const { confirmar, avisar } = useAvisos();

  const cargar = async () => {
    setCargando(true);
    try {
      const [resClientes, resVentas] = await Promise.all([
        UserService.getClientes(),
        VentaService.getAllVentas(),
      ]);
      setClientes(resClientes.data || []);
      setVentas(resVentas.data || []);
      setMensaje('');
    } catch (error) {
      setMensaje(mensajeDeError(error, 'No se pudieron cargar los clientes desde la base de datos.'));
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => { cargar(); }, []);

  /** Cuantos pedidos y cuanto ha comprado cada cliente. */
  const compras = useMemo(() => ventas.reduce((acumulado, venta) => {
    const id = venta.usuario?.id;
    if (!id) return acumulado;
    const actual = acumulado[id] || { pedidos: 0, total: 0 };
    const monto = estaCancelado(venta) ? 0 : Number(venta.total || 0);
    acumulado[id] = { pedidos: actual.pedidos + 1, total: actual.total + monto };
    return acumulado;
  }, {}), [ventas]);

  const visibles = useMemo(() => {
    const termino = busqueda.trim().toLowerCase();
    if (!termino) return clientes;
    return clientes.filter((cliente) => (
      `${cliente.nombre} ${cliente.apellido} ${cliente.correo} ${cliente.dni}`
        .toLowerCase()
        .includes(termino)
    ));
  }, [clientes, busqueda]);

  const guardar = async (evento) => {
    evento.preventDefault();
    setMensaje('');
    try {
      const datos = { ...formulario, rol: 'CLIENTE' };
      if (editandoId) await UserService.update(editandoId, datos);
      else await UserService.create(datos);
      cancelar();
      await cargar();
      avisar(editandoId ? 'Cliente actualizado.' : `Cliente ${datos.nombre} creado.`);
    } catch (error) {
      setMensaje(mensajeDeError(error, 'No se pudo guardar. Revisa que el correo no esté repetido.'));
    }
  };

  const editar = (cliente) => {
    setEditandoId(cliente.id);
    setFormulario({ ...clienteVacio, ...cliente, rol: 'CLIENTE' });
  };

  const cancelar = () => {
    setEditandoId(null);
    setFormulario(clienteVacio);
  };

  const eliminar = async (cliente) => {
    const nombre = `${cliente.nombre} ${cliente.apellido || ''}`.trim();
    const pedidos = compras[cliente.id]?.pedidos || 0;
    const seguro = await confirmar({
      titulo: `¿Eliminar a ${nombre}?`,
      detalle: pedidos
        ? `Tiene ${pedidos} ${pedidos === 1 ? 'compra registrada' : 'compras registradas'}: el sistema no deja eliminar clientes con ventas.`
        : 'Se borran sus datos de contacto. No se puede deshacer.',
      accion: 'Eliminar cliente',
    });
    if (!seguro) return;
    try {
      await UserService.remove(cliente.id);
      await cargar();
      avisar(`${nombre} eliminado.`);
    } catch {
      setMensaje('No se puede eliminar este cliente porque tiene ventas asociadas.');
    }
  };

  const campo = (clave, maxDigitos) => ({
    value: formulario[clave],
    onChange: (evento) => setFormulario({
      ...formulario,
      [clave]: maxDigitos ? soloDigitos(evento.target.value, maxDigitos) : evento.target.value,
    }),
  });

  return (
    <section className="admin-module">
      <header className="module-header">
        <div>
          <h1>Clientes</h1>
        </div>
      </header>
      <div className="module-toolbar">
        <label className="admin-search">
          <Icon name="search" size={18} />
          <input
            value={busqueda}
            onChange={(evento) => setBusqueda(evento.target.value)}
            placeholder="Buscar nombre, correo o DNI"
            aria-label="Buscar cliente"
          />
        </label>
      </div>

      {mensaje && <div className="admin-notice" role="status">{mensaje}</div>}

      <div className="split-management">
        <div className="data-card">
          {cargando ? (
            <div className="empty-state">Cargando clientes…</div>
          ) : visibles.length === 0 ? (
            <div className="empty-state">
              <strong>No hay clientes registrados</strong>
              <span>Crea el primero usando el formulario.</span>
            </div>
          ) : (
            <div className="table-scroll">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Cliente</th><th>Contacto</th><th>DNI/RUC</th>
                    <th>Pedidos</th><th>Total comprado</th><th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((cliente) => (
                    <tr key={cliente.id}>
                      <td>
                        <strong>{cliente.nombre} {cliente.apellido}</strong>
                        <small>#{cliente.id}</small>
                      </td>
                      <td>
                        {cliente.correo}
                        <small>{cliente.telefono || 'Sin teléfono'}</small>
                      </td>
                      <td>{cliente.dni || '—'}</td>
                      <td>{compras[cliente.id]?.pedidos || 0}</td>
                      <td>{soles(compras[cliente.id]?.total)}</td>
                      <td>
                        <div className="row-actions">
                          <button onClick={() => editar(cliente)}>Editar</button>
                          <button onClick={() => setClienteHistorial(cliente)}>Historial</button>
                          <button className="danger" onClick={() => eliminar(cliente)}>Eliminar</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <form className="editor-card" onSubmit={guardar}>
          <div className="editor-heading">
            <div>
              <p>{editandoId ? 'EDICIÓN' : 'NUEVO REGISTRO'}</p>
              <h2>{editandoId ? 'Editar cliente' : 'Crear cliente'}</h2>
            </div>
            {editandoId && (
              <button type="button" className="text-button" onClick={cancelar}>Cancelar</button>
            )}
          </div>

          <div className="field-grid">
            <label>Nombres<input required {...campo('nombre')} /></label>
            <label>Apellidos<input {...campo('apellido')} /></label>
            <label className="full-field">Correo<input required type="email" {...campo('correo')} /></label>
            <label>DNI/RUC<input inputMode="numeric" pattern={PATRON_DNI_O_RUC} title={MENSAJE_DNI_O_RUC} placeholder="8 u 11 dígitos" {...campo('dni', 11)} /></label>
            <label>Celular<input inputMode="tel" pattern={PATRON_CELULAR} title={MENSAJE_CELULAR} placeholder="9XXXXXXXX" {...campo('telefono', 9)} /></label>
            <label className="full-field">Dirección<input {...campo('direccion')} /></label>
          </div>

          <button className="primary-button full-button" type="submit">
            {editandoId ? 'Guardar cambios' : 'Crear cliente'}
          </button>
        </form>
      </div>
      <ClientPurchaseHistory cliente={clienteHistorial} ventas={ventas} onClose={() => setClienteHistorial(null)} />
    </section>
  );
}

export default ClientManagement;
