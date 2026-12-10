const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { authenticatedFetch } = require('./helpers/auth-test.cjs');
process.env.LOG_LEVEL = 'silent';
process.env.DATABASE_URL = 'mysql://test:test@127.0.0.1:3306/flota_test';
const { app } = require('../dist/server');
const { prisma } = require('../dist/config/prisma');

const originals = {
  userFindMany: prisma.usuario.findMany,
  userFindUnique: prisma.usuario.findUnique,
  userCreate: prisma.usuario.create,
  userUpdate: prisma.usuario.update,
  userCount: prisma.usuario.count,
  roleFindUnique: prisma.rol.findUnique,
  transaction: prisma.$transaction,
};
const admin = {
  id: 1,
  rolId: 1,
  nombreCompleto: 'Administradora Principal',
  correo: 'admin@flota.test',
  contrasenaHash: 'secret-hash',
  activo: true,
  rol: { nombre: 'Administrador' },
};
let server;
let base;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  prisma.usuario.findMany = originals.userFindMany;
  prisma.usuario.findUnique = originals.userFindUnique;
  prisma.usuario.create = originals.userCreate;
  prisma.usuario.update = originals.userUpdate;
  prisma.usuario.count = originals.userCount;
  prisma.rol.findUnique = originals.roleFindUnique;
  prisma.$transaction = originals.transaction;
  await new Promise(resolve => server.close(resolve));
  await prisma.$disconnect();
});

test('el listado acepta filtros y devuelve solo el perfil público', async () => {
  prisma.usuario.findMany = async ({ where }) => {
    assert.deepEqual(where, {
      rolId: 2,
      activo: false,
      OR: [
        { nombreCompleto: { contains: 'Ana' } },
        { correo: { contains: 'Ana' } },
      ],
    });
    return [{ id: 4, nombreCompleto: 'Ana', correo: 'ana@flota.test', activo: false, rol: { id: 2, nombre: 'Coordinador/Técnico' } }];
  };

  const response = await authenticatedFetch(`${base}/usuario?rolId=2&activo=false&busqueda=Ana`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.data[0].correo, 'ana@flota.test');
  assert.equal(JSON.stringify(body).includes('contrasenaHash'), false);
});

test('crear usuario normaliza el login y persiste un hash sin exponerlo', async () => {
  let created;
  prisma.rol.findUnique = async ({ where }) => ({ id: where.id });
  prisma.usuario.create = async ({ data }) => {
    created = data;
    return {
      id: 5,
      nombreCompleto: data.nombreCompleto,
      correo: data.correo,
      activo: true,
      rol: { id: data.rolId, nombre: 'Solicitante/Consulta' },
    };
  };

  const response = await authenticatedFetch(`${base}/usuario`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      nombreCompleto: 'Nueva Persona',
      correo: 'Nueva@Flota.Test',
      rolId: 3,
      contrasena: 'ClaveSegura123',
    }),
  });
  const body = await response.json();
  assert.equal(response.status, 201);
  assert.equal(created.correo, 'nueva@flota.test');
  assert.notEqual(created.contrasenaHash, 'ClaveSegura123');
  assert.equal(await bcrypt.compare('ClaveSegura123', created.contrasenaHash), true);
  assert.equal(JSON.stringify(body).includes('contrasenaHash'), false);
  assert.equal(JSON.stringify(body).includes(created.contrasenaHash), false);
});

test('edición rechaza cambios al correo y conserva la contraseña si se omite', async () => {
  const updates = [];
  const transaction = {
    usuario: {
      findUnique: async () => admin,
      update: async ({ data }) => {
        updates.push(data);
        return { id: admin.id, nombreCompleto: data.nombreCompleto, correo: admin.correo, rol: admin.rol };
      },
      count: async () => 1,
    },
    rol: { findUnique: async ({ where }) => ({ id: where.id }) },
  };
  prisma.$transaction = async (callback) => callback(transaction);

  const invalid = await authenticatedFetch(`${base}/usuario/1`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ correo: 'cambio@flota.test' }),
  });
  assert.equal(invalid.status, 400);

  const response = await authenticatedFetch(`${base}/usuario/1`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ nombreCompleto: 'Nombre actualizado' }),
  });
  assert.equal(response.status, 200);
  assert.deepEqual(updates, [{ nombreCompleto: 'Nombre actualizado' }]);
});

test('no permite desactivar ni degradar al último Administrador activo', async () => {
  const transaction = {
    usuario: {
      findUnique: async () => admin,
      count: async () => 1,
      update: async () => assert.fail('No debe actualizarse el último Administrador'),
    },
    rol: { findUnique: async ({ where }) => ({ id: where.id }) },
  };
  prisma.$transaction = async (callback) => callback(transaction);

  const deactivate = await authenticatedFetch(`${base}/usuario/1/estado`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ activo: false }),
  });
  assert.equal(deactivate.status, 409);

  const demote = await authenticatedFetch(`${base}/usuario/1`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ rolId: 2 }),
  });
  assert.equal(demote.status, 409);
});

test('permite desactivar un usuario cuando existe otro Administrador activo', async () => {
  let updated;
  const transaction = {
    usuario: {
      findUnique: async () => admin,
      count: async () => 2,
      update: async ({ data }) => {
        updated = data;
        return { id: admin.id, activo: data.activo, rol: admin.rol };
      },
    },
    rol: { findUnique: async ({ where }) => ({ id: where.id }) },
  };
  prisma.$transaction = async (callback, options) => {
    assert.equal(options.isolationLevel, 'Serializable');
    return callback(transaction);
  };

  const response = await authenticatedFetch(`${base}/usuario/1/estado`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ activo: false }),
  });
  assert.equal(response.status, 200);
  assert.deepEqual(updated, { activo: false });
});
