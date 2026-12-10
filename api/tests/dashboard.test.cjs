const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { authenticatedFetch } = require('./helpers/auth-test.cjs');
process.env.LOG_LEVEL = 'silent';
process.env.DATABASE_URL = 'mysql://test:test@127.0.0.1:3306/flota_test';
const { app } = require('../dist/server');
const { prisma } = require('../dist/config/prisma');
const { preventivoService } = require('../dist/services/preventivo.service');

const originalEstadoFindMany = prisma.estadoOrden.findMany;
const originalOrdenGroupBy = prisma.ordenMantenimiento.groupBy;
const originalRepuestoFindMany = prisma.repuesto.findMany;
const originalUltimaEvaluacion = preventivoService.obtenerUltimaEvaluacion;
let server;
let base;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  prisma.estadoOrden.findMany = originalEstadoFindMany;
  prisma.ordenMantenimiento.groupBy = originalOrdenGroupBy;
  prisma.repuesto.findMany = originalRepuestoFindMany;
  preventivoService.obtenerUltimaEvaluacion = originalUltimaEvaluacion;
  await new Promise(resolve => server.close(resolve));
  await prisma.$disconnect();
});

test('dashboard agrega estados con ceros, alertas preventivas top 10 y stock con proveedor recomendado', async () => {
  prisma.estadoOrden.findMany = async args => {
    assert.deepEqual(args.orderBy, { id: 'asc' });
    return [
      { id: 1, nombre: 'Solicitada' },
      { id: 2, nombre: 'Diagnosticada' },
      { id: 7, nombre: 'Completada' },
    ];
  };
  prisma.ordenMantenimiento.groupBy = async args => {
    assert.deepEqual(args, {
      by: ['estadoOrdenId'],
      _count: { _all: true },
      _sum: { costoTotal: true },
    });
    return [
      { estadoOrdenId: 1, _count: { _all: 3 }, _sum: { costoTotal: 0 } },
      { estadoOrdenId: 7, _count: { _all: 2 }, _sum: { costoTotal: 4520.75 } },
    ];
  };
  prisma.repuesto.findMany = async args => {
    assert.deepEqual(args.where, { activo: true });
    return [{
      id: 4,
      codigo: 'REP-004',
      nombre: 'Filtro de aceite',
      stockActual: 1,
      stockMinimo: 5,
      unidadMedida: { id: 1, nombre: 'Unidad', abreviatura: 'un' },
      proveedores: [
        { precio: '100.00', tiempoEntregaDias: 30, proveedor: { id: 1, nombre: 'Precio bajo', activo: true } },
        { precio: '1000.00', tiempoEntregaDias: 1, proveedor: { id: 2, nombre: 'Entrega rápida', activo: true } },
        { precio: '1.00', tiempoEntregaDias: 1, proveedor: { id: 3, nombre: 'Inactivo', activo: false } },
      ],
    }];
  };
  preventivoService.obtenerUltimaEvaluacion = async () => ({
    ejecutadaEn: new Date('2026-12-01T10:00:00.000Z'),
    resultados: Array.from({ length: 12 }, (_, index) => ({
      activo: { id: index + 1, codigo: `VH-${index + 1}`, nombre: `Vehículo ${index + 1}` },
      estado: index % 2 === 0 ? 'PROXIMO' : 'VENCIDO',
      kilometrajeActual: 10000 + index,
      kilometrajeBase: 9000,
      umbralKm: 1200,
      usoAcumuladoKm: 1000 + index,
      porcentajeUso: (index + 1) * 10,
      porcentajeAviso: 80,
      necesitaEvaluacion: false,
      ordenPreventivaAbierta: null,
    })),
  });

  const response = await authenticatedFetch(`${base}/reportes/dashboard`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.data.ordenesPorEstado, [
    { id: 1, nombre: 'Solicitada', cantidad: 3, costoTotal: '0.00' },
    { id: 2, nombre: 'Diagnosticada', cantidad: 0, costoTotal: '0.00' },
    { id: 7, nombre: 'Completada', cantidad: 2, costoTotal: '4520.75' },
  ]);
  assert.equal(body.data.evaluacionPreventiva.alertas.length, 10);
  assert.equal(body.data.evaluacionPreventiva.alertas[0].porcentajeUso, 120);
  assert.equal(body.data.evaluacionPreventiva.alertas.at(-1).porcentajeUso, 30);
  assert.equal(body.data.alertasStock[0].faltanteStock, 4);
  assert.equal(body.data.alertasStock[0].proveedorRecomendado.nombre, 'Precio bajo');
});

test('dashboard está reservado para Administración', async () => {
  const response = await authenticatedFetch(
    `${base}/reportes/dashboard`,
    {},
    { id: 2, roleId: 2, role: 'Coordinador/Técnico' },
  );
  assert.equal(response.status, 403);
});

test('dashboard filtra por día de solicitud completo y conserva los estados con cero órdenes', async () => {
  prisma.estadoOrden.findMany = async () => [{ id: 7, nombre: 'Completada' }];
  prisma.repuesto.findMany = async () => [];
  preventivoService.obtenerUltimaEvaluacion = async () => null;
  prisma.ordenMantenimiento.groupBy = async args => {
    assert.deepEqual(args.where, { fechaSolicitud: {
      gte: new Date('2026-07-01T00:00:00.000Z'),
      lte: new Date('2026-07-01T23:59:59.999Z'),
    } });
    return [];
  };
  const response = await authenticatedFetch(`${base}/reportes/dashboard?fechaInicio=2026-07-01&fechaFin=2026-07-01`);
  assert.equal(response.status, 200);
  const { data } = await response.json();
  assert.deepEqual(data.ordenesPorEstado, [{ id: 7, nombre: 'Completada', cantidad: 0, costoTotal: '0.00' }]);
  assert.deepEqual(data.alertasStock, []);
});

test('dashboard rechaza fechas incompletas, inválidas, repetidas e invertidas', async () => {
  prisma.ordenMantenimiento.groupBy = async () => assert.fail('El rango inválido no debe consultar órdenes');
  for (const query of [
    'fechaInicio=2026-07-01',
    'fechaInicio=2026-02-30&fechaFin=2026-03-01',
    'fechaInicio=2026-07-02&fechaFin=2026-07-01',
    'fechaInicio=2026-07-01&fechaInicio=2026-07-02&fechaFin=2026-07-03',
  ]) {
    const response = await authenticatedFetch(`${base}/reportes/dashboard?${query}`);
    assert.equal(response.status, 400);
  }
});
