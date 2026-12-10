import type { Request, Response } from "express";
import { authService } from "../services/auth.service";
import { sendSuccess } from "../utils/http-response";

export class AuthController {
  login = async (request: Request, response: Response) => {
    return sendSuccess(response, await authService.login(request.body), "Sesión iniciada correctamente");
  };
}
