import type { Request, Response } from "express";
import { historialEstadoActivoService } from "../services/historial-estado-activo.service";
import { parseId } from "../utils/parse-id";
import { sendSuccess } from "../utils/http-response";
import { getAuthenticatedUser } from "../middlewares/auth.middleware";

export class HistorialEstadoActivoController {
  listar = async (request: Request, response: Response) => {
    const user = getAuthenticatedUser(request);
    const resultado = await historialEstadoActivoService.listar(
      user.role === "Solicitante/Consulta" ? user.id : undefined,
    );
    return sendSuccess(response, resultado);
  };

  obtenerPorId = async (request: Request, response: Response) => {
    const user = getAuthenticatedUser(request);
    const resultado = await historialEstadoActivoService.obtenerPorId(
      parseId(request.params.id),
      user.role === "Solicitante/Consulta" ? user.id : undefined,
    );
    return sendSuccess(response, resultado);
  };
}
