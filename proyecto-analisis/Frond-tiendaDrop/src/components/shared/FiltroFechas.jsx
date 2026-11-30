import { PERIODOS, periodoDeRango, rangoDePeriodo } from '../../utils/reportes';

/**
 * Atajos de periodo (Hoy, 7 días, Este mes, Todo) y fechas Desde/Hasta.
 * Es controlado: recibe { desde, hasta } y avisa con onChange({ desde, hasta }).
 */
function FiltroFechas({ rango, onChange }) {
  const activo = periodoDeRango(rango);

  return (
    <>
      <div className="period-group" role="group" aria-label="Periodo">
        {PERIODOS.map((periodo) => (
          <button
            key={periodo.id}
            type="button"
            className="period-button"
            aria-pressed={activo === periodo.id}
            onClick={() => onChange(rangoDePeriodo(periodo.id))}
          >
            {periodo.etiqueta}
          </button>
        ))}
      </div>
      <label className="invoice-date-filter">
        Desde
        <input
          type="date"
          value={rango.desde}
          max={rango.hasta || undefined}
          onChange={(e) => onChange({ ...rango, desde: e.target.value })}
        />
      </label>
      <label className="invoice-date-filter">
        Hasta
        <input
          type="date"
          value={rango.hasta}
          min={rango.desde || undefined}
          onChange={(e) => onChange({ ...rango, hasta: e.target.value })}
        />
      </label>
    </>
  );
}

export default FiltroFechas;
