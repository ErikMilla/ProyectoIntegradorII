import { createContext, useContext } from 'react';

/**
 * Contexto de los avisos de la intranet (ver AvisosProvider en Avisos.jsx).
 * Sin proveedor (pruebas o una pantalla fuera de la intranet) se usa lo nativo.
 */
export const AvisosContext = createContext({
  confirmar: async ({ titulo, detalle }) => window.confirm([titulo, detalle].filter(Boolean).join('\n\n')),
  avisar: () => {},
});

export const useAvisos = () => useContext(AvisosContext);
