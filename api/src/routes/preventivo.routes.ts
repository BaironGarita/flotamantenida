import { Router } from "express";
import { PreventivoController } from "../controllers/preventivo.controller";
import { authorizeRoles } from "../middlewares/auth.middleware";
import { validateRequest } from "../middlewares/validate-request.middleware";
import { crearOrdenPreventivaSchema, lecturaPreventivaSchema } from "../dtos/preventivo.dto";
import { asyncHandler } from "../utils/async-handler.middleware";

export class PreventivoRoutes {
  static get routes(): Router {
    const router = Router();
    const controller = new PreventivoController();
    router.get("/tipos", asyncHandler(controller.listarTipos));
    router.get("/ultima-evaluacion", asyncHandler(controller.obtenerUltimaEvaluacion));
    router.post(
      "/evaluar",
      authorizeRoles("Administrador"),
      asyncHandler(controller.evaluar),
    );
    router.get("/activos/:activoId", asyncHandler(controller.obtenerActivo));
    router.post(
      "/activos/:activoId/lecturas",
      authorizeRoles("Administrador"),
      validateRequest(lecturaPreventivaSchema),
      asyncHandler(controller.registrarLectura),
    );
    router.post(
      "/activos/:activoId/ordenes",
      authorizeRoles("Administrador"),
      validateRequest(crearOrdenPreventivaSchema),
      asyncHandler(controller.generarOrden),
    );
    return router;
  }
}
