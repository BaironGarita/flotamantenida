import type { Request, Response } from "express";
import { parseRangoFechas, parseRangoFechasOpcional } from "../dtos/rango-fechas.dto";
import { reporteCostosCategoriaService } from "../services/reporte-costos-categoria.service";
import { reporteExcelService } from "../services/reporte-excel.service";
import { reporteDashboardService } from "../services/reporte-dashboard.service";
import { reporteCostosOrdenService } from "../services/reporte-costos-orden.service";
import { parseId } from "../utils/parse-id";
import { sendSuccess } from "../utils/http-response";

export class ReporteController {
  dashboard = async (request: Request, response: Response) => {
    const rango = parseRangoFechasOpcional(request.query);
    return sendSuccess(response, await reporteDashboardService.consultar(rango));
  };

  dashboardOrdenes = async (request: Request, response: Response) => {
    const rango = parseRangoFechasOpcional(request.query);
    return sendSuccess(response, await reporteDashboardService.consultarOrdenes(rango));
  };

  dashboardPreventivo = async (_request: Request, response: Response) =>
    sendSuccess(response, await reporteDashboardService.consultarPreventivo());

  dashboardStock = async (_request: Request, response: Response) =>
    sendSuccess(response, await reporteDashboardService.consultarStock());

  costosOrden = async (request: Request, response: Response) => {
    return sendSuccess(
      response,
      await reporteCostosOrdenService.consultar(parseId(request.params.id)),
    );
  };

  costosCategoriaExcel = async (request: Request, response: Response): Promise<void> => {
    const rango = parseRangoFechas(request.query);
    const datos = await reporteCostosCategoriaService.consultar(rango);
    response
      .status(200)
      .type("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
      .setHeader("Content-Disposition", `attachment; filename="costos-categoria-${rango.fechaInicio.toISOString().slice(0, 10)}-${rango.fechaFin.toISOString().slice(0, 10)}.xlsx"`)
      .setHeader("Cache-Control", "no-store");
    await reporteExcelService.escribir(response, datos);
  };
}
