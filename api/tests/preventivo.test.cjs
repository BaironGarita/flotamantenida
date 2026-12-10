const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { authenticatedFetch } = require('./helpers/auth-test.cjs');
process.env.LOG_LEVEL = 'silent';
process.env.DATABASE_URL = 'mysql://test:test@127.0.0.1:3306/flota_test';
const { app } = require('../dist/server');
const { prisma } = require('../dist/config/prisma');
const { calcularEstadoPreventivo } = require('../dist/utils/preventive-calculation');

let server, base;
const originals = [];
function stub(model, method, fn) {
  originals.push([prisma[model], method, prisma[model][method]]);
  prisma[model][method] = fn;
}
function stubRoot(method, fn) {
  originals.push([prisma, method, prisma[method]]);
  prisma[method] = fn;
}
before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
beforeEach(() => {
  for (const [object, key, fn] of originals.reverse()) object[key] = fn;
  originals.length = 0;
});
after(async () => {
  for (const [object, key, fn] of originals.reverse()) object[key] = fn;
  await new Promise(resolve => server.close(resolve));
  await prisma.$disconnect();
});
async function request(route, method = 'GET', body, user) {
  const response = await authenticatedFetch(base + route, {
    method,
    ...(body === undefined
      ? {}
      : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  }, user);
  return { status: response.status, body: await response.json() };
}
const admin = { id: 1, roleId: 1, role: 'Administrador' };

test('la evaluación distingue Sin lecturas, Al día, Próximo y Vencido', () => {
  assert.equal(calcularEstadoPreventivo(null, 100, 1000, 80).estado, 'SIN_LECTURAS');
  assert.equal(calcularEstadoPreventivo(899, 100, 1000, 80).estado, 'AL_DIA');
  assert.equal(calcularEstadoPreventivo(900, 100, 1000, 80).estado, 'PROXIMO');
  assert.equal(calcularEstadoPreventivo(1100, 100, 1000, 80).estado, 'VENCIDO');
});

test('registrar lectura rechaza kilometraje menor al actual y persiste lecturas válidas', async () => {
  stubRoot('$transaction', async callback => callback(prisma));
  stub('activo', 'findUnique', async () => ({
    id: 9, estadoActivoId: 1, kilometrajeActual: 1200,
    lecturasPreventivas: [{ kilometraje: 1180 }],
  }));
  stub('lecturaPreventiva', 'create', async ({ data }) => ({ id: 11, ...data }));
  stub('activo', 'update', async ({ data }) => assert.equal(data.kilometrajeActual, 1250));

  const menor = await request('/preventivo/activos/9/lecturas', 'POST', { kilometraje: 1199 }, admin);
  assert.equal(menor.status, 400);
  assert.equal(menor.body.validationErrors[0].field, 'kilometraje');

  const futura = await request('/preventivo/activos/9/lecturas', 'POST', { kilometraje: 1250, fechaLectura: '2099-01-01' }, admin);
  assert.equal(futura.status, 400);
  assert.equal(futura.body.validationErrors[0].field, 'fechaLectura');

  const valida = await request('/preventivo/activos/9/lecturas', 'POST', { kilometraje: 1250 }, admin);
  assert.equal(valida.status, 201);
  assert.equal(valida.body.data.kilometraje, 1250);
});

test('la evaluación es explícita, persiste resultados y excluye estados administrativos', async () => {
  const activos = [
    { id: 1, codigo: 'A-1', nombre: 'Al día', estadoActivoId: 1, kilometrajeBasePreventivo: 100, categoria: { intervaloKm: 1000, porcentajeAviso: 80 }, lecturasPreventivas: [{ id: 10, kilometraje: 100 }] },
    { id: 2, codigo: 'A-2', nombre: 'Próximo', estadoActivoId: 1, kilometrajeBasePreventivo: 100, categoria: { intervaloKm: 1000, porcentajeAviso: 80 }, lecturasPreventivas: [{ id: 20, kilometraje: 900 }] },
    { id: 3, codigo: 'A-3', nombre: 'Vencido', estadoActivoId: 1, kilometrajeBasePreventivo: 100, categoria: { intervaloKm: 1000, porcentajeAviso: 80 }, lecturasPreventivas: [{ id: 30, kilometraje: 1100 }] },
    { id: 4, codigo: 'A-4', nombre: 'Sin lecturas', estadoActivoId: 1, kilometrajeBasePreventivo: 100, categoria: { intervaloKm: 1000, porcentajeAviso: 80 }, lecturasPreventivas: [] },
    { id: 5, codigo: 'A-5', nombre: 'Fuera de servicio', estadoActivoId: 3, kilometrajeBasePreventivo: 0, categoria: { intervaloKm: 1000, porcentajeAviso: 80 }, lecturasPreventivas: [] },
    { id: 6, codigo: 'A-6', nombre: 'Dado de baja', estadoActivoId: 4, kilometrajeBasePreventivo: 0, categoria: { intervaloKm: 1000, porcentajeAviso: 80 }, lecturasPreventivas: [] },
  ];
  let savedResults = [];
  stubRoot('$transaction', async callback => callback(prisma));
  stub('activo', 'findMany', async ({ where }) => {
    assert.deepEqual(where.estadoActivoId.notIn, [3, 4]);
    return activos.filter(asset => !where.estadoActivoId.notIn.includes(asset.estadoActivoId));
  });
  stub('ejecucionEvaluacionPreventiva', 'create', async ({ data }) => ({
    id: 41, ...data, ejecutadaEn: new Date('2026-12-02T18:00:00Z'),
  }));
  stub('resultadoEvaluacionPreventiva', 'createMany', async ({ data }) => {
    savedResults = data;
    return { count: data.length };
  });
  stub('ejecucionEvaluacionPreventiva', 'findUnique', async () => ({
    id: 41,
    ejecutadaEn: new Date('2026-12-02T18:00:00Z'),
    usuario: { id: 1, nombreCompleto: 'Administradora' },
    resultados: savedResults.map(result => ({
      ...result,
      activo: {
        ...activos.find(asset => asset.id === result.activoId),
        estadoActivo: { id: 1, nombre: 'Operativo' },
      },
      lectura: activos.find(asset => asset.id === result.activoId).lecturasPreventivas[0] ?? null,
    })),
  }));

  const response = await request('/preventivo/evaluar', 'POST', {}, admin);
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.data.resumen, {
    SIN_LECTURAS: 1,
    AL_DIA: 1,
    PROXIMO: 1,
    VENCIDO: 1,
  });
  assert.equal(savedResults.length, 4);
  assert.deepEqual(response.body.data.resultados.map(result => result.estado), ['VENCIDO', 'PROXIMO']);
});

test('solo el Administrador puede evaluar, registrar lecturas y generar órdenes preventivas', async () => {
  const users = [
    { id: 3, roleId: 2, role: 'Coordinador/Técnico' },
    { id: 8, roleId: 3, role: 'Solicitante/Consulta' },
  ];
  const actions = [
    ['/preventivo/evaluar', {}],
    ['/preventivo/activos/9/lecturas', { kilometraje: 1250 }],
    ['/preventivo/activos/9/ordenes', { tipoMantenimientoId: 1 }],
  ];
  for (const user of users) {
    for (const [route, body] of actions) {
      assert.equal((await request(route, 'POST', body, user)).status, 403);
    }
  }
});

test('generar orden preventiva exige una evaluación vigente y crea un único enlace al activo', async () => {
  stubRoot('$transaction', async callback => callback(prisma));
  stub('activo', 'findUnique', async () => ({
    id: 3, estadoActivoId: 1, kilometrajeActual: 1100,
  }));
  stub('tipoMantenimiento', 'findUnique', async () => ({
    id: 1, activo: true, clase: { nombre: 'Preventivo' },
  }));
  stub('ordenPreventivaAbierta', 'findUnique', async () => null);
  stub('ordenMantenimiento', 'findFirst', async ({ where }) =>
    where.codigo ? null : null);
  stub('resultadoEvaluacionPreventiva', 'findFirst', async () => ({
    id: 30, activoId: 3, lecturaId: 30, estado: 'VENCIDO',
    usoAcumuladoKm: 1100, umbralKm: 1000,
  }));
  stub('lecturaPreventiva', 'findFirst', async () => ({
    id: 30, activoId: 3, kilometraje: 1100,
  }));
  stub('ordenMantenimiento', 'create', async ({ data }) => {
    assert.match(data.codigo, /^OM-\d{4}-\d{4}$/);
    assert.equal(data.estadoOrdenId, 1);
    assert.equal(data.prioridadId, 3);
    return { id: 71, ...data };
  });
  stub('ordenPreventivaAbierta', 'create', async ({ data }) => {
    assert.deepEqual(data, { activoId: 3, ordenId: 71 });
    return data;
  });
  stub('historialEstadoOrden', 'create', async ({ data }) => {
    assert.equal(data.estadoNuevoId, 1);
    return { id: 1, ...data };
  });
  stub('ordenMantenimiento', 'findUnique', async () => ({
    id: 71, codigo: 'OM-2026-0013', estadoOrdenId: 1,
  }));

  const response = await request('/preventivo/activos/3/ordenes', 'POST', {
    tipoMantenimientoId: 1,
  }, admin);
  assert.equal(response.status, 201);
});
