import { omitUndefined } from "../utils/omit-undefined";
import { AppError } from "../utils/app-error";
import type { CreateActivoDto, UpdateActivoDto } from "../dtos/activo.dto";
import { prisma } from "../config/prisma";
import { usuarioPublicoSelect } from "../utils/usuario-select";
import { Prisma } from "../generated/prisma/client";
import { calcularEstadoPreventivo } from "../utils/preventive-calculation";

export const activoService = {
  async explicarDuplicado(error: unknown, data: UpdateActivoDto, id?: number): Promise<never> {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
    const target = JSON.stringify(error.meta?.target ?? "");
    for (const field of ["codigo", "placa"] as const) {
      const value = data[field];
      if (value === undefined) continue;
      // El adaptador puede omitir el campo del índice; en ese caso se consulta tras el conflicto.
      const identified = target.includes(field);
      const existing = !target.includes("codigo") && !target.includes("placa")
        ? await prisma.activo.findUnique({ where: field === "codigo" ? { codigo: value } : { placa: value }, select: { id: true } })
        : null;
      if (identified || (existing && existing.id !== id)) {
        const message = field === "codigo"
          ? `Ya existe un activo con el código ${value}. Use un código diferente.`
          : `Ya existe un activo con la placa ${value}. Use una placa diferente.`;
        throw AppError.conflict(message, [{ field, message }]);
      }
    }
    throw error;
  },
  async listar(skip: number, limit: number, categoriaId?: number, estadoActivoId?: number) {
    const [data, total] = await prisma.$transaction([prisma.activo.findMany({
      skip, take: limit,
      where: {
        ...(categoriaId === undefined ? {} : { categoriaId }),
        ...(estadoActivoId === undefined ? {} : { estadoActivoId }),
      },
      select: {
        id: true,
        codigo: true,
        nombre: true,
        placa: true,
        anio: true,
        fechaAdquisicion: true,
        kilometrajeActual: true,
        kilometrajeBasePreventivo: true,
        lecturasPreventivas: { orderBy: [{ fechaLectura: "desc" }, { id: "desc" }], take: 1, select: { kilometraje: true } },
        imagenUrl: true,
        modelo: { include: { marca: true } },
        categoria: true,
        estadoActivo: true,
        _count: { select: { ordenes: true } },
      },
      orderBy: [{ fechaCreacion: "desc" }, { id: "desc" }],
    }), prisma.activo.count({ where: {
      ...(categoriaId === undefined ? {} : { categoriaId }),
      ...(estadoActivoId === undefined ? {} : { estadoActivoId }),
    } })]);
    return { data: data.map(({ _count, lecturasPreventivas, ...row }) => row.fechaAdquisicion instanceof Date
      ? {
        ...row,
        cantidadOrdenes: _count?.ordenes ?? 0,
        antiguedadAnios: this.antiguedadAnios(row.fechaAdquisicion),
        estadoPreventivo: calcularEstadoPreventivo(lecturasPreventivas[0]?.kilometraje ?? null,
          row.kilometrajeBasePreventivo, row.categoria.intervaloKm, row.categoria.porcentajeAviso).estado,
      }
      : row), total };
  },

  async obtenerPorId(id: number, usuarioSolicitanteId?: number) {
    const resultado = await prisma.activo.findUnique({
      where: { id },
      include: {
        modelo: { include: { marca: true } },
        tipoCombustible: true,
        categoria: true,
        ordenes: {
          ...(usuarioSolicitanteId === undefined ? {} : { where: { usuarioSolicitanteId } }),
          include: { estadoOrden: true, tipoMantenimiento: true, prioridad: true },
          orderBy: [{ fechaSolicitud: "desc" }, { id: "desc" }],
        },
        historial: {
          ...(usuarioSolicitanteId === undefined ? {} : { where: { orden: { usuarioSolicitanteId } } }),
          include: {
            estadoAnterior: true, estadoNuevo: true, usuario: { select: usuarioPublicoSelect },
            orden: { select: { id: true, codigo: true } },
          },
          orderBy: [{ fechaCambio: "asc" }, { id: "asc" }],
        },
        nivelCriticidad: true,
        estadoActivo: true,
      },
    });
    if (!resultado) throw AppError.notFound("Vehículo no encontrado");
    return resultado.fechaAdquisicion instanceof Date
      ? { ...resultado, antiguedadAnios: this.antiguedadAnios(resultado.fechaAdquisicion), cantidadOrdenes: resultado.ordenes?.length ?? 0 }
      : resultado;
  },
  async validarReferencias(data: UpdateActivoDto) {
    const references = [
      [data.modeloId, (id: number) => prisma.modelo.findUnique({ where: { id } }), "El modelo indicado no existe"],
      [data.tipoCombustibleId, (id: number) => prisma.tipoCombustible.findUnique({ where: { id } }), "El combustible indicado no existe"],
      [data.categoriaId, (id: number) => prisma.categoriaActivo.findUnique({ where: { id } }), "La categoría indicada no existe"],
      [data.nivelCriticidadId, (id: number) => prisma.nivelCriticidad.findUnique({ where: { id } }), "La criticidad indicada no existe"],
      [data.estadoActivoId, (id: number) => prisma.estadoActivo.findUnique({ where: { id } }), "El estado indicado no existe"],
    ] as const;
    for (const [id, lookup, message] of references) {
      if (id !== undefined && !await lookup(id)) {
        throw AppError.badRequest(message);
      }
    }
  },
  async crear(data: CreateActivoDto) {
    await this.validarReferencias({ ...omitUndefined(data), estadoActivoId: data.estadoActivoId ?? 1 });
    const created = await prisma.activo.create({ data: {
      ...omitUndefined(data),
      fechaAdquisicion: new Date(data.fechaAdquisicion),
      estadoActivoId: data.estadoActivoId ?? 1,
      kilometrajeBasePreventivo: data.kilometrajeActual,
    } }).catch(error => this.explicarDuplicado(error, data));
    return this.obtenerPorId(created.id);
  },
  async actualizar(id: number, data: UpdateActivoDto, usuarioId: number, exigirSinOrdenes = false) {
    const current = await this.obtenerPorId(id);
    if (!current) throw AppError.notFound("Vehículo no encontrado");
    await this.validarReferencias(data);
    if ((data.kilometrajeActual ?? current.kilometrajeActual) < (data.kilometrajeRegistro ?? current.kilometrajeRegistro)) {
      throw AppError.badRequest("El kilometraje actual no puede ser menor al de registro");
    }
    const { fechaAdquisicion, estadoActivoId, ...rest } = data;
    const estadoNuevoId = estadoActivoId !== current.estadoActivoId ? estadoActivoId : undefined;
    const ordenesQueBloquean = exigirSinOrdenes ? {} : { estadoOrdenId: { notIn: [4, 7, 8] } };
    if (estadoNuevoId !== undefined && ![3, 4].includes(estadoNuevoId)) {
      throw AppError.badRequest("Solo se permiten los estados Fuera de Servicio o Dado de Baja");
    }
    if (estadoNuevoId !== undefined || exigirSinOrdenes) {
      const abiertas = await prisma.ordenMantenimiento.count({
        where: { activoId: id, ...ordenesQueBloquean },
      });
      if (abiertas) throw AppError.conflict(exigirSinOrdenes
        ? "No se puede dar de baja un vehículo con órdenes asociadas"
        : "No se puede cambiar el estado de un vehículo con órdenes abiertas");
    }
    try {
      await prisma.activo.update({
        where: {
          id,
          ...(estadoNuevoId === undefined ? {} : {
            estadoActivoId: current.estadoActivoId,
            ordenes: { none: ordenesQueBloquean },
          }),
        },
        data: {
          ...omitUndefined(rest),
          ...(fechaAdquisicion === undefined ? {} : { fechaAdquisicion: new Date(fechaAdquisicion) }),
          ...(estadoNuevoId === undefined ? {} : {
            estadoActivoId: estadoNuevoId,
            historial: { create: { estadoAnteriorId: current.estadoActivoId, estadoNuevoId, usuarioId } },
          }),
        },
      });
    } catch (error) {
      if (estadoNuevoId !== undefined && error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
        throw AppError.conflict("El estado o las órdenes del vehículo cambiaron. Volvé a cargar el detalle.");
      }
      await this.explicarDuplicado(error, data, id);
    }
    return this.obtenerPorId(id);
  },

  async cambiarEstadoAdministrativo(id: number, estadoActivoId: number, usuarioId: number) {
    if (![3, 4].includes(estadoActivoId)) throw AppError.badRequest("Solo se permiten los estados Fuera de Servicio o Dado de Baja");
    return this.actualizar(id, { estadoActivoId }, usuarioId);
  },

  async darDeBaja(id: number, usuarioId: number) {
    return this.actualizar(id, { estadoActivoId: 4 }, usuarioId, true);
  },

  antiguedadAnios(fecha: Date) {
    const hoy = new Date();
    let years = hoy.getFullYear() - fecha.getFullYear();
    const anniversary = new Date(hoy.getFullYear(), fecha.getMonth(), fecha.getDate());
    if (anniversary > hoy) years -= 1;
    return Math.max(years, 0);
  },
};
