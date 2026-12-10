const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { authenticatedFetch } = require('./helpers/auth-test.cjs');
process.env.LOG_LEVEL = 'silent';
process.env.DATABASE_URL = 'mysql://test:test@127.0.0.1:3306/flota_test';
const ExcelJS = require('exceljs');
const { app } = require('../dist/server');
const { prisma } = require('../dist/config/prisma');

const originalFindMany = prisma.ordenMantenimiento.findMany;
let server;
let base;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  prisma.ordenMantenimiento.findMany = originalFindMany;
  await new Promise(resolve => server.close(resolve));
  await prisma.$disconnect();
});

const sampleOrders = [
  {
    codigo: 'OM-2026-0001',
    activo: {
      codigo: 'CPE-0001',
      nombre: 'Cabezal de prueba',
      categoria: { id: 1, nombre: 'Camión pesado' },
    },
    repuestos: [{ cantidad: 2, costoUnitario: '295000.00' }],
    tecnicos: [{ horasTrabajadas: '1.25', tarifaHoraAplicada: '8000.50' }],
  },
  {
    codigo: 'OM-2026-0002',
    activo: {
      codigo: 'CLV-0001',
      nombre: 'Camión de reparto',
      categoria: { id: 2, nombre: 'Camión liviano' },
    },
    repuestos: [{ cantidad: 1, costoUnitario: '100.00' }],
    tecnicos: [],
  },
];

test('descarga un Excel con las dos hojas, subtotales, fórmulas y umbral condicional', async () => {
  prisma.ordenMantenimiento.findMany = async args => {
    assert.equal(args.where.estadoOrdenId, 7);
    assert.deepEqual(args.where.fechaCierre, {
      gte: new Date('2026-07-01T00:00:00.000Z'),
      lte: new Date('2026-07-31T23:59:59.999Z'),
    });
    assert.deepEqual(args.include.repuestos.where, { pendiente: false });
    return sampleOrders;
  };

  const response = await authenticatedFetch(`${base}/reportes/costos-categoria/excel?fechaInicio=2026-07-01&fechaFin=2026-07-31`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /spreadsheetml\.sheet/);
  assert.match(response.headers.get('content-disposition'), /costos-categoria-2026-07-01-2026-07-31\.xlsx/);

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(await response.arrayBuffer()));
  assert.deepEqual(workbook.worksheets.map(sheet => sheet.name), [
    'Resumen por categoría',
    'Detalle de órdenes',
  ]);

  const resumen = workbook.getWorksheet('Resumen por categoría');
  assert.deepEqual(resumen.getRow(1).values.slice(1), [
    'Categoría',
    'Cantidad de órdenes',
    'Costo repuestos',
    'Costo mano de obra',
    'Costo total',
  ]);
  assert.equal(resumen.getCell('A2').value, 'Camión liviano');
  assert.equal(resumen.getCell('A3').value, 'Camión pesado');
  assert.equal(resumen.getCell('D3').value, 10000.63);
  assert.equal(resumen.getCell('E3').value, 600000.63);
  assert.deepEqual(resumen.getCell('E4').value, { formula: 'SUM(E2:E3)', result: 600100.63 });
  assert.deepEqual(resumen.getCell('B4').value, { formula: 'SUM(B2:B3)', result: 2 });
  assert.deepEqual(resumen.getCell('C4').value, { formula: 'SUM(C2:C3)', result: 590100 });
  assert.deepEqual(resumen.getCell('D4').value, { formula: 'SUM(D2:D3)', result: 10000.63 });
  assert.equal(resumen.getCell('A4').value, 'Total general');
  assert.equal(resumen.conditionalFormattings[0].ref, 'E2:E3');
  assert.equal(resumen.conditionalFormattings[0].rules[0].formulae[0], '600000');

  const detalle = workbook.getWorksheet('Detalle de órdenes');
  assert.deepEqual(detalle.getRow(1).values.slice(1), [
    'Número de orden',
    'Activo',
    'Categoría',
    'Costo repuestos',
    'Costo mano de obra',
    'Total',
  ]);
  const detalleCostos = [2, 3].map(row => [
    detalle.getCell(`D${row}`).value,
    detalle.getCell(`E${row}`).value,
  ]).sort((a, b) => a[0] - b[0]);
  assert.deepEqual(detalleCostos, [[100, 0], [590000, 10000.63]]);
  assert.deepEqual(detalle.getCell('F2').value, { formula: 'SUM(D2:E2)', result: 600000.63 });
  assert.deepEqual(detalle.getCell('F3').value, { formula: 'SUM(D3:E3)', result: 100 });
});

test('rechaza fechas faltantes, inválidas, repetidas y rangos invertidos antes de consultar', async () => {
  prisma.ordenMantenimiento.findMany = async () => {
    assert.fail('No debe consultar si el rango es inválido');
  };
  const routes = [
    '/reportes/costos-categoria/excel',
    '/reportes/costos-categoria/excel?fechaInicio=2026-02-30&fechaFin=2026-03-01',
    '/reportes/costos-categoria/excel?fechaInicio=2026-03-02&fechaFin=2026-03-01',
    '/reportes/costos-categoria/excel?fechaInicio=2026-03-01&fechaInicio=2026-03-02&fechaFin=2026-03-03',
  ];

  for (const route of routes) {
    const response = await authenticatedFetch(base + route);
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.equal(body.success, false);
    assert.equal(body.message, 'Parámetros de fecha inválidos');
  }
});

test('un período sin órdenes genera ambas hojas y totales en cero sin regla condicional', async () => {
  prisma.ordenMantenimiento.findMany = async () => [];
  const response = await authenticatedFetch(`${base}/reportes/costos-categoria/excel?fechaInicio=2026-01-01&fechaFin=2026-01-31`);
  assert.equal(response.status, 200);

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(await response.arrayBuffer()));
  const resumen = workbook.getWorksheet('Resumen por categoría');
  assert.equal(resumen.getCell('A2').value, 'Total general');
  for (const column of ['B', 'C', 'D', 'E']) {
    assert.equal(resumen.getCell(`${column}2`).formula, 'SUM(0)');
    assert.equal(resumen.getCell(`${column}2`).result, 0);
  }
  assert.equal(resumen.conditionalFormattings.length, 0);
  assert.equal(workbook.getWorksheet('Detalle de órdenes').rowCount, 1);
});
