/** Descarga un texto como archivo desde el navegador. */
export const descargarTexto = (nombre, contenido, tipo = 'text/csv;charset=utf-8') => {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
};
