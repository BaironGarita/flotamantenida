import { z } from "zod";
import { isNotFutureDate } from "../utils/date-validation";

const id = z.number({ error: "Debe ser un ID numérico" })
  .int("Debe ser un número entero")
  .positive("Debe ser mayor que cero")
  .max(2147483647, "El ID está fuera del rango permitido");

export const lecturaPreventivaSchema = z.object({
  kilometraje: z.number({ error: "El kilometraje debe ser numérico" })
    .int("El kilometraje debe ser un número entero")
    .min(0, "El kilometraje no puede ser negativo")
    .max(4294967295, "El kilometraje está fuera del rango permitido"),
  fechaLectura: z.iso.date({ error: "La fecha de lectura debe tener formato YYYY-MM-DD" })
    .refine(value => isNotFutureDate(value), "La fecha de lectura no puede ser futura").optional(),
}).strict();

export const crearOrdenPreventivaSchema = z.object({
  tipoMantenimientoId: id,
}).strict();

export type LecturaPreventivaDto = z.infer<typeof lecturaPreventivaSchema>;
export type CrearOrdenPreventivaDto = z.infer<typeof crearOrdenPreventivaSchema>;
