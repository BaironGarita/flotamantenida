import { activoResponseDto } from "../dtos/response.dto";
import type { Request, Response } from "express";
import { activoService } from "../services/activo.service";
import { parseId } from "../utils/parse-id";
import { sendSuccess, sendCreated, getPaginationParams, buildPaginationMeta, sendPaginated } from "../utils/http-response";
import { getAuthenticatedUser } from "../middlewares/auth.middleware";

export class ActivoController {
  listar = async (request: Request, response: Response) => {
    const { page, limit, skip } = getPaginationParams(request.query);
    const parseOptionalId = (value: unknown, message: string) => value === undefined ? undefined : parseId(value, message);
    const categoriaId = parseOptionalId(request.query.categoriaId, "ID de categoría inválido");
    const estadoActivoId = parseOptionalId(request.query.estadoActivoId, "ID de estado inválido");
    const { data, total } = await activoService.listar(skip, limit, categoriaId, estadoActivoId);
    return sendPaginated(response, activoResponseDto(data), buildPaginationMeta(total, page, limit));
  };

  obtenerPorId = async (request: Request, response: Response) => {
    const user = getAuthenticatedUser(request);
    const resultado = await activoService.obtenerPorId(
      parseId(request.params.id),
      user.role === "Solicitante/Consulta" ? user.id : undefined,
    );
    return sendSuccess(response, activoResponseDto(resultado));
  };

  crear = async (request: Request, response: Response) => {
    return sendCreated(response, activoResponseDto(await activoService.crear(request.body)), "Vehículo creado correctamente");
  };
  actualizar = async (request: Request, response: Response) => {
    const usuarioId = getAuthenticatedUser(request).id;
    return sendSuccess(response, activoResponseDto(await activoService.actualizar(parseId(request.params.id), request.body, usuarioId)), "Vehículo actualizado correctamente");
  };
  cambiarEstado = async (request: Request, response: Response) => {
    const usuarioId = getAuthenticatedUser(request).id;
    const activo = await activoService.cambiarEstadoAdministrativo(parseId(request.params.id), request.body.estadoActivoId, usuarioId);
    return sendSuccess(response, activoResponseDto(activo), "Estado administrativo actualizado correctamente");
  };
  darDeBaja = async (request: Request, response: Response) => {
    const usuarioId = getAuthenticatedUser(request).id;
    const activo = await activoService.darDeBaja(parseId(request.params.id), usuarioId);
    return sendSuccess(response, activoResponseDto(activo), "Vehículo dado de baja correctamente");
  };
}
