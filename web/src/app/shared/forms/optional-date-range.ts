export function optionalDateRangeError(fechaInicio: string, fechaFin: string): string | null {
  if (!fechaInicio && !fechaFin) return null;
  if (!fechaInicio || !fechaFin) return 'Ingresá ambas fechas para filtrar.';
  if (fechaInicio > fechaFin) return 'La fecha de fin debe ser igual o posterior a la fecha de inicio.';
  return null;
}
