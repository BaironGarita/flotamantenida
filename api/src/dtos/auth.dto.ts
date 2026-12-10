import { z } from "zod";

export const loginSchema = z.object({
  correo: z.string().trim().email().max(150),
  contrasena: z.string().min(1).max(255),
}).strict();

export type LoginDto = z.infer<typeof loginSchema>;
