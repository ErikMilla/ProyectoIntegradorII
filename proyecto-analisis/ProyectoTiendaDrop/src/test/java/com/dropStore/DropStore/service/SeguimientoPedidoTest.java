package com.dropStore.DropStore.service;

import com.dropStore.DropStore.Modelo.Venta;
import org.junit.jupiter.api.Test;

import java.util.Date;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

class SeguimientoPedidoTest {

    private final Date lunes = new Date(1_700_000_000_000L);
    private final Date martes = new Date(1_700_086_400_000L);

    private Venta venta(String tipo) {
        Venta venta = new Venta();
        venta.setTipo_venta(tipo);
        venta.setFecha(lunes);
        return venta;
    }

    @Test
    void unaVentaOnlineEmpiezaConfirmadaYUnaPresencialEntregada() {
        Venta online = venta("Online");
        SeguimientoPedido.iniciar(online, lunes);
        assertEquals("CONFIRMADO", online.getEstadoEnvio());
        assertNull(online.getFechaEntrega());

        Venta presencial = venta("Presencial");
        SeguimientoPedido.iniciar(presencial, lunes);
        assertEquals("ENTREGADO", presencial.getEstadoEnvio());
        assertEquals(lunes, presencial.getFechaEntrega());
    }

    @Test
    void avanzarRegistraLaFechaDeCadaPasoSinPisarLasAnteriores() {
        Venta pedido = venta("Online");
        SeguimientoPedido.iniciar(pedido, lunes);

        SeguimientoPedido.cambiarEstado(pedido, "PREPARANDO", lunes);
        SeguimientoPedido.cambiarEstado(pedido, "EN_CAMINO", martes);

        assertEquals("EN_CAMINO", pedido.getEstadoEnvio());
        assertEquals(lunes, pedido.getFechaPreparacion());
        assertEquals(martes, pedido.getFechaEnvio());
        assertNull(pedido.getFechaEntrega());
    }

    @Test
    void retrocederBorraLasFechasDeLosPasosPosteriores() {
        Venta pedido = venta("Online");
        SeguimientoPedido.cambiarEstado(pedido, "ENTREGADO", lunes);

        SeguimientoPedido.cambiarEstado(pedido, "PREPARANDO", martes);

        assertEquals("PREPARANDO", pedido.getEstadoEnvio());
        assertNotNull(pedido.getFechaPreparacion());
        assertNull(pedido.getFechaEnvio());
        assertNull(pedido.getFechaEntrega());
    }

    @Test
    void lasVentasAntiguasSinEstadoTienenUnValorPorDefecto() {
        assertEquals("CONFIRMADO", venta("Online").getEstadoEnvio());
        Venta presencial = venta("Presencial");
        assertEquals("ENTREGADO", presencial.getEstadoEnvio());
        assertEquals(lunes, presencial.getFechaEntrega());
    }

    @Test
    void soloAceptaEstadosConocidos() {
        assertEquals("EN_CAMINO", SeguimientoPedido.normalizar(" en_camino "));
        assertNull(SeguimientoPedido.normalizar("PERDIDO"));
        assertThrows(IllegalArgumentException.class,
                () -> SeguimientoPedido.cambiarEstado(venta("Online"), "PERDIDO", lunes));
    }
}
