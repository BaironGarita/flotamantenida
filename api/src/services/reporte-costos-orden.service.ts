import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../config/prisma";
import { AppError } from "../utils/app-error";
import { calcularCostoAcumuladoCentimos, costoEnMoneda } from "../utils/order-cost";

const COSTO_TOLERANCIA_PORCENTAJE = 15;

const ordenCostosInclude = {
  activo: { select: { id: true, codigo: true, nombre: true } },
  estadoOrden: { select: { id: true, nombre: true } },
  tipoMantenimiento: { select: { id: true, nombre: true } },
  prioridad: { select: { id: true, nombre: true } },
  repuestos: {
    include: {
      repuesto: {
        select: {
          id: true,
          codigo: true,
          nombre: true,
          unidadMedida: { select: { id: true, nombre: true, abreviatura: true } },
        },
      },
      proveedor: { select: { id: true, nombre: true } },
    },
    orderBy: [{ fechaRegistro: "asc" }, { id: "asc" }],
  },
  tecnicos: {
    include: { tecnico: { select: { id: true, nombreCompleto: true } } },
    orderBy: [{ fechaAsignacion: "asc" }, { tecnicoId: "asc" }],
  },
} satisfies Prisma.OrdenMantenimientoInclude;

type OrdenCostos = Prisma.OrdenMantenimientoGetPayload<{ include: typeof ordenCostosInclude }>;

function porcentaje(part: bigint, total: bigint): number {
  if (total <= 0n) return 0;
  return Number((part * 10000n + total / 2n) / total) / 100;
}

function presentarRepuesto(linea: OrdenCostos["repuestos"][number]) {
  const subtotal = calcularCostoAcumuladoCentimos([], [{ ...linea, pendiente: false }]);
  return {
    id: linea.id,
    repuesto: linea.repuesto,
    proveedor: linea.proveedor,
    cantidad: linea.cantidad,
    costoUnitario: linea.costoUnitario.toString(),
    subtotal: costoEnMoneda(subtotal),
    fechaRegistro: linea.fechaRegistro,
  };
}

export const reporteCostosOrdenService = {
  async consultar(ordenId: number) {
    const orden = await prisma.ordenMantenimiento.findUnique({
      where: { id: ordenId },
      include: ordenCostosInclude,
    });
    if (!orden) throw AppError.notFound("Orden de mantenimiento no encontrada");

    const repuestosUtilizados = orden.repuestos.filter(linea => !linea.pendiente);
    const repuestosPendientes = orden.repuestos.filter(linea => linea.pendiente);
    const costoRepuestosCentimos = calcularCostoAcumuladoCentimos([], repuestosUtilizados);
    const costoPendienteCentimos = calcularCostoAcumuladoCentimos(
      [],
      repuestosPendientes.map(linea => ({ ...linea, pendiente: false })),
    );
    const costoManoObraCentimos = calcularCostoAcumuladoCentimos(orden.tecnicos, []);
    const costoActualCentimos = costoRepuestosCentimos + costoManoObraCentimos;
    const costoProyectadoCentimos = costoActualCentimos + costoPendienteCentimos;
    const [grupoComparable] = orden.prioridadId === null
      ? []
      : await prisma.ordenMantenimiento.groupBy({
          by: ["tipoMantenimientoId", "prioridadId"],
          where: {
            id: { not: orden.id },
            estadoOrdenId: 7,
            tipoMantenimientoId: orden.tipoMantenimientoId,
            prioridadId: orden.prioridadId,
          },
          _avg: { costoTotal: true },
          _count: { _all: true },
        });

    const costoPromedio = grupoComparable?._avg.costoTotal ?? null;
    const promedio = costoPromedio === null ? null : Number(costoPromedio);
    const total = Number(costoEnMoneda(costoActualCentimos));
    const diferencia = promedio !== null && promedio > 0
      ? ((total - promedio) / promedio) * 100
      : null;
    const tecnicoRows = orden.tecnicos.map(asignacion => ({
      tecnico: asignacion.tecnico,
      horasTrabajadas: asignacion.horasTrabajadas.toString(),
      tarifaHoraAplicada: asignacion.tarifaHoraAplicada.toString(),
      costo: costoEnMoneda(calcularCostoAcumuladoCentimos([asignacion], [])),
    }));

    return {
      orden: {
        id: orden.id,
        codigo: orden.codigo,
        activo: orden.activo,
        estadoOrden: orden.estadoOrden,
        tipoMantenimiento: orden.tipoMantenimiento,
        prioridad: orden.prioridad,
        fechaSolicitud: orden.fechaSolicitud,
        fechaCierre: orden.fechaCierre,
      },
      resumen: {
        costoRepuestosUtilizados: costoEnMoneda(costoRepuestosCentimos),
        costoRepuestosPendientes: costoEnMoneda(costoPendienteCentimos),
        costoManoObra: costoEnMoneda(costoManoObraCentimos),
        costoActual: costoEnMoneda(costoActualCentimos),
        costoProyectado: costoEnMoneda(costoProyectadoCentimos),
        proporciones: {
          repuestos: porcentaje(costoRepuestosCentimos, costoActualCentimos),
          manoObra: porcentaje(costoManoObraCentimos, costoActualCentimos),
        },
      },
      repuestosUtilizados: repuestosUtilizados.map(presentarRepuesto),
      repuestosPendientes: repuestosPendientes.map(presentarRepuesto),
      manoObra: tecnicoRows,
      comparacion: {
        cantidadOrdenes: grupoComparable?._count._all ?? 0,
        costoPromedio: promedio === null ? null : promedio.toFixed(2),
        diferenciaPorcentual: diferencia === null ? null : Math.round(diferencia * 100) / 100,
        dentroTolerancia: diferencia === null
          ? null
          : Math.abs(diferencia) <= COSTO_TOLERANCIA_PORCENTAJE,
        toleranciaPorcentaje: COSTO_TOLERANCIA_PORCENTAJE,
      },
    };
  },
};
