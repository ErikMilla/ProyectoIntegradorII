import api from './api';

const VentaService = {
  crearVenta: (venta) => api.post('/v1/ventas', venta),
  getHistorial: (usuarioId) => api.get(`/v1/ventas/usuario/${usuarioId}`),
  getAllVentas: () => api.get('/v1/ventas/todas'),
  buscarVentas: ({ page = 0, size = 20, q = '', desde = '', hasta = '' } = {}) => api.get('/v1/ventas/pagina', {
    params: { page, size, q: q || undefined, desde: desde || undefined, hasta: hasta || undefined },
  }),
  /**
   * Todas las ventas que cumplen el filtro, recorriendo las páginas de 100 (el
   * máximo que acepta el backend). Devuelve el arreglo, no la respuesta.
   */
  buscarTodas: async ({ q = '', desde = '', hasta = '' } = {}) => {
    const ventas = [];
    for (let page = 0; ; page += 1) {
      const { data } = await VentaService.buscarVentas({ page, size: 100, q, desde, hasta });
      ventas.push(...(data?.content || []));
      if (!data || data.last || page + 1 >= (data.totalPages || 0)) return ventas;
    }
  },
  getResumenReportes: () => api.get('/v1/ventas/reportes/resumen'),
  getVenta: (id) => api.get(`/v1/ventas/${id}`),
  deleteVenta: (id) => api.delete(`/v1/ventas/${id}`),
  /** Tracking: CONFIRMADO, PREPARANDO, EN_CAMINO o ENTREGADO. */
  cambiarEstadoEnvio: (id, estado) => api.put(`/v1/ventas/${id}/estado`, { estado }),
  /** El cliente cancela su pedido (solo confirmado o en preparación). */
  cancelarPedido: (id) => api.post(`/v1/ventas/${id}/cancelar`),
};

export default VentaService;
