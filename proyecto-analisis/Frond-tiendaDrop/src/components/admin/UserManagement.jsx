import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/auth';
import UserService from '../../services/user.service';
import { mensajeDeError } from '../../services/api';
import UserForm from './UserForm';
import Icon from '../Icon';
import { useAvisos } from '../shared/avisos-context';

const ROLES = ['CLIENTE', 'ADMIN', 'ALMACENERO', 'VENDEDOR'];
const USUARIO_VACIO = {
  nombre: '', apellido: '', correo: '', dni: '', telefono: '', direccion: '', rol: 'CLIENTE', contraseña: '',
};

const usuarioParaFormulario = (usuario) => ({
  ...USUARIO_VACIO,
  nombre: usuario?.nombre || '',
  apellido: usuario?.apellido || '',
  correo: usuario?.correo || '',
  dni: usuario?.dni || '',
  telefono: usuario?.telefono || '',
  direccion: usuario?.direccion || '',
  rol: usuario?.rol || 'CLIENTE',
});

function UserManagement() {
  const { currentUser } = useAuth();
  const [usuarios, setUsuarios] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const [formulario, setFormulario] = useState(usuarioParaFormulario());
  const { confirmar, avisar } = useAvisos();

  const cargar = async () => {
    setCargando(true);
    try {
      const respuesta = await UserService.getAll();
      setUsuarios(respuesta.data || []);
    } catch (error) {
      setMensaje(mensajeDeError(error, 'No se pudieron cargar los usuarios.'));
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => { cargar(); }, []);

  const limpiarFormulario = () => {
    setEditandoId(null);
    setFormulario(usuarioParaFormulario());
  };

  const guardar = async (evento) => {
    evento.preventDefault();
    setGuardando(true);
    setMensaje('');
    try {
      if (editandoId) await UserService.update(editandoId, formulario);
      else await UserService.create(formulario);
      limpiarFormulario();
      await cargar();
      avisar(editandoId ? 'Usuario actualizado.' : `Usuario ${formulario.nombre} creado.`);
    } catch (error) {
      setMensaje(mensajeDeError(error, 'No se pudo guardar el usuario.'));
    } finally {
      setGuardando(false);
    }
  };

  const editar = (usuario) => {
    setEditandoId(usuario.id);
    setFormulario(usuarioParaFormulario(usuario));
    setMensaje('');
  };

  const cambiarRol = async (usuario, rol) => {
    // El select está atado al estado: si se cancela, vuelve solo al rol anterior.
    const seguro = await confirmar({
      titulo: `¿Cambiar el rol de ${usuario.nombre} a ${rol}?`,
      detalle: `Hoy es ${usuario.rol}. El rol define qué puede ver y hacer en el sistema.`,
      accion: 'Cambiar rol',
      peligro: rol === 'ADMIN',
    });
    if (!seguro) return;
    try {
      await UserService.update(usuario.id, { ...usuario, rol, contraseña: '' });
      await cargar();
      setMensaje('');
      avisar(`${usuario.nombre} ahora es ${rol}.`);
    } catch (error) {
      setMensaje(mensajeDeError(error, 'No se pudo actualizar el rol.'));
    }
  };

  const eliminar = async (usuario) => {
    const nombre = `${usuario.nombre} ${usuario.apellido || ''}`.trim();
    const seguro = await confirmar({
      titulo: `¿Eliminar a ${nombre}?`,
      detalle: `Su cuenta (${usuario.correo}, ${usuario.rol}) deja de poder iniciar sesión. No se puede deshacer.`,
      accion: 'Eliminar usuario',
    });
    if (!seguro) return;
    try {
      await UserService.remove(usuario.id);
      if (editandoId === usuario.id) limpiarFormulario();
      await cargar();
      setMensaje('');
      avisar(`${nombre} eliminado.`);
    } catch (error) {
      setMensaje(mensajeDeError(error, 'No se pudo eliminar el usuario. Puede tener ventas asociadas.'));
    }
  };

  const visibles = useMemo(() => {
    const termino = busqueda.trim().toLowerCase();
    if (!termino) return usuarios;
    return usuarios.filter((usuario) => (
      `${usuario.nombre} ${usuario.apellido} ${usuario.correo} ${usuario.rol}`
        .toLowerCase()
        .includes(termino)
    ));
  }, [usuarios, busqueda]);

  return (
    <section className="admin-module">
      <header className="module-header">
        <div>
          <h1>Usuarios</h1>
        </div>
        <button className="primary-button" type="button" onClick={limpiarFormulario}>+ Nuevo usuario</button>
      </header>
      <div className="module-toolbar">
        <label className="admin-search">
          <Icon name="search" size={18} />
          <input
            value={busqueda}
            onChange={(evento) => setBusqueda(evento.target.value)}
            placeholder="Buscar usuario"
            aria-label="Buscar usuario"
          />
        </label>
      </div>

      {mensaje && <div className="admin-notice" role="status">{mensaje}</div>}

      <div className="split-management">
        <div className="data-card">
          {cargando ? (
            <div className="empty-state">Cargando usuarios…</div>
          ) : visibles.length === 0 ? (
            <div className="empty-state"><strong>No hay usuarios</strong><span>Crea el primero con el formulario.</span></div>
          ) : (
            <div className="table-scroll">
              <table className="admin-table">
                <thead>
                  <tr><th>Usuario</th><th>Correo</th><th>DNI</th><th>Rol</th><th>Acciones</th></tr>
                </thead>
                <tbody>
                  {visibles.map((usuario) => {
                    const esCuentaActual = currentUser?.id === usuario.id;
                    return (
                      <tr key={usuario.id}>
                        <td>
                          <strong>{usuario.nombre} {usuario.apellido}</strong>
                          <small>#{usuario.id}{esCuentaActual ? ' · Tu cuenta' : ''}</small>
                        </td>
                        <td>{usuario.correo}</td>
                        <td>{usuario.dni || '—'}</td>
                        <td>
                          <select
                            aria-label={`Rol de ${usuario.nombre}`}
                            className="role-select"
                            value={usuario.rol}
                            disabled={esCuentaActual}
                            onChange={(evento) => cambiarRol(usuario, evento.target.value)}
                          >
                            {ROLES.map((rol) => <option key={rol}>{rol}</option>)}
                          </select>
                        </td>
                        <td>
                          <div className="row-actions">
                            <button type="button" onClick={() => editar(usuario)}>Editar</button>
                            <button
                              type="button"
                              className="danger"
                              disabled={esCuentaActual}
                              title={esCuentaActual ? 'No puedes eliminar la cuenta que estás usando' : 'Eliminar usuario'}
                              onClick={() => eliminar(usuario)}
                            >
                              Eliminar
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <UserForm
          formulario={formulario}
          editando={Boolean(editandoId)}
          guardando={guardando}
          rolBloqueado={editandoId === currentUser?.id}
          onChange={setFormulario}
          onSubmit={guardar}
          onCancel={limpiarFormulario}
        />
      </div>
    </section>
  );
}

export default UserManagement;
