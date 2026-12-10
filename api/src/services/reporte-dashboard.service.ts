import type { Prisma } from "../generated/prisma/client";
import type { RangoFechas } from "../dtos/rango-fechas.dto";
import { prisma } from "../config/prisma";
import { preventivoService } from "./preventivo.service";
import { rankSuppliers } from "../utils/rank-suppliers";

const repuestoDashboardInclude = {
  unidadMedida: true,
  proveedores: {
    include: { proveedor: { select: { id: true, nombre: true, activo: true } } },
  },
} satisfies Prisma.RepuestoInclude;

export const reporteDashboardService = {
  async consultarOrdenes(rango?: RangoFechas) {
    const [estados, ordenesPorEstado] = await Promise.all([
      prisma.estadoOrden.findMany({
        select: { id: true, nombre: true },
        orderBy: { id: "asc" },
      }),
      prisma.ordenMantenimiento.groupBy({
        by: ["estadoOrdenId"],
        ...(rango && { where: { fechaSolicitud: { gte: rango.fechaInicio, lte: rango.fechaFin } } }),
        _count: { _all: true },
        _sum: { costoTotal: true },
      }),
    ]);
    const resumenPorEstado = new Map(
      ordenesPorEstado.map(grupo => [grupo.estadoOrdenId, grupo]),
    );

    return estados.map(estado => {
      const resumen = resumenPorEstado.get(estado.id);
      return {
        ...estado,
        cantidad: resumen?._count._all ?? 0,
        costoTotal: resumen?._sum.costoTotal?.toFixed(2) ?? "0.00",
      };
    });
  },

  async consultarPreventivo() {
    const evaluacion = await preventivoService.obtenerUltimaEvaluacion();
    if (!evaluacion) return null;

    const alertas = evaluacion.resultados
      .filter(resultado => resultado.estado === "PROXIMO" || resultado.estado === "VENCIDO")
      .sort((a, b) => (b.porcentajeUso ?? -1) - (a.porcentajeUso ?? -1)
        || a.activo.codigo.localeCompare(b.activo.codigo, "es"))
      .slice(0, 10)
      .map(resultado => ({
        activo: resultado.activo,
        estado: resultado.estado,
        kilometrajeActual: resultado.kilometrajeActual,
        kilometrajeBase: resultado.kilometrajeBase,
        umbralKm: resultado.umbralKm,
        usoAcumuladoKm: resultado.usoAcumuladoKm,
        porcentajeUso: resultado.porcentajeUso,
        porcentajeAviso: resultado.porcentajeAviso,
        necesitaEvaluacion: resultado.necesitaEvaluacion,
        ordenPreventivaAbierta: resultado.ordenPreventivaAbierta,
      }));

    return { ejecutadaEn: evaluacion.ejecutadaEn, alertas };
  },

  async consultarStock() {
    const repuestos = await prisma.repuesto.findMany({
      where: { activo: true },
      include: repuestoDashboardInclude,
      orderBy: [{ nombre: "asc" }, { id: "asc" }],
    });
    return repuestos
      .filter(repuesto => repuesto.stockActual < repuesto.stockMinimo)
      .map(repuesto => {
        const proveedores = rankSuppliers(
          repuesto.proveedores.filter(relacion => relacion.proveedor.activo),
        );
        const recomendado = proveedores.find(proveedor => proveedor.recomendado);
        return {
          id: repuesto.id,
          codigo: repuesto.codigo,
          nombre: repuesto.nombre,
          stockActual: repuesto.stockActual,
          stockMinimo: repuesto.stockMinimo,
          faltanteStock: repuesto.stockMinimo - repuesto.stockActual,
          unidadMedida: repuesto.unidadMedida,
          proveedorRecomendado: recomendado
            ? {
                id: recomendado.proveedor.id,
                nombre: recomendado.proveedor.nombre,
                precio: recomendado.precio,
                tiempoEntregaDias: recomendado.tiempoEntregaDias,
                puntajeProveedor: recomendado.puntajeProveedor,
              }
            : null,
        };
      })
      .sort((a, b) => b.faltanteStock - a.faltanteStock || a.nombre.localeCompare(b.nombre, "es"));

  },

  async consultar(rango?: RangoFechas) {
    const [ordenesPorEstado, evaluacionPreventiva, alertasStock] = await Promise.all([
      this.consultarOrdenes(rango),
      this.consultarPreventivo(),
      this.consultarStock(),
    ]);
    return { ordenesPorEstado, evaluacionPreventiva, alertasStock };
  },
};
