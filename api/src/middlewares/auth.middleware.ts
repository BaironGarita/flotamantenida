import type { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/app-error";
import { verifyAccessToken, type AuthenticatedUser } from "../utils/jwt";

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
    }
  }
}

export function authenticate(request: Request, _response: Response, next: NextFunction): void {
  const authorization = request.get("authorization");
  const match = authorization?.match(/^Bearer ([^\s]+)$/i);
  const token = match?.[1];
  if (!token) throw AppError.unauthorized("Se requiere un token de acceso válido");

  const user = verifyAccessToken(token);
  if (!user) throw AppError.unauthorized("El token de acceso no es válido o ha expirado");
  request.authUser = user;
  next();
}

export function getAuthenticatedUser(request: Request): AuthenticatedUser {
  if (!request.authUser) throw AppError.unauthorized("Se requiere autenticación");
  return request.authUser;
}

export function authorizeRoles(...roles: string[]) {
  return (request: Request, _response: Response, next: NextFunction): void => {
    const user = getAuthenticatedUser(request);
    if (!roles.includes(user.role)) throw AppError.forbidden("No tiene permisos para realizar esta operación");
    next();
  };
}

export function authorizeCatalog(allowRequesterRead = false) {
  return (request: Request, response: Response, next: NextFunction): void => {
    if (request.method === "GET" || request.method === "HEAD") {
      if (allowRequesterRead) return next();
      return authorizeRoles("Administrador", "Coordinador/Técnico")(request, response, next);
    }
    return authorizeRoles("Administrador")(request, response, next);
  };
}

export function authorizeRequesterWrites(request: Request, _response: Response, next: NextFunction): void {
  const user = getAuthenticatedUser(request);
  if (user.role !== "Solicitante/Consulta"
    || !["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
    next();
    return;
  }
  const canManageOwnRequest = request.method === "POST" && request.path === "/orden"
    || request.method === "PUT" && /^\/orden\/\d+$/.test(request.path);
  if (!canManageOwnRequest) throw AppError.forbidden("No tiene permisos para realizar esta operación");
  next();
}
