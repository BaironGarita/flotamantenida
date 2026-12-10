import { Router } from "express";
import { ReporteController } from "../controllers/reporte.controller";
import { asyncHandler } from "../utils/async-handler.middleware";
import { authorizeRoles } from "../middlewares/auth.middleware";

export class ReporteRoutes {
  static get routes(): Router {
    const router = Router();
    const controller = new ReporteController();
    router.use("/dashboard", authorizeRoles("Administrador"));
    router.get("/dashboard", asyncHandler(controller.dashboard));
    router.get("/dashboard/ordenes", asyncHandler(controller.dashboardOrdenes));
    router.get("/dashboard/preventivo", asyncHandler(controller.dashboardPreventivo));
    router.get("/dashboard/stock", asyncHandler(controller.dashboardStock));
    router.get(
      "/ordenes/:id/costos",
      authorizeRoles("Administrador", "Coordinador/Técnico"),
      asyncHandler(controller.costosOrden),
    );
    router.get(
      "/costos-categoria/excel",
      authorizeRoles("Administrador"),
      asyncHandler(controller.costosCategoriaExcel),
    );
    return router;
  }
}
