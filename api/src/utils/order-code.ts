import type { Prisma } from "../generated/prisma/client";
import { AppError } from "./app-error";

export async function generarCodigoOrden(db: Pick<Prisma.TransactionClient, "ordenMantenimiento">) {
  const prefix = `OM-${new Date().getFullYear()}-`;
  const ultima = await db.ordenMantenimiento.findFirst({
    where: { codigo: { startsWith: prefix } },
    orderBy: { codigo: "desc" },
    select: { codigo: true },
  });
  const secuenciaAnterior = ultima ? Number(ultima.codigo.slice(-4)) : 0;
  if (!Number.isInteger(secuenciaAnterior) || secuenciaAnterior < 0 || secuenciaAnterior >= 9999) {
    throw AppError.conflict("No hay números de orden disponibles para el año actual");
  }
  return `${prefix}${String(secuenciaAnterior + 1).padStart(4, "0")}`;
}
