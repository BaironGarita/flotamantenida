import { Router } from "express";
import { AuthController } from "../controllers/auth.controller";
import { loginSchema } from "../dtos/auth.dto";
import { validateRequest } from "../middlewares/validate-request.middleware";
import { asyncHandler } from "../utils/async-handler.middleware";

export class AuthRoutes {
  static get routes(): Router {
    const router = Router();
    const controller = new AuthController();
    router.post("/login", validateRequest(loginSchema), asyncHandler(controller.login));
    return router;
  }
}
