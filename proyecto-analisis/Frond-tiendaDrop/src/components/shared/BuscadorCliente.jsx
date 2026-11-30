import { useId, useMemo, useRef, useState } from 'react';
import Icon from '../Icon';
import { filtrarClientes } from '../../utils/caja';

/**
 * Buscador de cliente para el punto de venta (patrón combobox de ARIA).
 *
 * Reemplaza al <select> con todos los clientes, que deja de servir cuando la
 * cartera crece. Se escribe nombre, DNI, correo o teléfono; ↑/↓ recorren las
 * sugerencias, Enter elige y Esc cierra. Si nadie coincide, ofrece crear el
 * cliente con lo escrito.
 */
function BuscadorCliente({ clientes, clienteId, onSeleccionar, onCrear }) {
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const inputRef = useRef(null);
  const listaId = useId();

  const seleccionado = clientes.find((c) => String(c.id) === String(clienteId));
  const sugerencias = useMemo(() => filtrarClientes(clientes, texto), [clientes, texto]);
  // La última opción, si hay texto, es "crear cliente".
  const opciones = texto.trim() ? [...sugerencias, null] : sugerencias;

  const elegir = (opcion) => {
    if (opcion === null) {
      onCrear(texto.trim());
    } else {
      onSeleccionar(String(opcion.id));
    }
    setTexto('');
    setAbierto(false);
  };

  const alTeclear = (evento) => {
    if (evento.key === 'ArrowDown') {
      evento.preventDefault();
      setAbierto(true);
      setActivo((i) => Math.min(i + 1, opciones.length - 1));
    } else if (evento.key === 'ArrowUp') {
      evento.preventDefault();
      setActivo((i) => Math.max(i - 1, 0));
    } else if (evento.key === 'Enter' && abierto && opciones.length > 0) {
      evento.preventDefault();
      elegir(opciones[activo]);
    } else if (evento.key === 'Escape') {
      setAbierto(false);
    }
  };

  if (seleccionado) {
    return (
      <div className="pos-cliente-elegido">
        <span>
          <strong>{seleccionado.nombre} {seleccionado.apellido}</strong>
          <small>{[seleccionado.dni && `DNI ${seleccionado.dni}`, seleccionado.correo].filter(Boolean).join(' · ')}</small>
        </span>
        <button
          type="button"
          className="text-button"
          onClick={() => { onSeleccionar(''); setTimeout(() => inputRef.current?.focus(), 0); }}
        >
          Cambiar
        </button>
      </div>
    );
  }

  const opcionId = (i) => `${listaId}-op-${i}`;
  const mostrarLista = abierto && texto.trim() !== '';

  return (
    <div className="pos-cliente-buscador">
      <div className="admin-search">
        <Icon name="search" size={18} />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="Buscar cliente por nombre, DNI, correo o teléfono"
          aria-expanded={mostrarLista}
          aria-controls={listaId}
          aria-autocomplete="list"
          aria-activedescendant={mostrarLista && opciones.length ? opcionId(activo) : undefined}
          value={texto}
          placeholder="Nombre, DNI, correo o teléfono"
          autoComplete="off"
          onChange={(e) => { setTexto(e.target.value); setActivo(0); setAbierto(true); }}
          onFocus={() => setAbierto(true)}
          onBlur={() => setTimeout(() => setAbierto(false), 120)}
          onKeyDown={alTeclear}
        />
      </div>
      {mostrarLista && (
        <ul id={listaId} role="listbox" className="pos-cliente-opciones" aria-label="Clientes encontrados">
          {opciones.map((opcion, i) => (
            <li
              key={opcion ? opcion.id : 'crear'}
              id={opcionId(i)}
              role="option"
              aria-selected={i === activo}
              className={opcion ? '' : 'pos-cliente-crear'}
              onMouseDown={(e) => { e.preventDefault(); elegir(opcion); }}
              onMouseEnter={() => setActivo(i)}
            >
              {opcion ? (
                <>
                  <strong>{opcion.nombre} {opcion.apellido}</strong>
                  <small>{[opcion.dni && `DNI ${opcion.dni}`, opcion.correo].filter(Boolean).join(' · ')}</small>
                </>
              ) : (
                <>
                  <strong>+ Crear cliente «{texto.trim()}»</strong>
                  <small>{sugerencias.length ? 'Si no es ninguno de los anteriores' : 'No hay clientes con ese dato'}</small>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <span className="visually-hidden" role="status" aria-live="polite">
        {mostrarLista ? `${sugerencias.length} ${sugerencias.length === 1 ? 'cliente encontrado' : 'clientes encontrados'}` : ''}
      </span>
    </div>
  );
}

export default BuscadorCliente;
