package com.dropStore.DropStore.service;

import java.util.regex.Pattern;

/**
 * Reglas de formato para documentos y celulares (Peru).
 *
 * - DNI: exactamente 8 digitos.
 * - RUC: exactamente 11 digitos (solo se acepta en el panel, donde el campo es "DNI/RUC").
 * - Celular: 9 digitos y empieza con 9.
 */
public final class ValidacionDocumentos {

    private static final Pattern DNI = Pattern.compile("\\d{8}");
    private static final Pattern DNI_O_RUC = Pattern.compile("\\d{8}|\\d{11}");
    private static final Pattern CELULAR = Pattern.compile("9\\d{8}");

    private ValidacionDocumentos() {
    }

    public static boolean esDni(String valor) {
        return valor != null && DNI.matcher(valor).matches();
    }

    public static boolean esDniORuc(String valor) {
        return valor != null && DNI_O_RUC.matcher(valor).matches();
    }

    public static boolean esCelular(String valor) {
        return valor != null && CELULAR.matcher(valor).matches();
    }

    /** Quita espacios; un texto vacio se trata como "sin dato" (null). */
    public static String normalizar(String valor) {
        if (valor == null) return null;
        String limpio = valor.trim();
        return limpio.isEmpty() ? null : limpio;
    }
}
