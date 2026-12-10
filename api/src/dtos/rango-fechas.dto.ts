import { z } from "zod";
import { AppError } from "../utils/app-error";

const fechasSchema = z.object({
  fechaInicio: z.iso.date("La fecha de inicio debe tener formato YYYY-MM-DD y ser válida"),
  fechaFin: z.iso.date("La fecha de fin debe tener formato YYYY-MM-DD y ser válida"),
}).strict().superRefine(({ fechaInicio, fechaFin }, context) => {
  if (fechaInicio > fechaFin) {
    context.addIssue({
      code: "custom",
      path: ["fechaFin"],
      message: "La fecha de fin debe ser igual o posterior a la fecha de inicio",
    });
  }
});

export function parseRangoFechas(query: unknown) {
  const result = fechasSchema.safeParse(query);
  if (!result.success) {
    throw AppError.badRequest("Parámetros de fecha inválidos", result.error.issues.map(issue => ({
      field: issue.path.join(".") || "query",
      message: issue.message,
    })));
  }

  return {
    fechaInicio: new Date(`${result.data.fechaInicio}T00:00:00.000Z`),
    fechaFin: new Date(`${result.data.fechaFin}T23:59:59.999Z`),
  };
}

export function parseRangoFechasOpcional(query: Record<string, unknown>) {
  const { fechaInicio, fechaFin } = query;
  return fechaInicio === undefined && fechaFin === undefined
    ? undefined
    : parseRangoFechas({ fechaInicio, fechaFin });
}

export type RangoFechas = ReturnType<typeof parseRangoFechas>;
