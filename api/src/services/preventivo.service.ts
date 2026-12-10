import { AppError } from "../utils/app-error";
import { prisma } from "../config/prisma";
import type { Prisma } from "../generated/prisma/client";
import type { CrearOrdenPreventivaDto, LecturaPreventivaDto } from "../dtos/preventivo.dto";
import { calcularEstadoPreventivo } from "../utils/preventive-calculation";
import { generarCodigoOrden } from "../utils/order-code";
import { isNotPastDate } from "../utils/date-validation";

const estadosAdministrativosNoOperables = [3, 4];
const estadosFinalesOrden = [4, 7, 8];

function proponerOrden(estado: string, usoKm: number | null, umbralKm: number) {
  if (estado !== "PROXIMO" && estado !== "VENCIDO") return null;
  return {
    prioridadId: estado === "VENCIDO" ? 3 : 2,
    prioridad: estado === "VENCIDO" ? "Alta" : "Media",
    motivo: `Mantenimiento preventivo por kilometraje (${usoKm} de ${umbralKm} km)`,
  };
}

const resultadoInclude = {
  activo: {
    include: {
      categoria: true,
      estadoActivo: true,
      lecturasPreventivas: {
        orderBy: [{ fechaLectura: "desc" }, { id: "desc" }],
        take: 1,
      },
      ordenPreventivaAbierta: {
        include: { orden: { select: { id: true, codigo: true, estadoOrdenId: true } } },
      },
    },
  },
  lectura: true,
} satisfies Prisma.ResultadoEvaluacionPreventivaInclude;

const ejecucionInclude = {
  usuario: { select: { id: true, nombreCompleto: true } },
  resultados: {
    include: resultadoInclude,
    orderBy: [{ estado: "asc" }, { activoId: "asc" }],
  },
} satisfies Prisma.EjecucionEvaluacionPreventivaInclude;

function presentarResultado(resultado: Prisma.ResultadoEvaluacionPreventivaGetPayload<{ include: typeof resultadoInclude }>) {
  return {
    id: resultado.id,
    activo: {
      id: resultado.activo.id,
      codigo: resultado.activo.codigo,
      nombre: resultado.activo.nombre,
      kilometrajeActual: resultado.activo.kilometrajeActual,
      estadoActivo: resultado.activo.estadoActivo,
      categoria: resultado.activo.categoria,
    },
    estado: resultado.estado,
    kilometrajeActual: resultado.kilometrajeActual,
    kilometrajeBase: resultado.kilometrajeBase,
    usoAcumuladoKm: resultado.usoAcumuladoKm,
    umbralKm: resultado.umbralKm,
    porcentajeUso: resultado.porcentajeUso === null ? null : Number(resultado.porcentajeUso),
    porcentajeAviso: resultado.porcentajeAviso,
    lectura: resultado.lectura,
    ultimaLectura: resultado.activo.lecturasPreventivas[0] ?? null,
    necesitaEvaluacion: (resultado.activo.lecturasPreventivas[0]?.id ?? null) !== resultado.lecturaId
      || resultado.kilometrajeBase !== resultado.activo.kilometrajeBasePreventivo,
    ordenPreventivaAbierta: resultado.activo.ordenPreventivaAbierta?.orden ?? null,
    sugerenciaOrden: proponerOrden(resultado.estado, resultado.usoAcumuladoKm, resultado.umbralKm),
  };
}

function presentarEjecucion(ejecucion: Prisma.EjecucionEvaluacionPreventivaGetPayload<{ include: typeof ejecucionInclude }>) {
  const resultados = ejecucion.resultados.map(presentarResultado);
  const estados = ["SIN_LECTURAS", "AL_DIA", "PROXIMO", "VENCIDO"] as const;
  const resumen = Object.fromEntries(estados.map(estado => [
    estado,
    resultados.filter(resultado => resultado.estado === estado).length,
  ]));
  return {
    id: ejecucion.id,
    ejecutadaEn: ejecucion.ejecutadaEn,
    usuario: ejecucion.usuario,
    resumen,
    resultados: resultados
      .filter(resultado => resultado.estado === "PROXIMO" || resultado.estado === "VENCIDO")
      .sort((a, b) => (b.porcentajeUso ?? 0) - (a.porcentajeUso ?? 0) || a.activo.codigo.localeCompare(b.activo.codigo)),
  };
}

async function obtenerUltimaEvaluacionDeActivo(tx: Prisma.TransactionClient, activoId: number) {
  return tx.resultadoEvaluacionPreventiva.findFirst({
    where: { activoId },
    include: { ...resultadoInclude, ejecucion: true },
    orderBy: { id: "desc" },
  });
}


export const preventivoService = {
  async listarTipos() {
    return prisma.tipoMantenimiento.findMany({
      where: { activo: true, clase: { nombre: "Preventivo" } },
      include: { especialidad: true },
      orderBy: [{ nombre: "asc" }, { id: "asc" }],
    });
  },

  async obtenerActivo(activoId: number) {
    const activo = await prisma.activo.findUnique({
      where: { id: activoId },
      include: {
        categoria: true,
        estadoActivo: true,
        lecturasPreventivas: {
          include: { usuario: { select: { id: true, nombreCompleto: true } } },
          orderBy: [{ fechaLectura: "desc" }, { id: "desc" }],
          take: 10,
        },
        ordenPreventivaAbierta: {
          include: { orden: { include: { estadoOrden: true } } },
        },
      },
    });
    if (!activo) throw AppError.notFound("El vehículo indicado no existe");

    const [ultimaEvaluacion, ultimoCierre] = await Promise.all([
      obtenerUltimaEvaluacionDeActivo(prisma, activoId),
      prisma.ordenMantenimiento.findFirst({
        where: { activoId, estadoOrdenId: 7, fechaCierre: { not: null }, tipoMantenimiento: { clase: { nombre: "Preventivo" } } },
        orderBy: [{ fechaCierre: "desc" }, { id: "desc" }],
        select: { fechaCierre: true },
      }),
    ]);
    const ultimaLectura = activo.lecturasPreventivas[0] ?? null;
    const fechaCierre = ultimoCierre?.fechaCierre;
    const base = activo.kilometrajeBasePreventivo;
    const reinicioPorCierre = fechaCierre && (!ultimaEvaluacion || fechaCierre > ultimaEvaluacion.ejecucion.ejecutadaEn)
      ? {
        ...calcularEstadoPreventivo(ultimaLectura ? base : null, base, activo.categoria.intervaloKm, activo.categoria.porcentajeAviso),
        fechaCierre,
        necesitaEvaluacion: !!ultimaLectura && ultimaLectura.fechaLectura > fechaCierre,
      }
      : null;
    return {
      activo: {
        id: activo.id,
        codigo: activo.codigo,
        nombre: activo.nombre,
        estadoActivoId: activo.estadoActivoId,
        kilometrajeActual: activo.kilometrajeActual,
        kilometrajeBasePreventivo: activo.kilometrajeBasePreventivo,
        categoria: activo.categoria,
        estadoActivo: activo.estadoActivo,
      },
      ultimaLectura,
      lecturas: activo.lecturasPreventivas,
      estadoActual: calcularEstadoPreventivo(ultimaLectura?.kilometraje ?? null, base, activo.categoria.intervaloKm, activo.categoria.porcentajeAviso),
      reinicioPorCierre,
      ultimaEvaluacion: ultimaEvaluacion ? {
        ...presentarResultado(ultimaEvaluacion),
        ejecutadaEn: ultimaEvaluacion.ejecucion.ejecutadaEn,
      } : null,
      ordenPreventivaAbierta: activo.ordenPreventivaAbierta?.orden ?? null,
    };
  },

  async registrarLectura(activoId: number, usuarioId: number, { kilometraje, fechaLectura }: LecturaPreventivaDto) {
    return prisma.$transaction(async tx => {
      const activo = await tx.activo.findUnique({
        where: { id: activoId },
        include: {
          lecturasPreventivas: {
            orderBy: [{ fechaLectura: "desc" }, { id: "desc" }],
            take: 1,
          },
        },
      });
      if (!activo) throw AppError.notFound("El vehículo indicado no existe");
      if (estadosAdministrativosNoOperables.includes(activo.estadoActivoId)) {
        throw AppError.conflict("No se pueden registrar lecturas en un vehículo Fuera de Servicio o Dado de Baja");
      }

      const ultimaLectura = activo.lecturasPreventivas[0];
      const valorAnterior = Math.max(activo.kilometrajeActual, ultimaLectura?.kilometraje ?? 0);
      if (kilometraje < valorAnterior) {
        const message = `La lectura no puede ser menor al kilometraje anterior (${valorAnterior} km)`;
        throw AppError.badRequest(message, [{ field: "kilometraje", message }]);
      }
      if (fechaLectura && ultimaLectura?.fechaLectura && fechaLectura < ultimaLectura.fechaLectura.toISOString().slice(0, 10)) {
        const message = "La fecha no puede ser anterior a la última lectura registrada";
        throw AppError.badRequest(message, [{ field: "fechaLectura", message }]);
      }
      const fechaRegistrada = fechaLectura && !isNotPastDate(fechaLectura) ? new Date(`${fechaLectura}T00:00:00Z`) : new Date();
      const lectura = await tx.lecturaPreventiva.create({
        data: { activoId, usuarioId, kilometraje, fechaLectura: fechaRegistrada },
        include: { usuario: { select: { id: true, nombreCompleto: true } } },
      });
      await tx.activo.update({
        where: { id: activoId },
        data: { kilometrajeActual: kilometraje },
      });
      return lectura;
    });
  },

  async evaluar(usuarioId: number) {
    return prisma.$transaction(async tx => {
      const activos = await tx.activo.findMany({
        where: { estadoActivoId: { notIn: estadosAdministrativosNoOperables } },
        include: {
          categoria: true,
          lecturasPreventivas: {
            orderBy: [{ fechaLectura: "desc" }, { id: "desc" }],
            take: 1,
          },
        },
        orderBy: [{ codigo: "asc" }, { id: "asc" }],
      });
      const evaluacion = await tx.ejecucionEvaluacionPreventiva.create({
        data: { usuarioId },
      });
      const resultados = activos.map(activo => {
        const lectura = activo.lecturasPreventivas[0] ?? null;
        const calculo = calcularEstadoPreventivo(
          lectura?.kilometraje ?? null,
          activo.kilometrajeBasePreventivo,
          activo.categoria.intervaloKm,
          activo.categoria.porcentajeAviso,
        );
        return {
          ejecucionId: evaluacion.id,
          activoId: activo.id,
          lecturaId: lectura?.id ?? null,
          ...calculo,
          estado: calculo.estado,
          kilometrajeActual: calculo.kilometrajeActual,
          kilometrajeBase: calculo.kilometrajeBase,
          usoAcumuladoKm: calculo.usoAcumuladoKm,
          umbralKm: calculo.umbralKm,
          porcentajeUso: calculo.porcentajeUso?.toFixed(2) ?? null,
        };
      });
      if (resultados.length) {
        await tx.resultadoEvaluacionPreventiva.createMany({ data: resultados });
      }
      const completa = await tx.ejecucionEvaluacionPreventiva.findUnique({
        where: { id: evaluacion.id },
        include: ejecucionInclude,
      });
      if (!completa) throw AppError.internalServer();
      return presentarEjecucion(completa);
    });
  },

  async obtenerUltimaEvaluacion() {
    const evaluacion = await prisma.ejecucionEvaluacionPreventiva.findFirst({
      include: ejecucionInclude,
      orderBy: [{ ejecutadaEn: "desc" }, { id: "desc" }],
    });
    return evaluacion ? presentarEjecucion(evaluacion) : null;
  },

  async generarOrden(activoId: number, usuarioId: number, data: CrearOrdenPreventivaDto) {
    return prisma.$transaction(async tx => {
      const activo = await tx.activo.findUnique({ where: { id: activoId } });
      if (!activo) throw AppError.notFound("El vehículo indicado no existe");
      if (estadosAdministrativosNoOperables.includes(activo.estadoActivoId)) {
        throw AppError.conflict("No se puede generar mantenimiento preventivo para un vehículo no operable");
      }
      if (activo.estadoActivoId === 2) {
        throw AppError.conflict("El vehículo está En Mantenimiento. Solo se admite una solicitud de Emergencia.");
      }
      const tipo = await tx.tipoMantenimiento.findUnique({
        where: { id: data.tipoMantenimientoId },
        include: { clase: true },
      });
      if (!tipo || !tipo.activo || tipo.clase.nombre !== "Preventivo") {
        throw AppError.badRequest("Seleccione un tipo de mantenimiento preventivo activo");
      }

      const [abierta, ordenExistente, resultado, ultimaLectura] = await Promise.all([
        tx.ordenPreventivaAbierta.findUnique({ where: { activoId } }),
        tx.ordenMantenimiento.findFirst({
          where: {
            activoId,
            estadoOrdenId: { notIn: estadosFinalesOrden },
            tipoMantenimiento: { clase: { nombre: "Preventivo" } },
          },
          select: { id: true },
        }),
        obtenerUltimaEvaluacionDeActivo(tx, activoId),
        tx.lecturaPreventiva.findFirst({
          where: { activoId },
          orderBy: [{ fechaLectura: "desc" }, { id: "desc" }],
        }),
      ]);
      if (abierta || ordenExistente) {
        throw AppError.conflict("El vehículo ya tiene una orden preventiva abierta");
      }
      if (!resultado || !ultimaLectura || resultado.lecturaId !== ultimaLectura.id
          || resultado.kilometrajeBase !== activo.kilometrajeBasePreventivo) {
        throw AppError.conflict("Registre una evaluación actualizada antes de generar la orden preventiva");
      }
      const sugerencia = proponerOrden(resultado.estado, resultado.usoAcumuladoKm, resultado.umbralKm);
      if (!sugerencia) {
        throw AppError.conflict("Solo se puede generar una orden cuando el preventivo está Próximo o Vencido");
      }

      const orden = await tx.ordenMantenimiento.create({
        data: {
          codigo: await generarCodigoOrden(tx),
          activoId,
          tipoMantenimientoId: tipo.id,
          estadoOrdenId: 1,
          usuarioSolicitanteId: usuarioId,
          motivo: sugerencia.motivo,
          prioridadId: sugerencia.prioridadId,
          kilometrajeAlSolicitar: ultimaLectura.kilometraje,
        },
      });
      await tx.ordenPreventivaAbierta.create({
        data: { activoId, ordenId: orden.id },
      });
      await tx.historialEstadoOrden.create({
        data: {
          ordenId: orden.id,
          estadoAnteriorId: null,
          estadoNuevoId: 1,
          usuarioId,
          observacion: "Orden preventiva generada desde una evaluación manual",
        },
      });
      return tx.ordenMantenimiento.findUnique({
        where: { id: orden.id },
        include: {
          estadoOrden: true,
          activo: { select: { id: true, codigo: true, nombre: true } },
          tipoMantenimiento: { include: { clase: true, especialidad: true } },
          prioridad: true,
        },
      });
    });
  },
};
