import { AppError } from "../utils/app-error";
import { prisma } from "../config/prisma";
import type { CreateEspecialidadDto, UpdateEspecialidadDto } from "../dtos/catalog-crud.dto";
import { omitUndefined } from "../utils/omit-undefined";
import { elapsedYears } from "../utils/elapsed-years";

function withCalculated<T extends {
  tecnicos?: { fechaCertificacion: Date }[];
  _count?: { tecnicos: number };
}>(row: T) {
  const { _count, ...data } = row;
  return {
    ...data,
    ...(_count ? { cantidadTecnicos: _count.tecnicos } : {}),
    ...(data.tecnicos ? {
      tecnicos: data.tecnicos.map(relation => ({
        ...relation,
        antiguedadAnios: elapsedYears(relation.fechaCertificacion),
      })),
    } : {}),
  };
}

export const especialidadService = {
  async listar() {
    const rows = await prisma.especialidad.findMany({
      include: { _count: { select: { tecnicos: true } } },
      orderBy: [{ nombre: "asc" }, { id: "asc" }],
    });
    return rows.map(withCalculated);
  },

  async obtenerPorId(id: number) {
    const resultado = await prisma.especialidad.findUnique({
      where: { id },
      include: {
        tecnicos: { include: { tecnico: true, nivelCertificacion: true } },
        _count: { select: { tecnicos: true } },
      },
    });
    if (!resultado) throw AppError.notFound("Especialidad no encontrada");
    return withCalculated(resultado);
  },

  async crear(data: CreateEspecialidadDto) {
    return prisma.especialidad.create({ data: omitUndefined(data) });
  },

  async actualizar(id: number, data: UpdateEspecialidadDto) {
    await this.obtenerPorId(id);
    return prisma.especialidad.update({ where: { id }, data: omitUndefined(data) });
  },
};
