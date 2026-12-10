const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { authenticatedFetch, createTestToken } = require('./helpers/auth-test.cjs');
process.env.LOG_LEVEL = 'silent';
process.env.DATABASE_URL = 'mysql://test:test@127.0.0.1:3306/flota_test';
const { app } = require('../dist/server');
const { prisma } = require('../dist/config/prisma');
const { ordenService } = require('../dist/services/orden.service');

const originals = {
  userFindUnique: prisma.usuario.findUnique,
  userUpdateMany: prisma.usuario.updateMany,
  userFindMany: prisma.usuario.findMany,
  orderFindMany: prisma.ordenMantenimiento.findMany,
  orderCount: prisma.ordenMantenimiento.count,
  transaction: prisma.$transaction,
  orderFindFirst: prisma.ordenMantenimiento.findFirst,
  assetFindUnique: prisma.activo.findUnique,
  orderHistoryFindMany: prisma.historialEstadoOrden.findMany,
  assetHistoryFindMany: prisma.historialEstadoActivo.findMany,
  orderCreate: ordenService.crear,
};
let server;
let base;
let passwordHash;

const user = {
  id: 23,
  rolId: 3,
  nombreCompleto: 'Usuario de prueba',
  correo: 'usuario@flota.test',
  contrasenaHash: '',
  activo: true,
  rol: { id: 3, nombre: 'Solicitante/Consulta' },
};

before(async () => {
  passwordHash = await bcrypt.hash('Clave-segura-123', 4);
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  prisma.usuario.findUnique = originals.userFindUnique;
  prisma.usuario.updateMany = originals.userUpdateMany;
  prisma.usuario.findMany = originals.userFindMany;
  prisma.ordenMantenimiento.findMany = originals.orderFindMany;
  prisma.ordenMantenimiento.count = originals.orderCount;
  prisma.$transaction = originals.transaction;
  prisma.ordenMantenimiento.findFirst = originals.orderFindFirst;
  prisma.activo.findUnique = originals.assetFindUnique;
  prisma.historialEstadoOrden.findMany = originals.orderHistoryFindMany;
  prisma.historialEstadoActivo.findMany = originals.assetHistoryFindMany;
  prisma.ordenMantenimiento.findFirst = originals.orderFindFirst;
  ordenService.crear = originals.orderCreate;
  await new Promise(resolve => server.close(resolve));
  await prisma.$disconnect();
});

async function rawRequest(path, init) {
  const response = await fetch(base + path, init);
  return { status: response.status, body: await response.json() };
}

test('las rutas de negocio exigen un JWT y rechazan tokens expirados o manipulados', async () => {
  assert.equal((await rawRequest('/activo')).status, 401);
  assert.equal((await rawRequest('/activo', {
    headers: { Authorization: `Bearer ${createTestToken({ id: 23, roleId: 3, role: 'Solicitante/Consulta' }, 1)}` },
  })).status, 401);
  const token = createTestToken();
  const [header, payload] = token.split('.');
  assert.equal((await rawRequest('/activo', {
    headers: { Authorization: `Bearer ${header}.${payload}.invalid` },
  })).status, 401);
});

test('login actualiza el último acceso, devuelve un JWT y nunca expone el hash', async () => {
  prisma.usuario.findUnique = async ({ where }) => {
    assert.deepEqual(where, { correo: 'usuario@flota.test' });
    return { ...user, contrasenaHash: passwordHash };
  };
  prisma.usuario.updateMany = async ({ where, data }) => {
    assert.deepEqual(where, { id: 23, activo: true });
    assert.ok(data.ultimoAcceso instanceof Date);
    return { count: 1 };
  };
  const result = await rawRequest('/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ correo: 'Usuario@Flota.Test', contrasena: 'Clave-segura-123' }),
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.data.usuario.id, 23);
  assert.equal(result.body.data.usuario.rol.nombre, 'Solicitante/Consulta');
  assert.equal(result.body.data.tokenType, 'Bearer');
  assert.equal(typeof result.body.data.token, 'string');
  assert.equal(result.body.data.expiresIn, 3600);
  assert.equal(JSON.stringify(result.body).includes('contrasenaHash'), false);
  assert.equal(JSON.stringify(result.body).includes(passwordHash), false);
});

test('login rechaza contraseñas incorrectas y cuentas inactivas', async () => {
  prisma.usuario.findUnique = async () => ({ ...user, contrasenaHash: passwordHash, activo: true });
  assert.equal((await rawRequest('/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ correo: user.correo, contrasena: 'incorrecta' }),
  })).status, 401);

  prisma.usuario.findUnique = async () => ({ ...user, contrasenaHash: passwordHash, activo: false });
  assert.equal((await rawRequest('/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ correo: user.correo, contrasena: 'Clave-segura-123' }),
  })).status, 401);
});

test('la autorización por rol deniega el listado de usuarios al solicitante', async () => {
  const response = await authenticatedFetch(`${base}/usuario`, {}, {
    id: 23,
    roleId: 3,
    role: 'Solicitante/Consulta',
  });
  assert.equal(response.status, 403);
});

test('el rol solicitante puede crear órdenes propias pero no modificar otros recursos', async () => {
  const requester = { id: 23, roleId: 3, role: 'Solicitante/Consulta' };
  const originalCreate = ordenService.crear;
  ordenService.crear = async data => {
    assert.equal(data.usuarioSolicitanteId, 23);
    return { id: 91, usuarioSolicitanteId: data.usuarioSolicitanteId };
  };
  const created = await authenticatedFetch(`${base}/orden`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      codigo: 'OM-2026-0091',
      activoId: 1,
      tipoMantenimientoId: 1,
      motivo: 'Revisión preventiva del vehículo',
      kilometrajeAlSolicitar: 1000,
    }),
  }, requester);
  assert.equal(created.status, 201);

  const denied = await authenticatedFetch(`${base}/categoriaActivo`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ nombre: 'No permitido' }),
  }, requester);
  assert.equal(denied.status, 403);
  ordenService.crear = originalCreate;
});

test('el usuario solicitante solo consulta sus órdenes y sus historiales', async () => {
  const requester = { id: 23, roleId: 3, role: 'Solicitante/Consulta' };
  prisma.$transaction = async queries => Promise.all(queries);
  prisma.ordenMantenimiento.count = async ({ where }) => {
    assert.deepEqual(where, { usuarioSolicitanteId: 23 });
    return 0;
  };
  prisma.ordenMantenimiento.findMany = async ({ where }) => {
    assert.deepEqual(where, { usuarioSolicitanteId: 23 });
    return [];
  };
  prisma.ordenMantenimiento.findFirst = async ({ where }) => {
    assert.deepEqual(where, { id: 404, usuarioSolicitanteId: 23 });
    return null;
  };
  prisma.historialEstadoOrden.findMany = async ({ where }) => {
    assert.deepEqual(where, { orden: { usuarioSolicitanteId: 23 } });
    return [];
  };
  prisma.historialEstadoActivo.findMany = async ({ where }) => {
    assert.deepEqual(where, { orden: { usuarioSolicitanteId: 23 } });
    return [];
  };
  assert.equal((await authenticatedFetch(`${base}/orden`, {}, requester)).status, 200);
  assert.equal((await authenticatedFetch(`${base}/orden/404`, {}, requester)).status, 404);
  assert.equal((await authenticatedFetch(`${base}/orden/usuario?usuarioId=99`, {}, requester)).status, 200);
  assert.equal((await authenticatedFetch(`${base}/historialEstadoOrden`, {}, requester)).status, 200);
  assert.equal((await authenticatedFetch(`${base}/historialEstadoActivo`, {}, requester)).status, 200);
});

test('el detalle del vehículo limita las órdenes y el historial a las órdenes del solicitante', async () => {
  const requester = { id: 23, roleId: 3, role: 'Solicitante/Consulta' };
  const order = { id: 31, codigo: 'OM-2026-0031' };
  prisma.activo.findUnique = async ({ where, include }) => {
    assert.deepEqual(where, { id: 1 });
    assert.deepEqual(include.ordenes.where, { usuarioSolicitanteId: 23 });
    assert.deepEqual(include.historial.where, { orden: { usuarioSolicitanteId: 23 } });
    assert.deepEqual(include.historial.include.orden, { select: { id: true, codigo: true } });
    return { id: 1, ordenes: [order], historial: [{ id: 7, orden: { ...order, motivo: 'Dato ajeno a la ficha' } }] };
  };
  const response = await authenticatedFetch(`${base}/activo/1?usuarioSolicitanteId=1`, {}, requester);
  assert.equal(response.status, 200);
  const { data } = await response.json();
  assert.deepEqual(data.ordenes, [order]);
  assert.deepEqual(data.historial, [{ id: 7, orden: order }]);
});
