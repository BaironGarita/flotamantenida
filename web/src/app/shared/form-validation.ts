export interface FormIssue {
  label: string;
  message: string;
}
interface FieldState {
  invalid(): boolean;
  errors(): readonly { message?: string }[];
}
export function formIssues(fields: readonly { label: string; state: FieldState }[]): FormIssue[] {
  return fields
    .filter((field) => field.state.invalid())
    .map(({ label, state }) => ({
      label,
      message: state.errors()[0]?.message ?? 'Revisá este campo.',
    }));
}
export function textIssue(value: string, minimum: number, maximum: number, optional = false) {
  const length = value.trim().length;
  if (optional && length === 0) return undefined;
  return length < minimum || length > maximum
    ? {
        kind: 'length',
        message: `Ingrese de ${minimum} a ${maximum} caracteres, sin contar espacios al inicio o final.`,
      }
    : undefined;
}
export function integerIssue(value: number, minimum: number, maximum: number) {
  return !Number.isInteger(value) || value < minimum || value > maximum
    ? { kind: 'integer', message: `Ingrese un número entero entre ${minimum} y ${maximum}.` }
    : undefined;
}
export function moneyIssue(value: number, maximum: number) {
  return !Number.isFinite(value) ||
    value <= 0 ||
    value > maximum ||
    Number(value.toFixed(2)) !== value
    ? {
        kind: 'money',
        message: `Ingrese un monto mayor que cero, con máximo dos decimales y hasta ${maximum}.`,
      }
    : undefined;
}
export function localCalendarDate(today = new Date()): string {
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}

export function nonFutureDateIssue(value: string, today = new Date()) {
  return !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(Date.parse(value + 'T00:00:00Z')) ||
    new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) !== value ||
    value > localCalendarDate(today)
    ? { kind: 'date', message: 'Ingrese una fecha válida que no sea futura.' }
    : undefined;
}
