const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { authenticatedFetch } = require('./helpers/auth-test.cjs');
process.env.LOG_LEVEL = 'silent';

// Aislar Prisma por completo: cualquier consulta no simulada falla sin abrir conexiones.
let methods = {};
const prisma = new Proxy({}, { get(_target, model) {
  return new Proxy({}, { get(_target, method) {
    return (...args) => {
      const fn = methods[`${model}.${method}`];
      if (!fn) throw new Error(`Consulta no simulada: ${model}.${method}`);
      return fn(...args);
    };
  } });
} });
const originalLoad = Module._load;
const config = path.resolve(__dirname, '../dist/config/prisma.js');
Module._load = function(request, parent, isMain) {
  if (Module._resolveFilename(request, parent, isMain) === config) return { prisma };
  return originalLoad.apply(this, arguments);
};
const { app } = require('../dist/server');
const { elapsedYears } = require('../dist/utils/elapsed-years');
const schemas = require('../dist/dtos/catalog-crud.dto');
let server, base;
before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = 'http://127.0.0.1:' + server.address().port;
});
beforeEach(() => { methods = {}; });
after(async () => {
  await new Promise(resolve => server.close(resolve));
  Module._load = originalLoad;
});
async function request(route, method = 'GET', body) {
  const response = await authenticatedFetch(base + route, { method, ...(body === undefined ? {} : {
    headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  }) });
  return { status: response.status, body: await response.json() };
}
function category(count) {
  methods['categoriaActivo.findUnique'] = async () => ({ id: 1, activo: true, _count: { activos: count } });
  methods['categoriaActivo.update'] = async ({ data }) => ({ id: 1, ...data, _count: { activos: count } });
}
function vehicle() {
  methods['activo.findUnique'] = async () => ({ id: 1, estadoActivoId: 1, kilometrajeActual: 1000, kilometrajeRegistro: 500 });
  methods['estadoActivo.findUnique'] = async () => ({ id: 4 });
  methods['activo.update'] = async ({ data }) => ({ id: 1, ...data });
}
function technician() {
  return { id: 1, especialidades: [{ especialidadId: 1, fechaCertificacion: new Date('2020-01-01'),
    especialidad: { id: 1, nombre: 'Mecánica' }, nivelCertificacion: { id: 1, nombre: 'Básico' },
  }] };
}
test('categorías: DELETE bloquea activos asociados', async () => {
  category(2);
  assert.equal((await request('/categoriaActivo/1', 'DELETE')).status, 409);
});
test('validaciones HTTP responden en español y conservan los mensajes personalizados', async () => {
  for (const [route, method, payload, field, expected] of [
    ['/especialidad', 'POST', { nombre: 'Mecánica' }, 'descripcion', /texto/],
    ['/tecnico/1', 'PUT', { correo: 'correo-sin-formato' }, 'correo', /correo/],
    ['/repuesto/1', 'PUT', { stockActual: 1.5 }, 'stockActual', /entero/],
    ['/tecnico/1', 'PUT', { tarifaHora: 0 }, 'tarifaHora', /Debe ser mayor que cero/],
  ]) {
    const result = await request(route, method, payload);
    assert.equal(result.status, 400);
    const error = result.body.validationErrors.find(error => error.field === field);
    assert.ok(error, field);
    assert.match(error.message, expected);
    assert.doesNotMatch(error.message, /Invalid input|expected|Too small|Invalid email/);
  }
});
test('categorías: DELETE elimina el registro y las consultas posteriores ya no lo encuentran', async () => {
  let row = { id: 1, nombre: 'Categoría temporal', activo: true, _count: { activos: 0 } };
  methods['categoriaActivo.findUnique'] = async () => row;
  methods['categoriaActivo.findMany'] = async () => row ? [row] : [];
  methods['categoriaActivo.delete'] = async ({ where }) => {
    assert.equal(where.id, 1);
    const deleted = row;
    row = null;
    return deleted;
  };
  methods['categoriaActivo.update'] = async () => assert.fail('DELETE no debe desactivar la categoría');
  const deleted = await request('/categoriaActivo/1', 'DELETE');
  assert.equal(deleted.status, 200);
  assert.equal(deleted.body.message, 'Categoría eliminada correctamente');
  assert.equal(deleted.body.data.id, 1);
  assert.equal(deleted.body.data.cantidadActivos, 0);
  assert.equal((await request('/categoriaActivo/1')).status, 404);
  assert.deepEqual((await request('/categoriaActivo')).body.data, []);
});
test('categorías: DELETE inexistente devuelve 404 sin intentar borrar', async () => {
  methods['categoriaActivo.findUnique'] = async () => null;
  methods['categoriaActivo.delete'] = async () => assert.fail('No existe la categoría');
  assert.equal((await request('/categoriaActivo/1', 'DELETE')).status, 404);
});
test('categorías: DELETE rechaza IDs inválidos antes de consultar Prisma', async () => {
  for (const id of ['abc', '0', '-1', '1.5', '2147483648', '1abc']) {
    assert.equal((await request('/categoriaActivo/' + id, 'DELETE')).status, 400);
  }
});
test('categorías: asociación concurrente conserva el bloqueo 409 de la clave foránea', async () => {
  category(0);
  const { Prisma } = require('../dist/generated/prisma/client');
  methods['categoriaActivo.delete'] = async () => {
    throw new Prisma.PrismaClientKnownRequestError('detalle interno', { code: 'P2003', clientVersion: '7' });
  };
  const result = await request('/categoriaActivo/1', 'DELETE');
  assert.equal(result.status, 409);
  assert.match(result.body.message, /información asociada/);
  assert.ok(!JSON.stringify(result.body).includes('detalle interno'));
});
test('categorías: eliminación concurrente se traduce a 404', async () => {
  category(0);
  const { Prisma } = require('../dist/generated/prisma/client');
  methods['categoriaActivo.delete'] = async () => {
    throw new Prisma.PrismaClientKnownRequestError('detalle interno', { code: 'P2025', clientVersion: '7' });
  };
  assert.equal((await request('/categoriaActivo/1', 'DELETE')).status, 404);
});
test('categorías: PUT no permite saltarse la protección con activo=false', async () => {
  category(2);
  assert.equal((await request('/categoriaActivo/1', 'PUT', { activo: false })).status, 409);
});
test('categorías: PUT permite desactivar sin activos asociados', async () => {
  category(0);
  const result = await request('/categoriaActivo/1', 'PUT', { activo: false });
  assert.equal(result.status, 200);
  assert.equal(result.body.data.activo, false);
});
test('categorías: editar el nombre conserva los activos y devuelve su cantidad', async () => {
  category(2);
  const result = await request('/categoriaActivo/1', 'PUT', { nombre: 'Carga pesada' });
  assert.equal(result.status, 200);
  assert.equal(result.body.data.cantidadActivos, 2);
});
test('categorías: actualización inexistente devuelve 404', async () => {
  methods['categoriaActivo.findUnique'] = async () => null;
  assert.equal((await request('/categoriaActivo/99', 'PUT', { activo: false })).status, 404);
});
test('técnicos: listado incluye cantidad y antigüedad sin perder las relaciones', async () => {
  methods['tecnico.findMany'] = async () => [technician()];
  const result = await request('/tecnico');
  assert.equal(result.status, 200);
  const data = result.body.data[0];
  assert.equal(data.cantidadEspecialidades, 1);
  assert.ok(Number.isInteger(data.especialidades[0].antiguedadAnios));
  assert.equal(data.especialidades[0].especialidad.nombre, 'Mecánica');
});
test('técnicos: detalle incluye antigüedad y certificación', async () => {
  methods['tecnico.findUnique'] = async () => technician();
  const result = await request('/tecnico/1');
  assert.equal(result.status, 200);
  assert.equal(result.body.data.cantidadEspecialidades, 1);
  assert.ok(Number.isInteger(result.body.data.especialidades[0].antiguedadAnios));
  assert.equal(result.body.data.especialidades[0].nivelCertificacion.nombre, 'Básico');
});
test('especialidades: detalle incluye cantidad de técnicos y antigüedad de certificación', async () => {
  methods['especialidad.findUnique'] = async () => ({
    id: 1,
    nombre: 'Mecánica',
    tecnicos: [{
      tecnicoId: 7,
      especialidadId: 1,
      fechaCertificacion: new Date('2020-01-01'),
      tecnico: { id: 7, nombreCompleto: 'Técnico de prueba', disponible: true },
      nivelCertificacion: { id: 1, nombre: 'Básico' },
    }],
    _count: { tecnicos: 1 },
  });
  const result = await request('/especialidad/1');
  assert.equal(result.status, 200);
  assert.equal(result.body.data.cantidadTecnicos, 1);
  assert.ok(Number.isInteger(result.body.data.tecnicos[0].antiguedadAnios));
  assert.equal(result.body.data.tecnicos[0].tecnico.disponible, true);
});
test('antigüedad: cuenta años completos antes y después del aniversario', () => {
  assert.equal(elapsedYears(new Date('2020-06-15'), new Date('2026-06-14')), 5);
  assert.equal(elapsedYears(new Date('2020-06-15'), new Date('2026-06-15')), 6);
  assert.equal(elapsedYears(new Date('2027-01-01'), new Date('2026-01-01')), 0);
});
test('antigüedad: certificación del 29 de febrero completa el año en marzo', () => {
  assert.equal(elapsedYears(new Date('2024-02-29'), new Date('2025-02-28')), 0);
  assert.equal(elapsedYears(new Date('2024-02-29'), new Date('2025-03-01')), 1);
});
test('baja lógica: rechaza órdenes asociadas aunque estén cerradas', async () => {
  vehicle();
  methods['ordenMantenimiento.count'] = async ({ where }) => {
    assert.deepEqual(where, { activoId: 1 });
    return 1;
  };
  assert.equal((await request('/activo/1/baja', 'PUT')).status, 409);
});
test('baja lógica: permite un vehículo sin órdenes', async () => {
  vehicle();
  methods['ordenMantenimiento.count'] = async () => 0;
  methods['activo.update'] = async ({ where, data }) => {
    assert.deepEqual(where, { id: 1, estadoActivoId: 1, ordenes: { none: {} } });
    assert.equal(data.estadoActivoId, 4);
    assert.deepEqual(data.historial.create, { estadoAnteriorId: 1, estadoNuevoId: 4, usuarioId: 1 });
    return { id: 1 };
  };
  assert.equal((await request('/activo/1/baja', 'PUT')).status, 200);
});
test('baja lógica: vehículo inexistente devuelve 404', async () => {
  methods['activo.findUnique'] = async () => null;
  assert.equal((await request('/activo/1/baja', 'PUT')).status, 404);
});
test('estado administrativo: conserva el bloqueo de órdenes abiertas', async () => {
  vehicle();
  methods['ordenMantenimiento.count'] = async ({ where }) => {
    assert.deepEqual(where.estadoOrdenId.notIn, [4, 7, 8]);
    return 1;
  };
  assert.equal((await request('/activo/1/estado', 'PUT', { estadoActivoId: 3 })).status, 409);
});
test('editar un vehículo persiste el cambio administrativo junto a su historial y no lo repite', async () => {
  vehicle();
  let state = 1;
  methods['activo.findUnique'] = async () => ({ id: 1, estadoActivoId: state, kilometrajeActual: 1000, kilometrajeRegistro: 500 });
  methods['ordenMantenimiento.count'] = async () => 0;
  methods['activo.update'] = async ({ where, data }) => {
    if (state === 1) {
      assert.equal(where.estadoActivoId, 1);
      assert.deepEqual(data.historial.create, { estadoAnteriorId: 1, estadoNuevoId: 3, usuarioId: 1 });
      state = data.estadoActivoId;
    } else {
      assert.equal(data.historial, undefined);
      assert.equal(data.estadoActivoId, undefined);
    }
    return { id: 1 };
  };
  assert.equal((await request('/activo/1', 'PUT', { estadoActivoId: 3 })).status, 200);
  assert.equal((await request('/activo/1', 'PUT', { estadoActivoId: 3 })).status, 200);
  assert.equal((await request('/activo/1', 'PUT', { estadoActivoId: 2 })).status, 400);
});
test('tarifa: rechaza desbordamiento, negativos y exceso de decimales antes de escribir', async () => {
  for (const tarifaHora of [100000000, -1, 12.345]) {
    assert.equal((await request('/tecnico/1', 'PUT', { tarifaHora })).status, 400);
  }
});
test('precio: rechaza desbordamiento, negativos y exceso de decimales antes de escribir', async () => {
  for (const precio of [10000000000, -1, 12.345]) {
    assert.equal((await request('/repuesto/1/proveedores', 'POST', { proveedorId: 1, precio, tiempoEntregaDias: 1 })).status, 400);
  }
});
test('importes: acepta importes positivos y los límites exactos de las columnas', () => {
  for (const tarifaHora of [0.01, 12.34, 99999999.99]) assert.equal(schemas.updateTecnicoSchema.safeParse({ tarifaHora }).success, true);
  for (const precio of [0.01, 12.34, 9999999999.99]) assert.equal(schemas.associateRepuestoProveedorSchema.safeParse({ proveedorId: 1, precio, tiempoEntregaDias: 1 }).success, true);
});

test('Avance 2: la API rechaza tarifa, precio y plazo cero antes de consultar Prisma', async () => {
  for (const [route, method, payload, field] of [
    ['/tecnico/1', 'PUT', { tarifaHora: 0 }, 'tarifaHora'],
    ['/repuesto/1/proveedores', 'POST', { proveedorId: 1, precio: 0, tiempoEntregaDias: 1 }, 'precio'],
    ['/repuesto/1/proveedores', 'POST', { proveedorId: 1, precio: 1, tiempoEntregaDias: 0 }, 'tiempoEntregaDias'],
    ['/repuesto/1/proveedores/1', 'PUT', { precio: 0, tiempoEntregaDias: 1 }, 'precio'],
    ['/repuesto/1/proveedores/1', 'PUT', { precio: 1, tiempoEntregaDias: 0 }, 'tiempoEntregaDias'],
    ['/categoriaActivo/1', 'PUT', { intervaloKm: 0 }, 'intervaloKm'],
    ['/categoriaActivo/1', 'PUT', { margenAlertaKm: 0 }, 'margenAlertaKm'],
  ]) {
    const result = await request(route, method, payload);
    assert.equal(result.status, 400, route);
    assert.ok(result.body.validationErrors.some(error => error.field === field), field);
  }
});

test('Avance 2: las descripciones y condiciones son obligatorias y no admiten blancos', async () => {
  const cases = [
    ['/categoriaActivo', { nombre: 'Carga', intervaloKm: 15000, margenAlertaKm: 1500 }, 'descripcion'],
    ['/especialidad', { nombre: 'Mecánica' }, 'descripcion'],
    ['/proveedor', { cedulaJuridica: '3-101-123456', nombre: 'Proveedor', contacto: 'Contacto',
      telefono: '88888888', correo: 'proveedor@example.com', direccion: 'San José' }, 'condicionesGenerales'],
  ];
  for (const [route, payload, field] of cases) {
    for (const value of [undefined, null, '', '   ']) {
      const result = await request(route, 'POST', { ...payload, [field]: value });
      assert.equal(result.status, 400, route);
      assert.ok(result.body.validationErrors.some(error => error.field === field), field);
    }
    for (const value of [null, '', '   ']) {
      const result = await request(route + '/1', 'PUT', { [field]: value });
      assert.equal(result.status, 400, route);
      assert.ok(result.body.validationErrors.some(error => error.field === field), field);
    }
  }
});

test('Avance 2: fechas futuras e inválidas devuelven 400 por campo sin consultar Prisma', async () => {
  const future = new Date();
  future.setFullYear(future.getFullYear() + 1);
  const futureDate = `${future.getFullYear()}-${String(future.getMonth() + 1).padStart(2, '0')}-${String(future.getDate()).padStart(2, '0')}`;
  for (const value of [futureDate, '2026-02-30']) {
    const cert = await request('/tecnico/1/especialidades', 'POST', {
      especialidadId: 1, nivelCertificacionId: 1, fechaCertificacion: value,
    });
    assert.equal(cert.status, 400);
    assert.ok(cert.body.validationErrors.some(error => error.field === 'fechaCertificacion'));
    const acquisition = await request('/activo/1', 'PUT', { fechaAdquisicion: value });
    assert.equal(acquisition.status, 400);
    assert.ok(acquisition.body.validationErrors.some(error => error.field === 'fechaAdquisicion'));
  }
});

test('Avance 2: reglas permiten datos válidos, fechas de hoy y actualizaciones parciales', () => {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  assert.equal(schemas.associateTecnicoEspecialidadSchema.safeParse({
    especialidadId: 1, nivelCertificacionId: 1, fechaCertificacion: today,
  }).success, true);
  assert.equal(schemas.createCategoriaActivoSchema.safeParse({ nombre: 'Carga', descripcion: 'Categoría de carga',
    intervaloKm: 1, margenAlertaKm: 1 }).success, true);
  assert.equal(schemas.createEspecialidadSchema.safeParse({ nombre: 'Mecánica', descripcion: 'Reparación de motores' }).success, true);
  assert.equal(schemas.createProveedorSchema.safeParse({ cedulaJuridica: '3-101-123456', nombre: 'Proveedor',
    contacto: 'Contacto', telefono: '88888888', correo: 'proveedor@example.com', direccion: 'San José',
    condicionesGenerales: 'Contado' }).success, true);
  for (const schema of [schemas.updateCategoriaActivoSchema, schemas.updateEspecialidadSchema, schemas.updateProveedorSchema]) {
    assert.equal(schema.safeParse({ nombre: 'Nombre actualizado' }).success, true);
    assert.equal(schema.safeParse({}).success, false);
  }
  assert.equal(schemas.updateRepuestoSchema.safeParse({ stockActual: 0, stockMinimo: 0 }).success, true);
  const { updateActivoSchema } = require('../dist/dtos/activo.dto');
  assert.equal(updateActivoSchema.safeParse({ valorReferencia: 0, fechaAdquisicion: today }).success, true);
});

test('fechas de calendario: el límite se compara con el día local del servidor', () => {
  const { isNotFutureDate } = require('../dist/utils/date-validation');
  const localDay = new Date(2026, 10, 13, 23, 59, 59);
  assert.equal(isNotFutureDate('2026-11-12', localDay), true);
  assert.equal(isNotFutureDate('2026-11-13', localDay), true);
  assert.equal(isNotFutureDate('2026-11-14', localDay), false);
});
test('repuestos: rechaza stock negativo', () => {
  assert.equal(schemas.updateRepuestoSchema.safeParse({ stockActual: -1 }).success, false);
});
test('técnicos: asociar dos veces la misma especialidad devuelve 409', async () => {
  methods['tecnico.findUnique'] = async () => technician();
  methods['especialidad.findUnique'] = async () => ({ id: 1 });
  methods['nivelCertificacion.findUnique'] = async () => ({ id: 1 });
  methods['tecnicoEspecialidad.findUnique'] = async () => ({ tecnicoId: 1, especialidadId: 1 });
  assert.equal((await request('/tecnico/1/especialidades', 'POST', {
    especialidadId: 1, nivelCertificacionId: 1, fechaCertificacion: '2020-01-01',
  })).status, 409);
});
test('Postman: la solicitud CRUD de orden devuelve 201 y días calculados', async () => {
  const collection = JSON.parse(fs.readFileSync(path.join(__dirname, '../postman/Flota Mantenida.postman_collection.json'), 'utf8'));
  const folder = collection.item.find(item => item.name === 'Órdenes de Mantenimiento');
  const item = folder.item.find(item => item.name === 'Crear solicitud de mantenimiento CRUD');
  const body = JSON.parse(item.request.body.raw.replace(/\{\{[^}]+\}\}/g, '1'));
  vehicle();
  methods['usuario.findUnique'] = async () => ({ id: 1, activo: true });
  methods['tipoMantenimiento.findUnique'] = async () => ({ id: 1, activo: true });
  methods['estadoOrden.findUnique'] = async () => ({ id: 1, nombre: 'Solicitada' });
  methods['ordenMantenimiento.create'] = async ({ data }) => {
    assert.equal(data.estadoOrdenId, 1);
    assert.equal(data.historial.create.estadoNuevoId, 1);
    assert.equal(data.historial.create.estadoAnteriorId, null);
    return { id: 9, ...data, fechaSolicitud: new Date(Date.now() - 2 * 86400000) };
  };
  const result = await request('/orden', 'POST', body);
  assert.equal(result.status, 201, JSON.stringify(result.body));
  assert.equal(result.body.data.diasTranscurridos, 2);
});
test('correos de técnicos y proveedores respetan el tamaño de la columna', () => {
  const correo = 'a'.repeat(60) + '@' + 'b'.repeat(60) + '.' + 'c'.repeat(40) + '.com';
  assert.equal(schemas.updateTecnicoSchema.safeParse({ correo }).success, false);
  assert.equal(schemas.updateProveedorSchema.safeParse({ correo }).success, false);
});
