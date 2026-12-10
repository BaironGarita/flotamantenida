import { omitUndefined } from "../utils/omit-undefined";
import { AppError } from "../utils/app-error";
import type { AprobarOrdenDto, CreateOrdenDto, DiagnosticarOrdenDto, RechazarOrdenDto, UpdateOrdenDto } from "../dtos/orden.dto";
import { Prisma } from "../generated/prisma/client";
import { prisma } from "../config/prisma";
import { usuarioPublicoSelect } from "../utils/usuario-select";
import { calcularCostoAcumuladoCentimos, costoEnMoneda } from "../utils/order-cost";
import { generarCodigoOrden } from "../utils/order-code";
import { rankSuppliers } from "../utils/rank-suppliers";

const ESTADOS = {
  SOLICITADA: 1,
  DIAGNOSTICADA: 2,
  APROBADA: 3,
  RECHAZADA: 4,
  EN_EJECUCION: 5,
  EN_ESPERA_REPUESTO: 6,
  COMPLETADA: 7,
  CANCELADA: 8,
} as const;

interface FiltrosOrden {
  estadoOrdenId: number | undefined;
  tipoMantenimientoId: number | undefined;
  prioridadId: number | undefined;
  activoId: number | undefined;
  usuarioSolicitanteId: number | undefined;
  fechaSolicitud?: Prisma.DateTimeFilter;
}

const ordenResumenInclude = {
  activo: { select: { id: true, codigo: true, nombre: true, placa: true } },
  tipoMantenimiento: { include: { clase: true, especialidad: true } },
  prioridad: true,
  estadoOrden: true,
  usuarioSolicitante: { select: usuarioPublicoSelect },
} satisfies Prisma.OrdenMantenimientoInclude;

const ordenDetalleInclude = {
  ...ordenResumenInclude,
  activo: {
    include: {
      modelo: { include: { marca: true } },
      categoria: true,
      tipoCombustible: true,
      nivelCriticidad: true,
      estadoActivo: true,
    },
  },
  tecnicos: {
    include: {
      tecnico: {
        include: { especialidades: { include: { especialidad: true, nivelCertificacion: true } } },
      },
    },
    orderBy: { fechaAsignacion: "asc" },
  },
  repuestos: {
    include: { repuesto: { include: { unidadMedida: true } }, proveedor: true },
    orderBy: [{ fechaRegistro: "asc" }, { id: "asc" }],
  },
  historial: {
    include: { estadoAnterior: true, estadoNuevo: true, usuario: { select: usuarioPublicoSelect } },
    orderBy: [{ fechaCambio: "asc" }, { id: "asc" }],
  },
  historialActivos: {
    include: { estadoAnterior: true, estadoNuevo: true, usuario: { select: usuarioPublicoSelect } },
    orderBy: [{ fechaCambio: "asc" }, { id: "asc" }],
  },
} satisfies Prisma.OrdenMantenimientoInclude;

async function consultarStockPendiente(db: Pick<Prisma.TransactionClient, "ordenRepuesto">, ordenId: number) {
  const pendientes = await db.ordenRepuesto.findMany({
    where: { ordenId, pendiente: true },
    select: {
      cantidad: true,
      repuesto: { select: { id: true, codigo: true, nombre: true, stockActual: true, activo: true } },
    },
    orderBy: { repuestoId: "asc" },
  });
  const requisitos = new Map<number, typeof pendientes[number]>();
  for (const { repuesto, cantidad } of pendientes) {
    const acumulado = requisitos.get(repuesto.id);
    if (acumulado) acumulado.cantidad += cantidad;
    else requisitos.set(repuesto.id, { repuesto, cantidad });
  }
  return Array.from(requisitos.values(), ({ repuesto, cantidad }) => ({
    repuesto, cantidad, disponible: repuesto.activo && repuesto.stockActual >= cantidad,
  }));
}

export const ordenService = {
  async listar(skip: number, limit: number, filtros: FiltrosOrden) {
    const where = omitUndefined(filtros);
    const [rows, total] = await prisma.$transaction([
      prisma.ordenMantenimiento.findMany({
        where,
        skip,
        take: limit,
        include: ordenResumenInclude,
        orderBy: [{ fechaSolicitud: "desc" }, { id: "desc" }],
      }),
      prisma.ordenMantenimiento.count({ where }),
    ]);
    const data = rows.map(row => row.fechaSolicitud instanceof Date
      ? { ...row, diasTranscurridos: this.diasTranscurridos(row.fechaSolicitud) }
      : row);
    return { data, total };
  },

  async listarPorUsuario(usuarioId: number) {
    const rows = await prisma.ordenMantenimiento.findMany({
      where: { usuarioSolicitanteId: usuarioId },
      include: ordenResumenInclude,
      orderBy: [{ fechaSolicitud: "desc" }, { id: "desc" }],
    });
    return rows.map(row => row.fechaSolicitud instanceof Date ? { ...row, diasTranscurridos: this.diasTranscurridos(row.fechaSolicitud) } : row);
  },

  async obtenerPorId(id: number, usuarioSolicitanteId?: number) {
    const resultado = usuarioSolicitanteId === undefined
      ? await prisma.ordenMantenimiento.findUnique({ where: { id }, include: ordenDetalleInclude })
      : await prisma.ordenMantenimiento.findFirst({
        where: { id, usuarioSolicitanteId },
        include: ordenDetalleInclude,
      });
    if (!resultado) throw AppError.notFound("Orden de mantenimiento no encontrada");
    return resultado.fechaSolicitud instanceof Date ? { ...resultado, diasTranscurridos: this.diasTranscurridos(resultado.fechaSolicitud) } : resultado;
  },
  async validarReferencias(data: CreateOrdenDto | UpdateOrdenDto) {
    let activo = null;
    if (data.activoId !== undefined) {
      activo = await prisma.activo.findUnique({ where: { id: data.activoId } });
      if (!activo) throw AppError.notFound("El vehículo indicado no existe");
      if (activo.estadoActivoId === 4) throw AppError.badRequest("El vehículo está dado de baja");
    }
    if ("usuarioSolicitanteId" in data && data.usuarioSolicitanteId !== undefined) {
      const usuario = await prisma.usuario.findUnique({ where: { id: data.usuarioSolicitanteId } });
      if (!usuario || !usuario.activo) throw AppError.badRequest("El solicitante no existe o está inactivo");
    }
    let tipo = null;
    if (data.tipoMantenimientoId !== undefined) {
      tipo = await prisma.tipoMantenimiento.findUnique({
        where: { id: data.tipoMantenimientoId },
        include: { clase: true },
      });
      if (!tipo || !tipo.activo) throw AppError.badRequest("El tipo de mantenimiento no existe o está inactivo");
    }
    if (data.prioridadId != null && !await prisma.prioridad.findUnique({ where: { id: data.prioridadId } })) {
      throw AppError.badRequest("La prioridad indicada no existe");
    }
    return { activo, tipo };
  },
  async crear(data: CreateOrdenDto & { usuarioSolicitanteId: number }) {
    const { activo, tipo } = await this.validarReferencias(data);
    if (!activo || !tipo) throw AppError.internalServer();
    if (activo.estadoActivoId === 2 && tipo.clase?.nombre !== "Emergencia") {
      throw AppError.conflict("El vehículo está En Mantenimiento. Solo se admite una solicitud de Emergencia.");
    }
    const solicitada = await prisma.estadoOrden.findUnique({ where: { id: 1 } });
    if (!solicitada || solicitada.nombre !== "Solicitada") throw AppError.internalServer();
    const esPreventiva = tipo.clase?.nombre === "Preventivo";
    if (esPreventiva && await prisma.ordenMantenimiento.findFirst({
      where: {
        activoId: data.activoId,
        estadoOrdenId: { notIn: [ESTADOS.RECHAZADA, ESTADOS.COMPLETADA, ESTADOS.CANCELADA] },
        tipoMantenimiento: { clase: { nombre: "Preventivo" } },
      },
      select: { id: true },
    })) throw AppError.conflict("El vehículo ya tiene una orden preventiva abierta");

    for (let intento = 1; ; intento++) {
      const codigo = data.codigo ?? await generarCodigoOrden(prisma);
      try {
        const created = await prisma.ordenMantenimiento.create({
          data: {
            ...omitUndefined(data), codigo, estadoOrdenId: ESTADOS.SOLICITADA,
            kilometrajeAlSolicitar: data.kilometrajeAlSolicitar ?? activo.kilometrajeActual,
            fechaProgramada: data.fechaProgramada ? new Date(data.fechaProgramada) : null,
            ...(esPreventiva ? { ordenPreventivaAbierta: { create: { activoId: data.activoId } } } : {}),
            historial: { create: {
              estadoAnteriorId: null,
              estadoNuevoId: ESTADOS.SOLICITADA,
              usuarioId: data.usuarioSolicitanteId,
              observacion: "Solicitud creada",
            } },
          },
          include: ordenDetalleInclude,
        });
        return created.fechaSolicitud instanceof Date
          ? { ...created, diasTranscurridos: this.diasTranscurridos(created.fechaSolicitud) }
          : created;
      } catch (error) {
        // La restricción única decide qué solicitud puede usar el código ante escrituras concurrentes.
        const codigoDuplicado = error instanceof Prisma.PrismaClientKnownRequestError
          && error.code === "P2002"
          && /codigo/i.test(JSON.stringify(error.meta));
        if (data.codigo !== undefined || !codigoDuplicado || intento >= 3) throw error;
      }
    }
  },
  async actualizar(id: number, data: UpdateOrdenDto, usuarioSolicitanteId?: number) {
    const current = await this.obtenerPorId(id, usuarioSolicitanteId);
    if (!current) throw AppError.notFound("Orden de mantenimiento no encontrada");
    if (current.estadoOrdenId !== 1) throw AppError.conflict("Solo se pueden editar solicitudes en estado Solicitada");
    await this.validarReferencias(data);
    const tipoPreventivoAnterior = current.tipoMantenimiento?.clase?.nombre === "Preventivo";
    const tipoNuevo = data.tipoMantenimientoId === undefined
      ? null
      : await prisma.tipoMantenimiento.findUnique({
        where: { id: data.tipoMantenimientoId },
        include: { clase: true },
      });
    const tipoPreventivoNuevo = tipoNuevo?.clase?.nombre === "Preventivo";
    if (tipoPreventivoAnterior && data.activoId !== undefined && data.activoId !== current.activoId) {
      throw AppError.conflict("No se puede cambiar el vehículo de una orden preventiva abierta");
    }
    if (tipoPreventivoAnterior && data.tipoMantenimientoId !== undefined && !tipoPreventivoNuevo) {
      throw AppError.conflict("No se puede cambiar el tipo de una orden preventiva abierta");
    }
    const { fechaProgramada, ...rest } = data;
    const updateData = {
      ...omitUndefined(rest),
      ...(fechaProgramada !== undefined ? { fechaProgramada: fechaProgramada ? new Date(fechaProgramada) : null } : {}),
    };
    if (!tipoPreventivoAnterior && tipoPreventivoNuevo) {
      const activoId = data.activoId ?? current.activoId;
      return prisma.$transaction(async tx => {
        const abierta = await tx.ordenMantenimiento.findFirst({
          where: {
            activoId,
            id: { not: id },
            estadoOrdenId: { notIn: [ESTADOS.RECHAZADA, ESTADOS.COMPLETADA, ESTADOS.CANCELADA] },
            tipoMantenimiento: { clase: { nombre: "Preventivo" } },
          },
          select: { id: true },
        });
        if (abierta || await tx.ordenPreventivaAbierta.findUnique({ where: { activoId } })) {
          throw AppError.conflict("El vehículo ya tiene una orden preventiva abierta");
        }
        const updated = await tx.ordenMantenimiento.update({
          where: { id },
          data: updateData,
          include: ordenDetalleInclude,
        });
        await tx.ordenPreventivaAbierta.create({ data: { activoId, ordenId: id } });
        return updated.fechaSolicitud instanceof Date
          ? { ...updated, diasTranscurridos: this.diasTranscurridos(updated.fechaSolicitud) }
          : updated;
      });
    }
    // Edición de la solicitud, sin transiciones, repuestos ni asignación de técnicos.
    const updated = await prisma.ordenMantenimiento.update({ where: { id }, data: {
      ...updateData,
    }, include: ordenDetalleInclude });
    return updated.fechaSolicitud instanceof Date ? { ...updated, diasTranscurridos: this.diasTranscurridos(updated.fechaSolicitud) } : updated;
  },

  async diagnosticar(id: number, usuarioId: number, data: DiagnosticarOrdenDto) {
    return this.transicionar(id, usuarioId, ESTADOS.SOLICITADA, ESTADOS.DIAGNOSTICADA, data.observacion, async tx => {
      if (!await tx.prioridad.findUnique({ where: { id: data.prioridadId } })) {
        throw AppError.notFound("La prioridad indicada no existe");
      }
      return tx.ordenMantenimiento.update({
        where: { id },
        data: { diagnostico: data.diagnostico, prioridadId: data.prioridadId },
        include: ordenDetalleInclude,
      });
    });
  },

  async aprobar(id: number, usuarioId: number, data: AprobarOrdenDto) {
    return this.transicionar(id, usuarioId, ESTADOS.DIAGNOSTICADA, ESTADOS.APROBADA, data.observacion, async tx => {
      return tx.ordenMantenimiento.update({
        where: { id },
        data: { fechaProgramada: new Date(data.fechaProgramada) },
        include: ordenDetalleInclude,
      });
    });
  },

  async rechazar(id: number, usuarioId: number, data: RechazarOrdenDto) {
    return this.transicionar(id, usuarioId, ESTADOS.DIAGNOSTICADA, ESTADOS.RECHAZADA, data.observacion, async tx => {
      await tx.ordenPreventivaAbierta.deleteMany({ where: { ordenId: id } });
      return tx.ordenMantenimiento.update({
        where: { id },
        data: { fechaCierre: new Date() },
        include: ordenDetalleInclude,
      });
    });
  },

  async iniciar(id: number, usuarioId: number, data: { observacion?: string }) {
    return this.transicionar(id, usuarioId, ESTADOS.APROBADA, ESTADOS.EN_EJECUCION, data.observacion, async (tx, orden) => {
      const activo = await tx.activo.findUnique({
        where: { id: orden.activoId },
        include: { estadoActivo: true },
      });
      if (!activo) throw AppError.notFound("El vehículo de la orden no existe");
      if (activo.estadoActivoId === 4) throw AppError.conflict("No se puede iniciar una orden sobre un vehículo dado de baja");

      const tipo = await tx.tipoMantenimiento.findUnique({
        where: { id: orden.tipoMantenimientoId },
        include: { clase: true },
      });
      const esEmergencia = tipo?.clase?.nombre === "Emergencia";
      if (activo.estadoActivoId === 2 && !esEmergencia) {
        throw AppError.conflict("La orden no es de emergencia y el vehículo ya está En Mantenimiento");
      }

      const updated = await tx.ordenMantenimiento.update({
        where: { id },
        data: { fechaInicio: new Date() },
        include: ordenDetalleInclude,
      });

      if (activo.estadoActivoId !== 2) {
        await tx.activo.update({ where: { id: activo.id }, data: { estadoActivoId: 2 } });
        await tx.historialEstadoActivo.create({
          data: {
            activoId: activo.id,
            estadoAnteriorId: activo.estadoActivoId,
            estadoNuevoId: 2,
            usuarioId,
            ordenId: id,
            observacion: data.observacion ?? "Automático: orden En Ejecución",
          },
        });
      }
      return updated;
    });
  },

  async reanudar(id: number, usuarioId: number, data: { observacion?: string }) {
    return this.transicionar(id, usuarioId, ESTADOS.EN_ESPERA_REPUESTO, ESTADOS.EN_EJECUCION, data.observacion, async (tx, orden) => {
      const pendientes = await consultarStockPendiente(tx, id);
      for (const { repuesto, cantidad } of pendientes) {
        const actualizado = await tx.repuesto.updateMany({
          where: { id: repuesto.id, activo: true, stockActual: { gte: cantidad } },
          data: { stockActual: { decrement: cantidad } },
        });
        if (actualizado.count !== 1) {
          throw AppError.conflict(`No hay stock suficiente disponible para ${repuesto.codigo} · ${repuesto.nombre}`);
        }
      }
      await tx.ordenRepuesto.updateMany({ where: { ordenId: id, pendiente: true }, data: { pendiente: false } });
      return tx.ordenMantenimiento.update({
        where: { id },
        data: { fechaInicio: orden.fechaInicio ?? new Date() },
        include: ordenDetalleInclude,
      });
    });
  },

  async listarRepuestosPendientes(id: number) {
    const orden = await prisma.ordenMantenimiento.findUnique({ where: { id }, select: { estadoOrdenId: true } });
    if (!orden) throw AppError.notFound("Orden de mantenimiento no encontrada");
    if (orden.estadoOrdenId !== ESTADOS.EN_ESPERA_REPUESTO) {
      throw AppError.conflict("Solo se puede verificar la reanudación de una orden En Espera de Repuesto");
    }
    return consultarStockPendiente(prisma, id);
  },

  async listarTecnicosElegibles(id: number) {
    const orden = await prisma.ordenMantenimiento.findUnique({
      where: { id },
      include: { tipoMantenimiento: { include: { especialidad: true } } },
    });
    if (!orden) throw AppError.notFound("Orden de mantenimiento no encontrada");
    if (orden.estadoOrdenId !== ESTADOS.EN_EJECUCION) {
      throw AppError.conflict("Solo se pueden consultar técnicos elegibles en En Ejecución");
    }
    return prisma.tecnico.findMany({
      where: {
        activo: true,
        disponible: true,
        especialidades: { some: { especialidadId: orden.tipoMantenimiento.especialidadId } },
        asignaciones: { none: { ordenId: id } },
      },
      include: {
        especialidades: { include: { especialidad: true, nivelCertificacion: true } },
      },
      orderBy: [{ nombreCompleto: "asc" }, { id: "asc" }],
    });
  },

  async asignarTecnico(id: number, usuarioId: number, tecnicoId: number, fechaAsignacion?: string) {
    const orden = await prisma.ordenMantenimiento.findUnique({
      where: { id },
      include: { tipoMantenimiento: true, tecnicos: true },
    });
    if (!orden) throw AppError.notFound("Orden de mantenimiento no encontrada");
    if (orden.estadoOrdenId !== ESTADOS.EN_EJECUCION) {
      throw AppError.conflict("Solo se pueden asignar técnicos en estado En Ejecución");
    }
    if (orden.tecnicos.some(asignacion => asignacion.tecnicoId === tecnicoId)) {
      throw AppError.conflict("El técnico ya está asignado a esta orden");
    }

    return prisma.$transaction(async tx => {
      const tecnico = await tx.tecnico.findUnique({
        where: { id: tecnicoId },
        include: { especialidades: true },
      });
      if (!tecnico || !tecnico.activo) throw AppError.notFound("Técnico no encontrado o inactivo");
      if (!tecnico.disponible) throw AppError.conflict("El técnico no está disponible");
      const tieneEspecialidad = tecnico.especialidades.some(
        especialidad => especialidad.especialidadId === orden.tipoMantenimiento.especialidadId,
      );
      if (!tieneEspecialidad) {
        throw AppError.conflict("El técnico no posee la especialidad requerida por la orden");
      }

      await tx.ordenTecnico.create({
        data: {
          ordenId: id,
          tecnicoId,
          horasTrabajadas: 0,
          tarifaHoraAplicada: tecnico.tarifaHora,
          ...(fechaAsignacion ? { fechaAsignacion: new Date(fechaAsignacion) } : {}),
        },
      });
      return tx.ordenMantenimiento.findUnique({
        where: { id },
        include: ordenDetalleInclude,
      });
    });
  },

  async registrarHoras(id: number, tecnicoId: number, horas: number) {
    if (horas <= 0) throw AppError.badRequest("Las horas deben ser mayores que cero");
    const orden = await prisma.ordenMantenimiento.findUnique({ where: { id } });
    if (!orden) throw AppError.notFound("Orden de mantenimiento no encontrada");
    if (orden.estadoOrdenId !== ESTADOS.EN_EJECUCION) {
      throw AppError.conflict("Solo se pueden registrar horas en estado En Ejecución");
    }

    return prisma.$transaction(async tx => {
      const asignacion = await tx.ordenTecnico.findUnique({
        where: { ordenId_tecnicoId: { ordenId: id, tecnicoId } },
      });
      if (!asignacion) throw AppError.conflict("El técnico no está asignado a esta orden");
      const limiteAnterior = (9999.99 - horas).toFixed(2);
      const actualizado = await tx.ordenTecnico.updateMany({
        where: { ordenId: id, tecnicoId, horasTrabajadas: { lte: limiteAnterior } },
        data: { horasTrabajadas: { increment: horas } },
      });
      if (actualizado.count !== 1) throw AppError.conflict("Las horas acumuladas del técnico no pueden superar 9999.99");
      return tx.ordenMantenimiento.findUnique({
        where: { id },
        include: ordenDetalleInclude,
      });
    });
  },

  async listarProveedoresRepuesto(id: number, repuestoId: number) {
    const orden = await prisma.ordenMantenimiento.findUnique({ where: { id } });
    if (!orden) throw AppError.notFound("Orden de mantenimiento no encontrada");
    if (orden.estadoOrdenId !== ESTADOS.EN_EJECUCION) {
      throw AppError.conflict("Solo se pueden consultar proveedores para una orden En Ejecución");
    }
    const repuesto = await prisma.repuesto.findUnique({ where: { id: repuestoId }, select: { activo: true } });
    if (!repuesto?.activo) throw AppError.notFound("Repuesto no encontrado o inactivo");
    const relaciones = await prisma.repuestoProveedor.findMany({
      where: { repuestoId, proveedor: { activo: true } },
      include: { proveedor: true },
      orderBy: { proveedorId: "asc" },
    });
    return rankSuppliers(relaciones);
  },

  async registrarRepuesto(id: number, usuarioId: number, data: { repuestoId: number; proveedorId: number; cantidad: number }) {
    const orden = await prisma.ordenMantenimiento.findUnique({
      where: { id },
      include: { estadoOrden: true },
    });
    if (!orden) throw AppError.notFound("Orden de mantenimiento no encontrada");
    if (orden.estadoOrdenId !== ESTADOS.EN_EJECUCION) {
      throw AppError.conflict("Solo se pueden registrar repuestos en estado En Ejecución");
    }

    return prisma.$transaction(async tx => {
      const repuesto = await tx.repuesto.findUnique({ where: { id: data.repuestoId } });
      if (!repuesto || !repuesto.activo) throw AppError.notFound("Repuesto no encontrado o inactivo");
      const relacion = await tx.repuestoProveedor.findUnique({
        where: {
          repuestoId_proveedorId: {
            repuestoId: data.repuestoId,
            proveedorId: data.proveedorId,
          },
        },
        include: { proveedor: true },
      });
      if (!relacion || !relacion.proveedor.activo) {
        throw AppError.conflict("El proveedor no está asociado al repuesto o está inactivo");
      }

      const descontado = await tx.repuesto.updateMany({
        where: { id: data.repuestoId, activo: true, stockActual: { gte: data.cantidad } },
        data: { stockActual: { decrement: data.cantidad } },
      });
      const suficiente = descontado.count === 1;
      await tx.ordenRepuesto.create({
        data: {
          ordenId: id,
          repuestoId: data.repuestoId,
          proveedorId: data.proveedorId,
          cantidad: data.cantidad,
          costoUnitario: relacion.precio,
          pendiente: !suficiente,
        },
      });

      if (!suficiente) {
        const cambio = await tx.ordenMantenimiento.updateMany({
          where: { id, estadoOrdenId: ESTADOS.EN_EJECUCION },
          data: { estadoOrdenId: ESTADOS.EN_ESPERA_REPUESTO },
        });
        if (cambio.count !== 1) throw AppError.conflict("La orden debe estar En Ejecución para registrar repuestos");
        await tx.historialEstadoOrden.create({
          data: {
            ordenId: id,
            estadoAnteriorId: ESTADOS.EN_EJECUCION,
            estadoNuevoId: ESTADOS.EN_ESPERA_REPUESTO,
            usuarioId,
            observacion: "Stock insuficiente de repuesto; orden en espera",
          },
        });
      }

      return tx.ordenMantenimiento.findUnique({
        where: { id },
        include: ordenDetalleInclude,
      });
    });
  },

  async completar(id: number, usuarioId: number, data: { observacion?: string }) {
    return prisma.$transaction(async tx => {
      const orden = await tx.ordenMantenimiento.findUnique({
        where: { id },
        include: { estadoOrden: true, tipoMantenimiento: { include: { clase: true } } },
      });
      if (!orden) throw AppError.notFound("Orden de mantenimiento no encontrada");
      if (orden.estadoOrdenId !== ESTADOS.EN_EJECUCION) {
        throw AppError.conflict(
          `Transición inválida desde estado ${orden.estadoOrden?.nombre ?? orden.estadoOrdenId}. Estado actual: ${orden.estadoOrden?.nombre ?? orden.estadoOrdenId}`,
        );
      }

      const tecnicos = await tx.ordenTecnico.findMany({ where: { ordenId: id } });
      if (!tecnicos.length || tecnicos.every(tecnico => Number(tecnico.horasTrabajadas) <= 0)) {
        throw AppError.conflict("Para completar se requiere al menos un técnico con horas mayores que cero");
      }
      const pendientes = await tx.ordenRepuesto.count({ where: { ordenId: id, pendiente: true } });
      if (pendientes > 0) throw AppError.conflict("No se puede completar una orden con repuestos pendientes");

      const repuestos = await tx.ordenRepuesto.findMany({ where: { ordenId: id } });
      const costoTotal = costoEnMoneda(calcularCostoAcumuladoCentimos(tecnicos, repuestos));
      const cierre = await tx.ordenMantenimiento.updateMany({
        where: { id, estadoOrdenId: ESTADOS.EN_EJECUCION },
        data: {
          estadoOrdenId: ESTADOS.COMPLETADA,
          fechaCierre: new Date(),
          costoTotal,
        },
      });
      if (cierre.count !== 1) {
        throw AppError.conflict("La orden cambió de estado antes de completar la operación");
      }

      await tx.historialEstadoOrden.create({
        data: {
          ordenId: id,
          estadoAnteriorId: ESTADOS.EN_EJECUCION,
          estadoNuevoId: ESTADOS.COMPLETADA,
          usuarioId,
          observacion: data.observacion ?? null,
        },
      });
      if (orden.tipoMantenimiento.clase.nombre === "Preventivo") {
        const activo = await tx.activo.findUnique({ where: { id: orden.activoId } });
        if (!activo) throw AppError.notFound("El vehículo de la orden no existe");
        const ultimaLectura = await tx.lecturaPreventiva.findFirst({
          where: { activoId: orden.activoId },
          orderBy: [{ fechaLectura: "desc" }, { id: "desc" }],
        });
        await tx.activo.update({
          where: { id: orden.activoId },
          data: { kilometrajeBasePreventivo: ultimaLectura?.kilometraje ?? activo.kilometrajeActual },
        });
        await tx.ordenPreventivaAbierta.deleteMany({ where: { ordenId: id } });
      }
      await this.actualizarActivoAlCerrar(tx, orden.activoId, usuarioId, id, data.observacion);
      const actualizada = await tx.ordenMantenimiento.findUnique({
        where: { id },
        include: ordenDetalleInclude,
      });
      if (!actualizada) throw AppError.notFound("Orden de mantenimiento no encontrada");
      return actualizada;
    });
  },

  async cancelar(id: number, usuarioId: number, data: { observacion: string }) {
    return prisma.$transaction(async tx => {
      const orden = await tx.ordenMantenimiento.findUnique({
        where: { id },
        include: { estadoOrden: true },
      });
      if (!orden) throw AppError.notFound("Orden de mantenimiento no encontrada");
      if (([ESTADOS.RECHAZADA, ESTADOS.COMPLETADA, ESTADOS.CANCELADA] as number[]).includes(orden.estadoOrdenId)) {
        throw AppError.conflict(`La orden está en estado final ${orden.estadoOrden?.nombre ?? orden.estadoOrdenId}; no admite acciones posteriores`);
      }

      const cierre = await tx.ordenMantenimiento.updateMany({
        where: { id, estadoOrdenId: orden.estadoOrdenId },
        data: { estadoOrdenId: ESTADOS.CANCELADA, fechaCierre: new Date() },
      });
      if (cierre.count !== 1) {
        throw AppError.conflict("La orden cambió de estado antes de completar la operación");
      }
      await tx.historialEstadoOrden.create({
        data: {
          ordenId: id,
          estadoAnteriorId: orden.estadoOrdenId,
          estadoNuevoId: ESTADOS.CANCELADA,
          usuarioId,
          observacion: data.observacion,
        },
      });
      await tx.ordenPreventivaAbierta.deleteMany({ where: { ordenId: id } });
      if (orden.estadoOrdenId === ESTADOS.EN_EJECUCION || orden.estadoOrdenId === ESTADOS.EN_ESPERA_REPUESTO) {
        await this.actualizarActivoAlCerrar(tx, orden.activoId, usuarioId, id, data.observacion);
      }
      const actualizada = await tx.ordenMantenimiento.findUnique({
        where: { id },
        include: ordenDetalleInclude,
      });
      if (!actualizada) throw AppError.notFound("Orden de mantenimiento no encontrada");
      return actualizada;
    });
  },

  async transicionar(
    id: number,
    usuarioId: number,
    estadoOrigen: number,
    estadoDestino: number,
    observacion: string | undefined,
    update: (tx: Prisma.TransactionClient, orden: { activoId: number; tipoMantenimientoId: number; fechaInicio: Date | null }) => Promise<unknown>,
  ) {
    const orden = await prisma.ordenMantenimiento.findUnique({
      where: { id },
      include: { estadoOrden: true },
    });
    if (!orden) throw AppError.notFound("Orden de mantenimiento no encontrada");
    if (orden.estadoOrdenId !== estadoOrigen) {
      throw AppError.conflict(
        `Transición inválida desde estado ${orden.estadoOrden?.nombre ?? orden.estadoOrdenId}. Estado actual: ${orden.estadoOrden?.nombre ?? orden.estadoOrdenId}`,
      );
    }

    return prisma.$transaction(async tx => {
      // Revalidar dentro de la transacción. La lectura previa solo permite
      // devolver 404/409 rápidamente; no es suficiente para coordinar dos
      // acciones concurrentes sobre la misma orden.
      const current = await tx.ordenMantenimiento.findUnique({
        where: { id },
        include: { estadoOrden: true },
      });
      if (!current) throw AppError.notFound("Orden de mantenimiento no encontrada");
      if (current.estadoOrdenId !== estadoOrigen) {
        throw AppError.conflict(
          `Transición inválida desde estado ${current.estadoOrden?.nombre ?? current.estadoOrdenId}. Estado actual: ${current.estadoOrden?.nombre ?? current.estadoOrdenId}`,
        );
      }

      await update(tx, current);
      const transition = await tx.ordenMantenimiento.updateMany({
        where: { id, estadoOrdenId: estadoOrigen },
        data: { estadoOrdenId: estadoDestino },
      });
      if (transition.count !== 1) {
        throw AppError.conflict("La orden cambió de estado antes de completar la operación");
      }
      await tx.historialEstadoOrden.create({
        data: {
          ordenId: id,
          estadoAnteriorId: estadoOrigen,
          estadoNuevoId: estadoDestino,
          usuarioId,
          observacion: observacion ?? null,
        },
      });
      const updated = await tx.ordenMantenimiento.findUnique({
        where: { id },
        include: ordenDetalleInclude,
      });
      if (!updated) throw AppError.notFound("Orden de mantenimiento no encontrada");
      return updated;
    });
  },

  async actualizarActivoAlCerrar(tx: Prisma.TransactionClient, activoId: number, usuarioId: number, ordenId: number, observacion?: string) {
    const ordenesActivas = await tx.ordenMantenimiento.count({
      where: {
        activoId,
        id: { not: ordenId },
        estadoOrdenId: ESTADOS.EN_EJECUCION,
      },
    });
    if (ordenesActivas === 0) {
      const activo = await tx.activo.findUnique({ where: { id: activoId }, include: { estadoActivo: true } });
      if (activo && activo.estadoActivoId === 2) {
        await tx.activo.update({ where: { id: activoId }, data: { estadoActivoId: 1 } });
        await tx.historialEstadoActivo.create({
          data: {
            activoId,
            estadoAnteriorId: 2,
            estadoNuevoId: 1,
            usuarioId,
            ordenId,
            observacion: observacion ?? "Automático: no quedan órdenes en ejecución",
          },
        });
      }
    }
  },

  diasTranscurridos(fechaSolicitud: Date) {
    return Math.max(0, Math.floor((Date.now() - fechaSolicitud.getTime()) / 86400000));
  },
};
