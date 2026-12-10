import type { Request, Response } from "express";
import { usuarioService } from "../services/usuario.service";
import { parseId } from "../utils/parse-id";
import { sendCreated, sendSuccess } from "../utils/http-response";
import {
  listarUsuariosQuerySchema,
} from "../dtos/usuario.dto";
import { AppError } from "../utils/app-error";

export class UsuarioController {
  listar = async (request: Request, response: Response) => {
    const parsed = listarUsuariosQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      throw AppError.badRequest("Filtros de usuario inválidos", parsed.error.issues.map(issue => ({
        field: issue.path.join(".") || "query",
        message: issue.message,
      })));
    }
    const resultado = await usuarioService.listar(parsed.data);
    return sendSuccess(response, resultado);
  };

  obtenerPorId = async (request: Request, response: Response) => {
    const resultado = await usuarioService.obtenerPorId(parseId(request.params.id));
    return sendSuccess(response, resultado);
  };

  crear = async (request: Request, response: Response) =>
    sendCreated(response, await usuarioService.crear(request.body), "Usuario creado correctamente");

  actualizar = async (request: Request, response: Response) =>
    sendSuccess(response, await usuarioService.actualizar(parseId(request.params.id), request.body), "Usuario actualizado correctamente");

  actualizarEstado = async (request: Request, response: Response) =>
    sendSuccess(response, await usuarioService.actualizarEstado(parseId(request.params.id), request.body), "Estado del usuario actualizado correctamente");
}
