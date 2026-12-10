import { z } from "zod";
import { isNotFutureDate, isNotPastDate } from "../utils/date-validation";
const id = z.number({ error: "Debe ser un ID numérico" }).int("Debe ser un número entero").positive("Debe ser mayor que cero").max(2147483647, "El ID está fuera del rango permitido");
const fields = z.object({
  codigo: z.string({ error: "Debe ser un texto" }).trim().regex(/^OM-\d{4}-\d{4}$/, "El código debe tener formato OM-2026-0001").max(20, "No puede superar 20 caracteres"),
  activoId: id,
  tipoMantenimientoId: id,
  prioridadId: id.nullable().optional(),
  usuarioSolicitanteId: id.optional(),
  motivo: z.string({ error: "Debe ser un texto" }).trim().min(10, "Debe tener al menos 10 caracteres").max(500, "No puede superar 500 caracteres"),
  kilometrajeAlSolicitar: z.number({ error: "Debe ser un número" }).int("Debe ser un número entero").min(0, "No se permiten valores negativos").max(4294967295, "El kilometraje está fuera del rango permitido"),
  fechaProgramada: z.iso.date({ error: "La fecha debe tener formato YYYY-MM-DD y ser válida" }).nullable().optional(),
  // El servidor fija Solicitada. No se acepta otro estado ni datos de ejecución.
  estadoOrdenId: z.literal(1, { error: "La solicitud debe crearse en estado Solicitada (1)" }).optional(),
}).strict();
export const createOrdenSchema = fields.partial({ codigo: true, kilometrajeAlSolicitar: true });
export const updateOrdenSchema = fields.partial().omit({ usuarioSolicitanteId: true }).refine(
  data => Object.keys(data).length > 0, "Debe enviar al menos un campo para actualizar",
);
export type CreateOrdenDto = z.infer<typeof createOrdenSchema>;
export type UpdateOrdenDto = z.infer<typeof updateOrdenSchema>;

const observation = z.string({ error: "Debe ser un texto" }).trim().min(3, "Debe tener al menos 3 caracteres").max(500, "No puede superar 500 caracteres");

export const diagnosticarOrdenSchema = z.object({
  diagnostico: z.string({ error: "Debe ser un texto" }).trim().min(10, "Debe tener al menos 10 caracteres").max(1000, "No puede superar 1000 caracteres"),
  prioridadId: id,
  observacion: observation.optional(),
}).strict();

export const aprobarOrdenSchema = z.object({
  fechaProgramada: z.iso.date({ error: "La fecha debe tener formato YYYY-MM-DD y ser válida" })
    .refine(value => isNotPastDate(value), "La fecha programada no puede ser anterior a hoy"),
  observacion: observation.optional(),
}).strict();

export const rechazarOrdenSchema = z.object({
  observacion: observation.optional(),
}).strict();

export const iniciarOrdenSchema = z.object({
  observacion: observation.optional(),
}).strict();

export const reanudarOrdenSchema = z.object({
  observacion: observation.optional(),
}).strict();

export const completarOrdenSchema = z.object({
  observacion: observation.optional(),
}).strict();

export const cancelarOrdenSchema = z.object({
  observacion: observation,
}).strict();

export type DiagnosticarOrdenDto = z.infer<typeof diagnosticarOrdenSchema>;
export type AprobarOrdenDto = z.infer<typeof aprobarOrdenSchema>;
export type RechazarOrdenDto = z.infer<typeof rechazarOrdenSchema>;
export const asignarTecnicoOrdenSchema = z.object({
  tecnicoId: id,
  fechaAsignacion: z.iso.date().refine(value => isNotFutureDate(value), "La fecha de asignación no puede ser futura").optional(),
}).strict();

export const registrarHorasOrdenSchema = z.object({
  horasTrabajadas: z.number({ error: "Las horas deben ser numéricas" })
    .positive("Las horas deben ser mayores que cero")
    .multipleOf(0.01, "Solo se permiten dos decimales")
    .max(9999.99, "Las horas están fuera del rango permitido"),
}).strict();

export const registrarRepuestoOrdenSchema = z.object({
  repuestoId: id,
  proveedorId: id,
  cantidad: z.number({ error: "La cantidad debe ser numérica" })
    .int("La cantidad debe ser un número entero")
    .positive("La cantidad debe ser mayor que cero")
    .max(4294967295, "La cantidad está fuera del rango permitido"),
}).strict();
