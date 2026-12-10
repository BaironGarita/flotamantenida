import { Router } from "express";
import { UsuarioController } from "../controllers/usuario.controller";
import { asyncHandler } from "../utils/async-handler.middleware";
import { validateRequest } from "../middlewares/validate-request.middleware";
import { actualizarEstadoUsuarioSchema, actualizarUsuarioSchema, crearUsuarioSchema } from "../dtos/usuario.dto";

export class UsuarioRoutes {
  static get routes(): Router {
    const router = Router();
    const controller = new UsuarioController();
    router.get("/", asyncHandler(controller.listar));
    router.post("/", validateRequest(crearUsuarioSchema), asyncHandler(controller.crear));
    router.patch("/:id/estado", validateRequest(actualizarEstadoUsuarioSchema), asyncHandler(controller.actualizarEstado));
    router.put("/:id", validateRequest(actualizarUsuarioSchema), asyncHandler(controller.actualizar));
    router.get("/:id", asyncHandler(controller.obtenerPorId));
    return router;
  }
}
