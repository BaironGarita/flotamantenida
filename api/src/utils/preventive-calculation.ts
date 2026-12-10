export type EstadoPreventivo = "SIN_LECTURAS" | "AL_DIA" | "PROXIMO" | "VENCIDO";

export interface ResultadoCalculoPreventivo {
  estado: EstadoPreventivo;
  kilometrajeActual: number | null;
  kilometrajeBase: number;
  usoAcumuladoKm: number | null;
  umbralKm: number;
  porcentajeUso: number | null;
  porcentajeAviso: number;
}

export function calcularEstadoPreventivo(
  kilometrajeActual: number | null,
  kilometrajeBase: number,
  umbralKm: number,
  porcentajeAviso: number,
): ResultadoCalculoPreventivo {
  if (!Number.isSafeInteger(kilometrajeBase) || kilometrajeBase < 0
    || !Number.isSafeInteger(umbralKm) || umbralKm <= 0
    || !Number.isInteger(porcentajeAviso) || porcentajeAviso < 1 || porcentajeAviso > 100) {
    throw new TypeError("La regla preventiva no es válida");
  }
  if (kilometrajeActual === null) {
    return {
      estado: "SIN_LECTURAS",
      kilometrajeActual: null,
      kilometrajeBase,
      usoAcumuladoKm: null,
      umbralKm,
      porcentajeUso: null,
      porcentajeAviso,
    };
  }
  if (!Number.isSafeInteger(kilometrajeActual) || kilometrajeActual < kilometrajeBase) {
    throw new TypeError("La lectura preventiva no puede ser menor que la lectura base");
  }

  const usoAcumuladoKm = kilometrajeActual - kilometrajeBase;
  const porcentajeUso = Math.round(usoAcumuladoKm * 10000 / umbralKm) / 100;
  const estado = usoAcumuladoKm >= umbralKm
    ? "VENCIDO"
    : usoAcumuladoKm * 100 >= umbralKm * porcentajeAviso
      ? "PROXIMO"
      : "AL_DIA";

  return {
    estado,
    kilometrajeActual,
    kilometrajeBase,
    usoAcumuladoKm,
    umbralKm,
    porcentajeUso,
    porcentajeAviso,
  };
}
