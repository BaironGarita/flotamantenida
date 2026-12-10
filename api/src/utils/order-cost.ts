function record(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new TypeError("El detalle de costo de la orden no es válido");
  }
  return value as Record<string, unknown>;
}

function decimalToCents(value: unknown): bigint {
  const raw = typeof value === "number" || typeof value === "string"
    ? String(value)
    : typeof value === "object" && value !== null && "toString" in value
      && typeof value.toString === "function"
      ? value.toString()
      : null;
  const match = raw?.match(/^(-?)(\d+)(?:\.(\d{1,2}))?$/);
  if (!match || match[2] === undefined) throw new TypeError("El importe de la orden no es válido");

  const sign = match[1] === "-" ? -1n : 1n;
  const whole = BigInt(match[2]);
  const fraction = BigInt((match[3] ?? "").padEnd(2, "0"));
  return sign * (whole * 100n + fraction);
}

export function calcularCostoAcumuladoCentimos(tecnicos: readonly unknown[], repuestos: readonly unknown[]): bigint {
  const costoManoObra = tecnicos.reduce<bigint>((total, item) => {
    const asignacion = record(item);
    const horas = decimalToCents(asignacion.horasTrabajadas);
    const tarifa = decimalToCents(asignacion.tarifaHoraAplicada);
    return total + (horas * tarifa + 50n) / 100n;
  }, 0n);

  const costoRepuestos = repuestos.reduce<bigint>((total, item) => {
    const uso = record(item);
    if (uso.pendiente === true) return total;
    if (typeof uso.cantidad !== "number" || !Number.isSafeInteger(uso.cantidad) || uso.cantidad < 0) {
      throw new TypeError("La cantidad de repuesto de la orden no es válida");
    }
    return total + BigInt(uso.cantidad) * decimalToCents(uso.costoUnitario);
  }, 0n);

  return costoManoObra + costoRepuestos;
}

export function sumarHorasTrabajadas(tecnicos: readonly unknown[]): string {
  return costoEnMoneda(tecnicos.reduce<bigint>(
    (total, item) => total + decimalToCents(record(item).horasTrabajadas), 0n,
  ));
}

export function costoEnMoneda(centimos: bigint): string {
  const sign = centimos < 0n ? "-" : "";
  const absolute = centimos < 0n ? -centimos : centimos;
  const whole = absolute / 100n;
  const fraction = (absolute % 100n).toString().padStart(2, "0");
  return `${sign}${whole}.${fraction}`;
}

export function calcularCostoAcumulado(tecnicos: readonly unknown[], repuestos: readonly unknown[]): string {
  return costoEnMoneda(calcularCostoAcumuladoCentimos(tecnicos, repuestos));
}
