package com.dropStore.DropStore.controlador;

import com.dropStore.DropStore.Modelo.Usuario;
import com.dropStore.DropStore.Modelo.Venta;
import com.dropStore.DropStore.Repositorio.VentaRepository;
import com.dropStore.DropStore.config.SecurityConfig;
import com.dropStore.DropStore.security.SessionUser;
import com.dropStore.DropStore.service.IVentaService;
import com.dropStore.DropStore.service.ReporteService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Date;
import java.util.List;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Cambio del estado de envío (tracking): solo el personal puede hacerlo. */
@WebMvcTest(VentaController.class)
@Import(SecurityConfig.class)
class VentaEstadoEnvioTest {

    @Autowired MockMvc mvc;
    @MockitoBean IVentaService ventaService;
    @MockitoBean VentaRepository ventaRepository;
    @MockitoBean ReporteService reporteService;

    private static UsernamePasswordAuthenticationToken sesion(long id, String rol) {
        return new UsernamePasswordAuthenticationToken(new SessionUser(id, rol.toLowerCase() + "@drop.local", rol),
                null, List.of(new SimpleGrantedAuthority("ROLE_" + rol)));
    }

    private Venta pedidoOnline() {
        Venta venta = new Venta();
        venta.setTipo_venta("Online");
        venta.setFecha(new Date());
        return venta;
    }

    @Test
    void elPersonalPuedeMarcarUnPedidoEnCamino() throws Exception {
        when(ventaRepository.findById(5L)).thenReturn(Optional.of(pedidoOnline()));
        when(ventaRepository.save(any(Venta.class))).thenAnswer(invocacion -> invocacion.getArgument(0));

        mvc.perform(put("/api/v1/ventas/5/estado")
                        .with(authentication(sesion(1L, "VENDEDOR"))).with(csrf())
                        .contentType("application/json")
                        .content("{\"estado\":\"EN_CAMINO\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estadoEnvio").value("EN_CAMINO"))
                .andExpect(jsonPath("$.fechaEnvio").exists());
    }

    @Test
    void unClienteNoPuedeCambiarElEstadoDeSuPedido() throws Exception {
        mvc.perform(put("/api/v1/ventas/5/estado")
                        .with(authentication(sesion(9L, "CLIENTE"))).with(csrf())
                        .contentType("application/json")
                        .content("{\"estado\":\"ENTREGADO\"}"))
                .andExpect(status().isForbidden());

        verify(ventaRepository, never()).save(any(Venta.class));
    }

    @Test
    void rechazaUnEstadoDesconocido() throws Exception {
        mvc.perform(put("/api/v1/ventas/5/estado")
                        .with(authentication(sesion(1L, "ADMIN"))).with(csrf())
                        .contentType("application/json")
                        .content("{\"estado\":\"PERDIDO\"}"))
                .andExpect(status().isBadRequest());

        verify(ventaRepository, never()).save(any(Venta.class));
    }

    private Venta pedidoDe(long usuarioId, String estado) {
        Usuario dueno = new Usuario();
        dueno.setId(usuarioId);
        Venta venta = pedidoOnline();
        venta.setUsuario(dueno);
        venta.setEstadoEnvio(estado);
        return venta;
    }

    @Test
    void elClienteDuenoPuedeCancelarSuPedidoEnPreparacion() throws Exception {
        Venta pedido = pedidoDe(9L, "PREPARANDO");
        when(ventaRepository.findById(5L)).thenReturn(Optional.of(pedido));
        when(ventaService.cancelarVenta(5L)).thenAnswer(invocacion -> {
            pedido.setEstadoEnvio("CANCELADO");
            return pedido;
        });

        mvc.perform(post("/api/v1/ventas/5/cancelar").with(authentication(sesion(9L, "CLIENTE"))).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estadoEnvio").value("CANCELADO"));
    }

    @Test
    void unClienteNoPuedeCancelarElPedidoDeOtro() throws Exception {
        when(ventaRepository.findById(5L)).thenReturn(Optional.of(pedidoDe(9L, "CONFIRMADO")));

        mvc.perform(post("/api/v1/ventas/5/cancelar").with(authentication(sesion(10L, "CLIENTE"))).with(csrf()))
                .andExpect(status().isForbidden());
        verify(ventaService, never()).cancelarVenta(any());
    }

    @Test
    void unPedidoEnCaminoNoSePuedeCancelar() throws Exception {
        when(ventaRepository.findById(5L)).thenReturn(Optional.of(pedidoDe(9L, "EN_CAMINO")));

        mvc.perform(post("/api/v1/ventas/5/cancelar").with(authentication(sesion(9L, "CLIENTE"))).with(csrf()))
                .andExpect(status().isConflict());
        verify(ventaService, never()).cancelarVenta(any());
    }

    @Test
    void elEstadoDeUnPedidoCanceladoYaNoCambia() throws Exception {
        when(ventaRepository.findById(5L)).thenReturn(Optional.of(pedidoDe(9L, "CANCELADO")));

        mvc.perform(put("/api/v1/ventas/5/estado")
                        .with(authentication(sesion(1L, "ADMIN"))).with(csrf())
                        .contentType("application/json")
                        .content("{\"estado\":\"EN_CAMINO\"}"))
                .andExpect(status().isConflict());
    }
}
