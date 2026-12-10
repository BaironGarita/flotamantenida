import type { Request, Response } from "express";
import { historialEstadoOrdenService } from "../services/historial-estado-orden.service";
import { parseId } from "../utils/parse-id";
import { sendSuccess } from "../utils/http-response";
import { getAuthenticatedUser } from "../middlewares/auth.middleware";

export class HistorialEstadoOrdenController {
  listar = async (request: Request, response: Response) => {
    const user = getAuthenticatedUser(request);
    const resultado = await historialEstadoOrdenService.listar(
      user.role === "Solicitante/Consulta" ? user.id : undefined,
    );
    return sendSuccess(response, resultado);
  };

  obtenerPorId = async (request: Request, response: Response) => {
    const user = getAuthenticatedUser(request);
    const resultado = await historialEstadoOrdenService.obtenerPorId(
      parseId(request.params.id),
      user.role === "Solicitante/Consulta" ? user.id : undefined,
    );
    return sendSuccess(response, resultado);
  };
}
