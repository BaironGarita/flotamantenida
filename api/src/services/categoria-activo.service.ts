import { AppError } from "../utils/app-error";
import { prisma } from "../config/prisma";
import type { CreateCategoriaActivoDto, UpdateCategoriaActivoDto } from "../dtos/catalog-crud.dto";
import { omitUndefined } from "../utils/omit-undefined";

export const categoriaActivoService = {
  porcentajeDesdeMargen(intervaloKm: number, margenAlertaKm: number) {
    return Math.max(1, Math.min(100, Math.round((intervaloKm - margenAlertaKm) * 100 / intervaloKm)));
  },

  margenDesdePorcentaje(intervaloKm: number, porcentajeAviso: number) {
    return Math.round(intervaloKm * (100 - porcentajeAviso) / 100);
  },

  datosRegla(data: CreateCategoriaActivoDto | UpdateCategoriaActivoDto, current?: { intervaloKm: number; margenAlertaKm: number; porcentajeAviso: number }) {
    const intervaloKm = data.intervaloKm ?? current?.intervaloKm;
    const porcentajeAviso = data.porcentajeAviso
      ?? (data.margenAlertaKm !== undefined && intervaloKm !== undefined
        ? this.porcentajeDesdeMargen(intervaloKm, data.margenAlertaKm)
        : current?.porcentajeAviso);
    const margenAlertaKm = data.margenAlertaKm
      ?? (data.porcentajeAviso !== undefined && intervaloKm !== undefined
        ? this.margenDesdePorcentaje(intervaloKm, data.porcentajeAviso)
        : data.intervaloKm !== undefined && current
          ? this.margenDesdePorcentaje(data.intervaloKm, current.porcentajeAviso)
          : current?.margenAlertaKm);
    return {
      ...omitUndefined(data),
      ...(porcentajeAviso === undefined ? {} : { porcentajeAviso }),
      ...(margenAlertaKm === undefined ? {} : { margenAlertaKm }),
    };
  },

  withCalculated<T extends { _count?: { activos: number } }>(row: T) {
    const { _count, ...data } = row;
    return _count ? { ...data, cantidadActivos: _count.activos } : data;
  },

  async listar() {
    const rows = await prisma.categoriaActivo.findMany({
      include: { _count: { select: { activos: true } } },
      orderBy: { nombre: "asc" },
    });
    return rows.map(row => this.withCalculated(row));
  },

  async obtenerPorId(id: number) {
    const resultado = await prisma.categoriaActivo.findUnique({
      where: { id },
      include: { activos: { select: { id: true, codigo: true, nombre: true, estadoActivo: true } }, _count: { select: { activos: true } } },
    });
    if (!resultado) throw AppError.notFound("Categoría de vehículo no encontrada");
    return this.withCalculated(resultado);
  },

  async crear(data: CreateCategoriaActivoDto) {
    const porcentajeAviso = data.porcentajeAviso
      ?? (data.margenAlertaKm === undefined
        ? undefined
        : this.porcentajeDesdeMargen(data.intervaloKm, data.margenAlertaKm));
    if (porcentajeAviso === undefined) {
      throw AppError.badRequest("Indique el porcentaje o margen de aviso preventivo");
    }
    const margenAlertaKm = data.margenAlertaKm
      ?? this.margenDesdePorcentaje(data.intervaloKm, porcentajeAviso);
    const row = await prisma.categoriaActivo.create({
      data: {
        ...omitUndefined(data),
        margenAlertaKm,
        porcentajeAviso,
      },
      include: { _count: { select: { activos: true } } },
    });
    const { _count, ...category } = row;
    return { ...category, cantidadActivos: _count.activos };
  },

  async actualizar(id: number, data: UpdateCategoriaActivoDto) {
    const category = await prisma.categoriaActivo.findUnique({ where: { id }, include: { _count: { select: { activos: true } } } });
    if (!category) throw AppError.notFound("Categoría de vehículo no encontrada");
    if (data.activo === false && category._count.activos > 0) {
      throw AppError.conflict("No se puede desactivar una categoría con activos asociados");
    }
    const row = await prisma.categoriaActivo.update({
      where: { id },
      data: this.datosRegla(data, category),
      include: { _count: { select: { activos: true } } },
    });
    return this.withCalculated(row);
  },

  async eliminar(id: number) {
    const category = await prisma.categoriaActivo.findUnique({ where: { id }, include: { _count: { select: { activos: true } } } });
    if (!category) throw AppError.notFound("Categoría de vehículo no encontrada");
    if (category._count.activos > 0) throw AppError.conflict("No se puede eliminar una categoría con activos asociados");
    // La relación Restrict protege también si se asocia un activo después de la comprobación.
    const deleted = await prisma.categoriaActivo.delete({ where: { id } });
    return { ...deleted, cantidadActivos: 0 };
  },
};
