import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../config/prisma";
import type { RangoFechas } from "../dtos/rango-fechas.dto";

const ordenReporteInclude = {
  activo: {
    select: {
      codigo: true,
      nombre: true,
      categoria: { select: { id: true, nombre: true } },
    },
  },
  repuestos: {
    where: { pendiente: false },
    select: { cantidad: true, costoUnitario: true },
  },
  tecnicos: {
    select: { horasTrabajadas: true, tarifaHoraAplicada: true },
  },
} satisfies Prisma.OrdenMantenimientoInclude;

type OrdenReporte = Prisma.OrdenMantenimientoGetPayload<{ include: typeof ordenReporteInclude }>;

export interface DetalleOrdenReporte {
  numeroOrden: string;
  activo: string;
  categoria: string;
  costoRepuestos: number;
  costoManoObra: number;
}

export interface ResumenCategoriaReporte {
  categoria: string;
  cantidadOrdenes: number;
  costoRepuestos: number;
  costoManoObra: number;
  costoTotal: number;
}

export interface DatosReporteCostosCategoria {
  detalleOrdenes: DetalleOrdenReporte[];
  resumenCategorias: ResumenCategoriaReporte[];
}

function decimalAUnidadesMenores(value: { toString(): string }, escala: number): bigint {
  const [whole = "0", fraction = ""] = value.toString().split(".");
  const sign = whole.startsWith("-") ? -1n : 1n;
  const absoluteWhole = whole.replace("-", "");
  const factor = 10n ** BigInt(escala);
  const decimals = BigInt((fraction + "0".repeat(escala)).slice(0, escala) || "0");
  return sign * (BigInt(absoluteWhole || "0") * factor + decimals);
}

function costoManoObraEnCentimos(orden: OrdenReporte): bigint {
  return orden.tecnicos.reduce((total, asignacion) => {
    const horasEnCentimos = decimalAUnidadesMenores(asignacion.horasTrabajadas, 2);
    const tarifaEnCentimos = decimalAUnidadesMenores(asignacion.tarifaHoraAplicada, 2);
    return total + (horasEnCentimos * tarifaEnCentimos + 50n) / 100n;
  }, 0n);
}

function costoRepuestosEnCentimos(orden: OrdenReporte): bigint {
  return orden.repuestos.reduce((total, uso) => {
    return total + BigInt(uso.cantidad) * decimalAUnidadesMenores(uso.costoUnitario, 2);
  }, 0n);
}

function aMoneda(centimos: bigint): number {
  return Number(centimos) / 100;
}

export const reporteCostosCategoriaService = {
  async consultar(rango: RangoFechas): Promise<DatosReporteCostosCategoria> {
    const ordenes = await prisma.ordenMantenimiento.findMany({
      where: {
        estadoOrdenId: 7,
        fechaCierre: { gte: rango.fechaInicio, lte: rango.fechaFin },
      },
      include: ordenReporteInclude,
      orderBy: [{ fechaCierre: "asc" }, { id: "asc" }],
    });

    return this.agrupar(ordenes);
  },

  agrupar(ordenes: OrdenReporte[]): DatosReporteCostosCategoria {
    const acumuladosPorCategoria = new Map<number, {
      categoria: string;
      cantidadOrdenes: number;
      costoRepuestosCentimos: bigint;
      costoManoObraCentimos: bigint;
    }>();

    const detalleOrdenes = ordenes.map(orden => {
      const repuestos = costoRepuestosEnCentimos(orden);
      const manoObra = costoManoObraEnCentimos(orden);
      const categoriaId = orden.activo.categoria.id;
      const acumulado = acumuladosPorCategoria.get(categoriaId) ?? {
        categoria: orden.activo.categoria.nombre,
        cantidadOrdenes: 0,
        costoRepuestosCentimos: 0n,
        costoManoObraCentimos: 0n,
      };

      acumulado.cantidadOrdenes += 1;
      acumulado.costoRepuestosCentimos += repuestos;
      acumulado.costoManoObraCentimos += manoObra;
      acumuladosPorCategoria.set(categoriaId, acumulado);

      return {
        numeroOrden: orden.codigo,
        activo: `${orden.activo.codigo} - ${orden.activo.nombre}`,
        categoria: orden.activo.categoria.nombre,
        costoRepuestos: aMoneda(repuestos),
        costoManoObra: aMoneda(manoObra),
      };
    });

    const resumenCategorias = [...acumuladosPorCategoria.values()]
      .map(categoria => {
        const costoTotalCentimos = categoria.costoRepuestosCentimos + categoria.costoManoObraCentimos;
        return {
          categoria: categoria.categoria,
          cantidadOrdenes: categoria.cantidadOrdenes,
          costoRepuestos: aMoneda(categoria.costoRepuestosCentimos),
          costoManoObra: aMoneda(categoria.costoManoObraCentimos),
          costoTotal: aMoneda(costoTotalCentimos),
        };
      })
      .sort((a, b) => a.categoria.localeCompare(b.categoria, "es"));

    return { detalleOrdenes, resumenCategorias };
  },
};
