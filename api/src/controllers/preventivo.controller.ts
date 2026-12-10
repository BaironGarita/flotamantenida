import type { Request, Response } from "express";
import { getAuthenticatedUser } from "../middlewares/auth.middleware";
import { preventivoService } from "../services/preventivo.service";
import { parseId } from "../utils/parse-id";
import { sendCreated, sendSuccess } from "../utils/http-response";

export class PreventivoController {
  listarTipos = async (_request: Request, response: Response) => {
    return sendSuccess(response, await preventivoService.listarTipos());
  };

  obtenerActivo = async (request: Request, response: Response) => {
    return sendSuccess(response, await preventivoService.obtenerActivo(parseId(request.params.activoId)));
  };

  registrarLectura = async (request: Request, response: Response) => {
    const user = getAuthenticatedUser(request);
    return sendCreated(
      response,
      await preventivoService.registrarLectura(parseId(request.params.activoId), user.id, request.body),
      "Lectura preventiva registrada correctamente",
    );
  };

  evaluar = async (request: Request, response: Response) => {
    const user = getAuthenticatedUser(request);
    return sendSuccess(response, await preventivoService.evaluar(user.id), "Evaluación preventiva completada");
  };

  obtenerUltimaEvaluacion = async (_request: Request, response: Response) => {
    return sendSuccess(response, await preventivoService.obtenerUltimaEvaluacion());
  };

  generarOrden = async (request: Request, response: Response) => {
    const user = getAuthenticatedUser(request);
    return sendCreated(
      response,
      await preventivoService.generarOrden(parseId(request.params.activoId), user.id, request.body),
      "Orden preventiva generada correctamente",
    );
  };
}
