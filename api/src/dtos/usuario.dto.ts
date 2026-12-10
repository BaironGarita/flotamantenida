import { z } from "zod";

const id = z.number().int().positive().max(2147483647);
const password = z.string()
  .min(12, "La contraseña debe tener al menos 12 caracteres")
  .max(255)
  .regex(/[a-z]/, "La contraseña debe incluir una letra minúscula")
  .regex(/[A-Z]/, "La contraseña debe incluir una letra mayúscula")
  .regex(/[0-9]/, "La contraseña debe incluir un número");

export const listarUsuariosQuerySchema = z.object({
  rolId: z.coerce.number().int().positive().optional(),
  activo: z.enum(["true", "false"]).transform(value => value === "true").optional(),
  busqueda: z.string().trim().max(150).optional(),
}).strict();

export const crearUsuarioSchema = z.object({
  nombreCompleto: z.string().trim().min(3).max(150),
  correo: z.string().trim().email().max(150).transform(value => value.toLowerCase()),
  rolId: id,
  contrasena: password,
}).strict();

export const actualizarUsuarioSchema = z.object({
  nombreCompleto: z.string().trim().min(3).max(150).optional(),
  rolId: id.optional(),
  contrasena: password.optional(),
}).strict().refine(value => Object.keys(value).length > 0, "Debe enviar al menos un campo para actualizar");

export const actualizarEstadoUsuarioSchema = z.object({
  activo: z.boolean(),
}).strict();

export type ListarUsuariosQuery = z.infer<typeof listarUsuariosQuerySchema>;
export type CrearUsuarioDto = z.infer<typeof crearUsuarioSchema>;
export type ActualizarUsuarioDto = z.infer<typeof actualizarUsuarioSchema>;
export type ActualizarEstadoUsuarioDto = z.infer<typeof actualizarEstadoUsuarioSchema>;
