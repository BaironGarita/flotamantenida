import { AppError } from "../utils/app-error";
import { prisma } from "../config/prisma";
import { usuarioPublicoSelect } from "../utils/usuario-select";

export const historialEstadoOrdenService = {
  async listar(usuarioSolicitanteId?: number) {
    return prisma.historialEstadoOrden.findMany({
      ...(usuarioSolicitanteId === undefined ? {} : {
        where: { orden: { usuarioSolicitanteId } },
      }),
      include: { orden: { select: { id: true, codigo: true } }, estadoAnterior: true, estadoNuevo: true, usuario: { select: usuarioPublicoSelect } },
      orderBy: [{ fechaCambio: "desc" }, { id: "asc" }],
    });
  },

  async obtenerPorId(id: number, usuarioSolicitanteId?: number) {
    const resultado = usuarioSolicitanteId === undefined
      ? await prisma.historialEstadoOrden.findUnique({
        where: { id },
        include: { orden: { select: { id: true, codigo: true } }, estadoAnterior: true, estadoNuevo: true, usuario: { select: usuarioPublicoSelect } },
      })
      : await prisma.historialEstadoOrden.findFirst({
      where: { id, orden: { usuarioSolicitanteId } },
      include: { orden: { select: { id: true, codigo: true } }, estadoAnterior: true, estadoNuevo: true, usuario: { select: usuarioPublicoSelect } },
    });
    if (!resultado) throw AppError.notFound("Historial de orden no encontrado");
    return resultado;
  },
};
