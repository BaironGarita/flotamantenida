import ExcelJS from "exceljs";
import type { Response } from "express";
import type { DatosReporteCostosCategoria } from "./reporte-costos-categoria.service";

export const UMBRAL_COSTO_ALTO = 600_000;

const FORMATO_MONEDA = '"₡"#,##0.00';
const ESTILO_ENCABEZADO = {
  font: { bold: true, color: { argb: "FFFFFFFF" } },
  fill: { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FF1F4E78" } },
  border: {
    top: { style: "thin" as const, color: { argb: "FF17365D" } },
    left: { style: "thin" as const, color: { argb: "FF17365D" } },
    bottom: { style: "thin" as const, color: { argb: "FF17365D" } },
    right: { style: "thin" as const, color: { argb: "FF17365D" } },
  },
};

// El resultado inicial permite ver los totales sin esperar el recálculo de Excel.
// La fórmula se conserva para que las ediciones posteriores sigan recalculándose.
function sumarImportes(importes: number[]): number {
  return importes.reduce((total, importe) => total + Math.round(importe * 100), 0) / 100;
}

function configurarLibro(workbook: ExcelJS.Workbook): void {
  workbook.creator = "Flota Mantenida";
  workbook.created = new Date();
  workbook.calcProperties.fullCalcOnLoad = true;
}

function construirResumen(workbook: ExcelJS.Workbook, datos: DatosReporteCostosCategoria): void {
  const sheet = workbook.addWorksheet("Resumen por categoría");
  sheet.columns = [
    { header: "Categoría", key: "categoria", width: 32 },
    { header: "Cantidad de órdenes", key: "cantidadOrdenes", width: 22 },
    { header: "Costo repuestos", key: "costoRepuestos", width: 20 },
    { header: "Costo mano de obra", key: "costoManoObra", width: 23 },
    { header: "Costo total", key: "costoTotal", width: 20 },
  ];
  sheet.getRow(1).eachCell(cell => { cell.style = ESTILO_ENCABEZADO; });
  sheet.views = [{ state: "frozen", ySplit: 1 }];

  datos.resumenCategorias.forEach(categoria => sheet.addRow(categoria));
  const ultimaFilaDatos = sheet.rowCount;
  const filaTotal = ultimaFilaDatos + 1;
  const filaTotalGeneral = sheet.getRow(filaTotal);
  filaTotalGeneral.getCell(1).value = "Total general";

  const resultados = [
    datos.resumenCategorias.reduce((total, categoria) => total + categoria.cantidadOrdenes, 0),
    sumarImportes(datos.resumenCategorias.map(categoria => categoria.costoRepuestos)),
    sumarImportes(datos.resumenCategorias.map(categoria => categoria.costoManoObra)),
    sumarImportes(datos.resumenCategorias.map(categoria => categoria.costoTotal)),
  ];
  for (const column of [2, 3, 4, 5]) {
    const formula = ultimaFilaDatos >= 2
      ? `SUM(${String.fromCharCode(64 + column)}2:${String.fromCharCode(64 + column)}${ultimaFilaDatos})`
      : "SUM(0)";
    filaTotalGeneral.getCell(column).value = { formula, result: resultados[column - 2] ?? 0 };
  }
  filaTotalGeneral.eachCell(cell => {
    cell.font = { bold: true };
    cell.border = { top: { style: "thin", color: { argb: "FF1F1F1F" } } };
  });

  for (const row of sheet.getRows(2, Math.max(datos.resumenCategorias.length, 1)) ?? []) {
    for (const column of [3, 4, 5]) row.getCell(column).numFmt = FORMATO_MONEDA;
  }
  for (const column of [3, 4, 5]) filaTotalGeneral.getCell(column).numFmt = FORMATO_MONEDA;

  if (ultimaFilaDatos >= 2) {
    sheet.addConditionalFormatting({
      ref: `E2:E${ultimaFilaDatos}`,
      rules: [{
        type: "cellIs",
        priority: 1,
        operator: "greaterThan",
        formulae: [UMBRAL_COSTO_ALTO],
        style: {
          fill: { type: "pattern", pattern: "solid", bgColor: { argb: "FFFFC7CE" } },
          font: { color: { argb: "FF9C0006" } },
        },
      }],
    });
  }
}

function construirDetalle(workbook: ExcelJS.Workbook, datos: DatosReporteCostosCategoria): void {
  const sheet = workbook.addWorksheet("Detalle de órdenes");
  sheet.columns = [
    { header: "Número de orden", key: "numeroOrden", width: 22 },
    { header: "Activo", key: "activo", width: 42 },
    { header: "Categoría", key: "categoria", width: 28 },
    { header: "Costo repuestos", key: "costoRepuestos", width: 20 },
    { header: "Costo mano de obra", key: "costoManoObra", width: 23 },
    { header: "Total", key: "total", width: 20 },
  ];
  sheet.getRow(1).eachCell(cell => { cell.style = ESTILO_ENCABEZADO; });
  sheet.views = [{ state: "frozen", ySplit: 1 }];

  datos.detalleOrdenes.forEach(orden => {
    const row = sheet.addRow({
      numeroOrden: orden.numeroOrden,
      activo: orden.activo,
      categoria: orden.categoria,
      costoRepuestos: orden.costoRepuestos,
      costoManoObra: orden.costoManoObra,
    });
    row.getCell(6).value = {
      formula: `SUM(D${row.number}:E${row.number})`,
      result: sumarImportes([orden.costoRepuestos, orden.costoManoObra]),
    };
    for (const column of [4, 5, 6]) row.getCell(column).numFmt = FORMATO_MONEDA;
  });
}

export const reporteExcelService = {
  construir(datos: DatosReporteCostosCategoria): ExcelJS.Workbook {
    const workbook = new ExcelJS.Workbook();
    configurarLibro(workbook);
    construirResumen(workbook, datos);
    construirDetalle(workbook, datos);
    return workbook;
  },

  async escribir(response: Response, datos: DatosReporteCostosCategoria): Promise<void> {
    const workbook = this.construir(datos);
    await workbook.xlsx.write(response);
    response.end();
  },
};
