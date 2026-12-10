// Compara fechas ISO de calendario con el día local del servidor, sin desplazarlo a UTC.
function localDate(today: Date): string {
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}

export function isNotFutureDate(value: string, today = new Date()): boolean {
  return value <= localDate(today);
}

export function isNotPastDate(value: string, today = new Date()): boolean {
  return value >= localDate(today);
}
