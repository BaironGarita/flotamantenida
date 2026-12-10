import { ordenResponseDto } from "../dtos/response.dto";
import { parseRangoFechasOpcional } from "../dtos/rango-fechas.dto";
import type { Request, Response } from "express";
import { ordenService } from "../services/orden.service";
import { parseId } from "../utils/parse-id";
import { buildPaginationMeta, getPaginationParams, sendPaginated, sendSuccess, sendCreated } from "../utils/http-response";
import { getAuthenticatedUser } from "../middlewares/auth.middleware";

export class OrdenController {
  listar = async (request: Request, response: Response) => {
    const user = getAuthenticatedUser(request);
    const { page, limit, skip } = getPaginationParams(request.query);
    const rango = parseRangoFechasOpcional(request.query);
    const filtroId = (clave: string, mensaje: string) => {
      const valor = request.query[clave];
      return valor === undefined ? undefined : parseId(valor, mensaje);
    };
    const { data, total } = await ordenService.listar(skip, limit, {
      estadoOrdenId: filtroId("estadoOrdenId", "ID de estado inválido"),
      tipoMantenimientoId: filtroId("tipoMantenimientoId", "ID de tipo de mantenimiento inválido"),
      prioridadId: filtroId("prioridadId", "ID de prioridad inválido"),
      activoId: filtroId("activoId", "ID de activo inválido"),
      usuarioSolicitanteId: user.role === "Solicitante/Consulta" ? user.id : undefined,
      ...(rango && { fechaSolicitud: { gte: rango.fechaInicio, lte: rango.fechaFin } }),
    });
    return sendPaginated(response, ordenResponseDto(data), buildPaginationMeta(total, page, limit));
  };

  listarPorUsuario = async (request: Request, response: Response) => {
    const user = getAuthenticatedUser(request);
    return sendSuccess(response, ordenResponseDto(await ordenService.listarPorUsuario(user.id)));
  };

  obtenerPorId = async (request: Request, response: Response) => {
    const user = getAuthenticatedUser(request);
    const resultado = await ordenService.obtenerPorId(
      parseId(request.params.id),
      user.role === "Solicitante/Consulta" ? user.id : undefined,
    );
    return sendSuccess(response, ordenResponseDto(resultado));
  };

  crear = async (request: Request, response: Response) => {
    const user = getAuthenticatedUser(request);
    return sendCreated(response, ordenResponseDto(await ordenService.crear({
      ...request.body,
      usuarioSolicitanteId: user.id,
    })), "Solicitud creada correctamente");
  };
  actualizar = async (request: Request, response: Response) => {
    const user = getAuthenticatedUser(request);
    return sendSuccess(response, ordenResponseDto(await ordenService.actualizar(
      parseId(request.params.id),
      request.body,
      user.role === "Solicitante/Consulta" ? user.id : undefined,
    )), "Solicitud actualizada correctamente");
  };

  diagnosticar = async (request: Request, response: Response) => {
    const user = getAuthenticatedUser(request);
    return sendSuccess(response, ordenResponseDto(await ordenService.diagnosticar(
      parseId(request.params.id), user.id, request.body,
    )), "Orden diagnosticada correctamente");
  };

  aprobar = async (request: Request, response: Response) => {
    const user = getAuthenticatedUser(request);
    return sendSuccess(response, ordenResponseDto(await ordenService.aprobar(
      parseId(request.params.id), user.id, request.body,
    )), "Orden aprobada correctamente");
  };

  rechazar = async (request: Request, response: Response) => {
    const user = getAuthenticatedUser(request);
    return sendSuccess(response, ordenResponseDto(await ordenService.rechazar(
      parseId(request.params.id), user.id, request.body,
    )), "Orden rechazada correctamente");
  };

  iniciar = async (request: Request, response: Response) => {
    const user = getAuthenticatedUser(request);
    return sendSuccess(response, ordenResponseDto(await ordenService.iniciar(
      parseId(request.params.id), user.id, request.body,
    )), "Orden iniciada correctamente");
  };

  reanudar = async (request: Request, response: Response) => {
    const user = getAuthenticatedUser(request);
    return sendSuccess(response, ordenResponseDto(await ordenService.reanudar(
      parseId(request.params.id), user.id, request.body,
    )), "Orden reanudada correctamente");
  };

  listarRepuestosPendientes = async (request: Request, response: Response) => {
    return sendSuccess(response, await ordenService.listarRepuestosPendientes(parseId(request.params.id)));
  };

  completar = async (request: Request, response: Response) => {
    const user = getAuthenticatedUser(request);
    return sendSuccess(response, ordenResponseDto(await ordenService.completar(
      parseId(request.params.id), user.id, request.body,
    )), "Orden completada correctamente");
  };

  cancelar = async (request: Request, response: Response) => {
    const user = getAuthenticatedUser(request);
    return sendSuccess(response, ordenResponseDto(await ordenService.cancelar(
      parseId(request.params.id), user.id, request.body,
    )), "Orden cancelada correctamente");
  };

  listarTecnicosElegibles = async (request: Request, response: Response) => {
    return sendSuccess(response, await ordenService.listarTecnicosElegibles(parseId(request.params.id)));
  };

  asignarTecnico = async (request: Request, response: Response) => {
    const user = getAuthenticatedUser(request);
    return sendCreated(response, ordenResponseDto(await ordenService.asignarTecnico(
      parseId(request.params.id), user.id, request.body.tecnicoId, request.body.fechaAsignacion,
    )), "Técnico asignado correctamente");
  };

  registrarHoras = async (request: Request, response: Response) => {
    return sendSuccess(response, ordenResponseDto(await ordenService.registrarHoras(
      parseId(request.params.id), parseId(request.params.tecnicoId), request.body.horasTrabajadas,
    )), "Horas registradas correctamente");
  };

  listarProveedoresRepuesto = async (request: Request, response: Response) => {
    return sendSuccess(response, await ordenService.listarProveedoresRepuesto(
      parseId(request.params.id), parseId(request.params.repuestoId),
    ));
  };

  registrarRepuesto = async (request: Request, response: Response) => {
    const user = getAuthenticatedUser(request);
    return sendCreated(response, ordenResponseDto(await ordenService.registrarRepuesto(
      parseId(request.params.id), user.id, request.body,
    )), "Repuesto registrado correctamente");
  };
}
