import bcrypt from "bcryptjs";
import { AppError } from "../utils/app-error";
import { prisma } from "../config/prisma";
import { Prisma } from "../generated/prisma/client";
import type {
  ActualizarEstadoUsuarioDto,
  ActualizarUsuarioDto,
  CrearUsuarioDto,
  ListarUsuariosQuery,
} from "../dtos/usuario.dto";
import { usuarioPublicoSelect } from "../utils/usuario-select";

const ADMIN_ROLE = "Administrador";
const BCRYPT_ROUNDS = 10;

function assertRoleExists(role: { id: number } | null): asserts role is { id: number } {
  if (!role) throw AppError.badRequest("El rol seleccionado no existe");
}

async function assertNotRemovingLastAdmin(
  transaction: Prisma.TransactionClient,
  current: { activo: boolean; rol: { nombre: string }; rolId: number },
  nextRoleId: number,
  nextActive: boolean,
) {
  const isRemovingAdmin = current.activo
    && current.rol.nombre === ADMIN_ROLE
    && (!nextActive || nextRoleId !== current.rolId);
  if (!isRemovingAdmin) return;

  const activeAdmins = await transaction.usuario.count({
    where: { activo: true, rol: { nombre: ADMIN_ROLE } },
  });
  if (activeAdmins <= 1) {
    throw AppError.conflict("No se puede desactivar ni degradar al último Administrador activo");
  }
}

export const usuarioService = {
  async listar(filters: ListarUsuariosQuery = {}) {
    const { rolId, activo, busqueda } = filters;
    return prisma.usuario.findMany({
      where: {
        ...(rolId === undefined ? {} : { rolId }),
        ...(activo === undefined ? {} : { activo }),
        ...(busqueda ? {
          OR: [
            { nombreCompleto: { contains: busqueda } },
            { correo: { contains: busqueda } },
          ],
        } : {}),
      },
      select: usuarioPublicoSelect,
      orderBy: [{ nombreCompleto: "asc" }, { id: "asc" }],
    });
  },

  async obtenerPorId(id: number) {
    const resultado = await prisma.usuario.findUnique({
      where: { id },
      select: usuarioPublicoSelect,
    });
    if (!resultado) throw AppError.notFound("Usuario no encontrado");
    return resultado;
  },

  async crear(data: CrearUsuarioDto) {
    const role = await prisma.rol.findUnique({ where: { id: data.rolId }, select: { id: true } });
    assertRoleExists(role);
    const contrasenaHash = await bcrypt.hash(data.contrasena, BCRYPT_ROUNDS);
    return prisma.usuario.create({
      data: {
        nombreCompleto: data.nombreCompleto,
        correo: data.correo,
        rolId: data.rolId,
        contrasenaHash,
      },
      select: usuarioPublicoSelect,
    });
  },

  async actualizar(id: number, data: ActualizarUsuarioDto) {
    const contrasenaHash = data.contrasena === undefined
      ? undefined
      : await bcrypt.hash(data.contrasena, BCRYPT_ROUNDS);

    return prisma.$transaction(async transaction => {
      const current = await transaction.usuario.findUnique({
        where: { id },
        include: { rol: { select: { nombre: true } } },
      });
      if (!current) throw AppError.notFound("Usuario no encontrado");

      const nextRoleId = data.rolId ?? current.rolId;
      if (data.rolId !== undefined) {
        const role = await transaction.rol.findUnique({ where: { id: data.rolId }, select: { id: true } });
        assertRoleExists(role);
      }
      await assertNotRemovingLastAdmin(transaction, current, nextRoleId, current.activo);

      return transaction.usuario.update({
        where: { id },
        data: {
          ...(data.nombreCompleto === undefined ? {} : { nombreCompleto: data.nombreCompleto }),
          ...(data.rolId === undefined ? {} : { rolId: data.rolId }),
          ...(contrasenaHash === undefined ? {} : { contrasenaHash }),
        },
        select: usuarioPublicoSelect,
      });
    }, { isolationLevel: "Serializable" });
  },

  async actualizarEstado(id: number, data: ActualizarEstadoUsuarioDto) {
    return prisma.$transaction(async transaction => {
      const current = await transaction.usuario.findUnique({
        where: { id },
        include: { rol: { select: { nombre: true } } },
      });
      if (!current) throw AppError.notFound("Usuario no encontrado");

      await assertNotRemovingLastAdmin(transaction, current, current.rolId, data.activo);
      return transaction.usuario.update({
        where: { id },
        data: { activo: data.activo },
        select: usuarioPublicoSelect,
      });
    }, { isolationLevel: "Serializable" });
  },
};
