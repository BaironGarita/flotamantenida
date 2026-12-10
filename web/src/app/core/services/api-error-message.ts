interface ValidationError {
  field: string;
  message: string;
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
function isApiError(value: unknown, status: number): value is Record<string, unknown> {
  return isRecord(value) && value['success'] === false && value['statusCode'] === status;
}
export function apiErrorMessage(status: number, body: unknown): string {
  if (status === 0)
    return 'No se pudo conectar con el servidor. Verificá la conexión e intentá nuevamente.';
  if (status >= 500) return 'El servidor no pudo completar la operación. Intentá nuevamente.';
  if (isApiError(body, status) && typeof body['message'] === 'string' && body['message'].trim()) {
    return body['message'];
  }
  if (status === 404) return 'El registro solicitado no fue encontrado.';
  return 'No se pudo completar la operación. Intentá nuevamente.';
}
export function apiValidationErrors(status: number, body: unknown): ValidationError[] {
  if (
    ![400, 409].includes(status) ||
    !isApiError(body, status) ||
    !Array.isArray(body['validationErrors'])
  )
    return [];
  return body['validationErrors'].filter(
    (item: unknown): item is ValidationError =>
      isRecord(item) &&
      typeof item['field'] === 'string' &&
      !!item['field'].trim() &&
      typeof item['message'] === 'string' &&
      !!item['message'].trim(),
  );
}
