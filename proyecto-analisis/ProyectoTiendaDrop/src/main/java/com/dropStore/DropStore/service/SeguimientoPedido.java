package com.dropStore.DropStore.service;

import com.dropStore.DropStore.Modelo.Venta;

import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * Estados de envio de un pedido y como pasar de uno a otro.
 *
 * El personal puede avanzar o retroceder el estado (por ejemplo, si marco
 * "Entregado" por error). Al avanzar se registra la fecha de cada paso que
 * aun no la tenga; al retroceder se borran las fechas de los pasos posteriores
 * para que la linea de tiempo del cliente no muestre algo que no ocurrio.
 */
public final class SeguimientoPedido {

    public static final String CONFIRMADO = "CONFIRMADO";
    public static final String PREPARANDO = "PREPARANDO";
    public static final String EN_CAMINO = "EN_CAMINO";
    public static final String ENTREGADO = "ENTREGADO";

    /** Fuera de la secuencia: el pedido se cancelo y su stock volvio al inventario. */
    public static final String CANCELADO = "CANCELADO";

    public static final List<String> ESTADOS = List.of(CONFIRMADO, PREPARANDO, EN_CAMINO, ENTREGADO);

    private SeguimientoPedido() {
    }

    /** Normaliza el texto recibido; devuelve null si no es un estado valido. */
    public static String normalizar(String estado) {
        if (estado == null) return null;
        String limpio = estado.trim().toUpperCase(Locale.ROOT);
        return ESTADOS.contains(limpio) ? limpio : null;
    }

    public static boolean estaCancelado(Venta venta) {
        return CANCELADO.equals(venta.getEstadoEnvio());
    }

    /**
     * Un pedido online se puede cancelar mientras no haya salido de la tienda:
     * confirmado o en preparacion. Despues ya va en camino o fue entregado.
     */
    public static boolean puedeCancelarse(Venta venta) {
        boolean online = venta.getTipo_venta() == null || "online".equalsIgnoreCase(venta.getTipo_venta().trim());
        String estado = venta.getEstadoEnvio();
        return online && (CONFIRMADO.equals(estado) || PREPARANDO.equals(estado));
    }

    public static void cancelar(Venta venta, Date ahora) {
        if (!puedeCancelarse(venta)) {
            throw new IllegalStateException("Este pedido ya no se puede cancelar.");
        }
        venta.setEstadoEnvio(CANCELADO);
        venta.setFechaCancelacion(ahora);
    }

    /** Estado inicial de una venta nueva: lo presencial se entrega en el acto. */
    public static void iniciar(Venta venta, Date ahora) {
        boolean online = venta.getTipo_venta() == null || "online".equalsIgnoreCase(venta.getTipo_venta().trim());
        cambiarEstado(venta, online ? CONFIRMADO : ENTREGADO, ahora);
    }

    public static void cambiarEstado(Venta venta, String estado, Date ahora) {
        int paso = ESTADOS.indexOf(estado);
        if (paso < 0) throw new IllegalArgumentException("Estado de envío no válido: " + estado);

        // Se guarda el estado primero: asi getFechaEntrega() devuelve la fecha
        // guardada y no la que deduce para ventas antiguas sin estado.
        venta.setEstadoEnvio(estado);
        venta.setFechaPreparacion(paso >= 1 ? primeraFecha(venta.getFechaPreparacion(), ahora) : null);
        venta.setFechaEnvio(paso >= 2 ? primeraFecha(venta.getFechaEnvio(), ahora) : null);
        venta.setFechaEntrega(paso >= 3 ? primeraFecha(venta.getFechaEntrega(), ahora) : null);
    }

    private static Date primeraFecha(Date existente, Date ahora) {
        return existente != null ? existente : ahora;
    }
}
