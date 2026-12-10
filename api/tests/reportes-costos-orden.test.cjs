const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { authenticatedFetch } = require('./helpers/auth-test.cjs');
process.env.LOG_LEVEL = 'silent';
process.env.DATABASE_URL = 'mysql://test:test@127.0.0.1:3306/flota_test';
const { app } = require('../dist/server');
const { prisma } = require('../dist/config/prisma');

const originalFindUnique = prisma.ordenMantenimiento.findUnique;
const originalGroupBy = prisma.ordenMantenimiento.groupBy;
let server;
let base;

const sampleOrder = {
  id: 12,
  codigo: 'OM-2026-0012',
  tipoMantenimientoId: 3,
  prioridadId: 2,
  estadoOrden: { id: 5, nombre: 'En Ejecución' },
  tipoMantenimiento: { id: 3, nombre: 'Mantenimiento general' },
  prioridad: { id: 2, nombre: 'Media' },
  activo: { id: 7, codigo: 'VH-007', nombre: 'Camión de reparto' },
  fechaSolicitud: new Date('2026-11-15T12:00:00.000Z'),
  fechaCierre: null,
  repuestos: [
    {
      id: 1,
      pendiente: false,
      cantidad: 2,
      costoUnitario: '15.00',
      fechaRegistro: new Date('2026-11-16T12:00:00.000Z'),
      repuesto: { id: 9, codigo: 'REP-009', nombre: 'Filtro', unidadMedida: { id: 1, nombre: 'Unidad', abreviatura: 'un' } },
      proveedor: { id: 1, nombre: 'Proveedor A' },
    },
    {
      id: 2,
      pendiente: true,
      cantidad: 1,
      costoUnitario: '25.00',
      fechaRegistro: new Date('2026-11-17T12:00:00.000Z'),
      repuesto: { id: 10, codigo: 'REP-010', nombre: 'Banda', unidadMedida: { id: 1, nombre: 'Unidad', abreviatura: 'un' } },
      proveedor: { id: 2, nombre: 'Proveedor B' },
    },
  ],
  tecnicos: [{
    tecnico: { id: 5, nombreCompleto: 'Técnico de prueba' },
    horasTrabajadas: '1.50',
    tarifaHoraAplicada: '20.00',
    fechaAsignacion: new Date('2026-11-15T12:00:00.000Z'),
  }],
};

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  prisma.ordenMantenimiento.findUnique = originalFindUnique;
  prisma.ordenMantenimiento.groupBy = originalGroupBy;
  await new Promise(resolve => server.close(resolve));
  await prisma.$disconnect();
});

test('costos por orden separa pendientes, agrega mano de obra y compara misma prioridad/tipo', async () => {
  prisma.ordenMantenimiento.findUnique = async args => {
    assert.equal(args.where.id, 12);
    assert.equal(args.include.repuestos.orderBy[0].fechaRegistro, 'asc');
    return sampleOrder;
  };
  prisma.ordenMantenimiento.groupBy = async args => {
    assert.deepEqual(args.by, ['tipoMantenimientoId', 'prioridadId']);
    assert.deepEqual(args._avg, { costoTotal: true });
    assert.deepEqual(args._count, { _all: true });
    assert.deepEqual(args.where, {
      id: { not: 12 },
      estadoOrdenId: 7,
      tipoMantenimientoId: 3,
      prioridadId: 2,
    });
    return [{ _avg: { costoTotal: '75.00' }, _count: { _all: 4 } }];
  };

  const response = await authenticatedFetch(`${base}/reportes/ordenes/12/costos`);
  assert.equal(response.status, 200);
  const { data } = await response.json();
  assert.equal(data.orden.codigo, 'OM-2026-0012');
  assert.equal(data.repuestosUtilizados.length, 1);
  assert.equal(data.repuestosUtilizados[0].subtotal, '30.00');
  assert.equal(data.repuestosPendientes.length, 1);
  assert.equal(data.repuestosPendientes[0].subtotal, '25.00');
  assert.equal(data.manoObra[0].costo, '30.00');
  assert.equal(data.resumen.costoActual, '60.00');
  assert.equal(data.resumen.costoProyectado, '85.00');
  assert.deepEqual(data.resumen.proporciones, { repuestos: 50, manoObra: 50 });
  assert.equal(data.comparacion.cantidadOrdenes, 4);
  assert.equal(data.comparacion.diferenciaPorcentual, -20);
  assert.equal(data.comparacion.dentroTolerancia, false);
  assert.equal(data.comparacion.toleranciaPorcentaje, 15);
});

test('costos por orden acepta Coordinación/Técnica y devuelve 404 para orden inexistente', async () => {
  prisma.ordenMantenimiento.findUnique = async () => sampleOrder;
  prisma.ordenMantenimiento.groupBy = async () => [];
  const coordinator = await authenticatedFetch(
    `${base}/reportes/ordenes/12/costos`,
    {},
    { id: 2, roleId: 2, role: 'Coordinador/Técnico' },
  );
  assert.equal(coordinator.status, 200);
  const { data } = await coordinator.json();
  assert.equal(data.comparacion.cantidadOrdenes, 0);
  assert.equal(data.comparacion.costoPromedio, null);

  prisma.ordenMantenimiento.findUnique = async () => null;
  const missing = await authenticatedFetch(`${base}/reportes/ordenes/99/costos`);
  assert.equal(missing.status, 404);
});

test('costos por orden rechaza al rol de consulta y no consulta órdenes', async () => {
  prisma.ordenMantenimiento.findUnique = async () => {
    assert.fail('La autorización debe ocurrir antes de consultar la orden');
  };
  const response = await authenticatedFetch(
    `${base}/reportes/ordenes/12/costos`,
    {},
    { id: 3, roleId: 3, role: 'Solicitante/Consulta' },
  );
  assert.equal(response.status, 403);
});
