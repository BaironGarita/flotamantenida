import bcrypt from "bcryptjs";
import { prisma } from "../config/prisma";
import type { LoginDto } from "../dtos/auth.dto";
import { AppError } from "../utils/app-error";
import { createAccessToken, getTokenExpirationSeconds } from "../utils/jwt";

export const authService = {
  async login(data: LoginDto) {
    const usuario = await prisma.usuario.findUnique({
      where: { correo: data.correo.toLowerCase() },
      include: { rol: true },
    });
    if (!usuario || !usuario.activo || !await bcrypt.compare(data.contrasena, usuario.contrasenaHash)) {
      throw AppError.unauthorized("Correo o contraseña incorrectos");
    }

    const updated = await prisma.usuario.updateMany({
      where: { id: usuario.id, activo: true },
      data: { ultimoAcceso: new Date() },
    });
    if (updated.count !== 1) throw AppError.unauthorized("Correo o contraseña incorrectos");

    const authUser = { id: usuario.id, roleId: usuario.rolId, role: usuario.rol.nombre };
    return {
      token: createAccessToken(authUser),
      tokenType: "Bearer",
      expiresIn: getTokenExpirationSeconds(),
      usuario: {
        id: usuario.id,
        rolId: usuario.rolId,
        nombreCompleto: usuario.nombreCompleto,
        correo: usuario.correo,
        rol: usuario.rol,
      },
    };
  },
};
