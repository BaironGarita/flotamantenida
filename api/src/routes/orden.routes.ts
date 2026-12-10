import { Router } from "express";
import { OrdenController } from "../controllers/orden.controller";
import { asyncHandler } from "../utils/async-handler.middleware";

import { validateRequest } from "../middlewares/validate-request.middleware";
import {
  createOrdenSchema,
  updateOrdenSchema,
  diagnosticarOrdenSchema,
  aprobarOrdenSchema,
  rechazarOrdenSchema,
  iniciarOrdenSchema,
  reanudarOrdenSchema,
  completarOrdenSchema,
  cancelarOrdenSchema,
  asignarTecnicoOrdenSchema,
  registrarHorasOrdenSchema,
  registrarRepuestoOrdenSchema,
} from "../dtos/orden.dto";
import { authorizeRoles } from "../middlewares/auth.middleware";

export class OrdenRoutes {
  static get routes(): Router {
    const router = Router();
    const controller = new OrdenController();
    router.get("/", asyncHandler(controller.listar));
    router.get("/usuario", asyncHandler(controller.listarPorUsuario));
    router.get("/:id", asyncHandler(controller.obtenerPorId));
    router.post("/", authorizeRoles("Administrador", "Solicitante/Consulta"),
      validateRequest(createOrdenSchema), asyncHandler(controller.crear));
    router.put("/:id", validateRequest(updateOrdenSchema), asyncHandler(controller.actualizar));
    router.post("/:id/diagnosticar",
      authorizeRoles("Coordinador/Técnico"),
      validateRequest(diagnosticarOrdenSchema),
      asyncHandler(controller.diagnosticar));
    router.post("/:id/aprobar",
      authorizeRoles("Administrador"),
      validateRequest(aprobarOrdenSchema),
      asyncHandler(controller.aprobar));
    router.post("/:id/rechazar",
      authorizeRoles("Administrador"),
      validateRequest(rechazarOrdenSchema),
      asyncHandler(controller.rechazar));
    router.post("/:id/iniciar",
      authorizeRoles("Coordinador/Técnico"),
      validateRequest(iniciarOrdenSchema),
      asyncHandler(controller.iniciar));
    router.post("/:id/reanudar",
      authorizeRoles("Coordinador/Técnico"),
      validateRequest(reanudarOrdenSchema),
      asyncHandler(controller.reanudar));
    router.get("/:id/repuestos-pendientes",
      authorizeRoles("Coordinador/Técnico"), asyncHandler(controller.listarRepuestosPendientes));
    router.post("/:id/completar",
      authorizeRoles("Coordinador/Técnico"),
      validateRequest(completarOrdenSchema),
      asyncHandler(controller.completar));
    router.post("/:id/cancelar",
      authorizeRoles("Administrador", "Coordinador/Técnico"),
      validateRequest(cancelarOrdenSchema),
      asyncHandler(controller.cancelar));
    router.get("/:id/tecnicos/elegibles",
      authorizeRoles("Coordinador/Técnico"),
      asyncHandler(controller.listarTecnicosElegibles));
    router.post("/:id/tecnicos",
      authorizeRoles("Coordinador/Técnico"),
      validateRequest(asignarTecnicoOrdenSchema),
      asyncHandler(controller.asignarTecnico));
    router.post("/:id/tecnicos/:tecnicoId/horas",
      authorizeRoles("Coordinador/Técnico"),
      validateRequest(registrarHorasOrdenSchema),
      asyncHandler(controller.registrarHoras));
    router.get("/:id/repuestos/:repuestoId/proveedores",
      authorizeRoles("Coordinador/Técnico"),
      asyncHandler(controller.listarProveedoresRepuesto));
    router.post("/:id/repuestos",
      authorizeRoles("Coordinador/Técnico"),
      validateRequest(registrarRepuestoOrdenSchema),
      asyncHandler(controller.registrarRepuesto));
    return router;
  }
}
