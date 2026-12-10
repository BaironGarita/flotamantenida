const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { authenticatedFetch } = require('./helpers/auth-test.cjs');
process.env.LOG_LEVEL = 'silent';
process.env.DATABASE_URL = 'mysql://test:test@127.0.0.1:3306/flota_test';
const { app } = require('../dist/server');
const { prisma } = require('../dist/config/prisma');
const { Prisma } = require('../dist/generated/prisma/client');
const { AppError } = require('../dist/utils/app-error');
const { mapPrismaError } = require('../dist/utils/prisma-error.mapper');
let server, base;
const originals = [];
function stub(model, method, fn) {
  originals.push([prisma[model], method, prisma[model][method]]);
  prisma[model][method] = fn;
}
before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = 'http://127.0.0.1:' + server.address().port;
});
beforeEach(() => {
  for (const [object, key, fn] of originals.reverse()) object[key] = fn;
  originals.length = 0;
  for (const name of ['modelo','tipoCombustible','categoriaActivo','nivelCriticidad','estadoActivo','prioridad'])
    stub(name,'findUnique',async () => ({ id: 1 }));
  stub('estadoOrden','findUnique',async () => ({ id: 1, nombre: 'Solicitada' }));
  stub('ordenPreventivaAbierta','deleteMany',async () => ({ count: 0 }));
  stub('usuario','findUnique',async () => ({ id: 1, activo: true }));
  stub('tipoMantenimiento','findUnique',async () => ({ id: 1, activo: true }));
  stub('activo','findUnique',async () => ({ id: 55, estadoActivoId: 1, kilometrajeActual: 1000, kilometrajeRegistro: 900 }));
  stub('ordenMantenimiento','findUnique',async () => ({ id: 66, estadoOrdenId: 1 }));
});
after(async () => {
  for (const [object,key,fn] of originals.reverse()) object[key] = fn;
  await new Promise(resolve => server.close(resolve));
  await prisma.$disconnect();
});
async function request(route, method='GET', body, user) {
  const response = await authenticatedFetch(base + route, { method,
    ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) }, user);
  const json = await response.json();
  assert.equal(json.statusCode, response.status);
  if (!json.success) { assert.equal(json.path, route); assert.ok(!Number.isNaN(Date.parse(json.timestamp))); assert.equal(typeof json.error, 'string'); }
  return { status: response.status, body: json };
}
const vehicle = { codigo: 'CPE-9999', nombre: 'Vehículo de prueba', placa: 'TEST999', modeloId: 1, anio: 2024,
  tipoCombustibleId: 1, categoriaId: 1, nivelCriticidadId: 1, fechaAdquisicion: '2024-06-01',
  valorReferencia: 10000.50, kilometrajeRegistro: 900, kilometrajeActual: 1000 };
const order = { codigo: 'OM-2026-9999', activoId: 55, tipoMantenimientoId: 1, usuarioSolicitanteId: 1,
  motivo: 'Revisar vibración del motor', kilometrajeAlSolicitar: 1000 };
const coordinator = { id: 3, roleId: 2, role: 'Coordinador/Técnico' };
test('POST vehículo convierte fecha, fija estado y devuelve 201 con detalle', async () => {
  stub('activo','create',async ({data}) => { assert.ok(data.fechaAdquisicion instanceof Date); assert.equal(data.estadoActivoId,1); return {id:55}; });
  const result = await request('/activo','POST',vehicle);
  assert.equal(result.status,201); assert.equal(result.body.data.id,55);
});
test('DTO rechaza precio de texto, kilometraje incoherente y fecha inválida sin escribir', async () => {
  stub('activo','create',async () => assert.fail('No debe guardar datos inválidos'));
  for(const changes of [{valorReferencia:'10000'},{kilometrajeActual:1},{fechaAdquisicion:'2026-02-30'},{nombre:'AB'},{codigo:'sin-patron'}]) {
    const result=await request('/activo','POST',{...vehicle,...changes});
    assert.equal(result.status,400); assert.ok(result.body.validationErrors.length);
  }
});
test('referencia de categoría inexistente devuelve 400', async () => {
  stub('categoriaActivo','findUnique',async()=>null);
  assert.equal((await request('/activo','POST',vehicle)).status,400);
});
test('restricción única de Prisma devuelve 409 sin filtrar datos internos', async () => {
  stub('activo','create',async()=>{throw new Prisma.PrismaClientKnownRequestError('detalle secreto',{code:'P2002',clientVersion:'7',meta:{target:['codigo']}});});
  const result=await request('/activo','POST',vehicle);
  assert.equal(result.status,409); assert.equal(result.body.error,'ConflictError');
  assert.ok(!JSON.stringify(result.body).includes('detalle secreto'));
});
test('PUT parcial conserva campos omitidos y convierte fechas solo si llegan', async () => {
  stub('activo','update',async({where,data})=>{assert.equal(where.id,55);assert.deepEqual(data,{nombre:'Nombre actualizado'});return {id:55};});
  assert.equal((await request('/activo/55','PUT',{nombre:'Nombre actualizado'})).status,200);
});

test('duplicado sin metadatos identifica código y devuelve el error por campo', async () => {
  stub('activo','create',async()=>{throw new Prisma.PrismaClientKnownRequestError('interno',{code:'P2002',clientVersion:'7'});});
  stub('activo','findUnique',async({where})=> where.codigo ? {id:14} : null);
  const result=await request('/activo','POST',vehicle);
  assert.equal(result.status,409);
  assert.match(result.body.message,/código CPE-9999/);
  assert.equal(result.body.validationErrors[0].field,'codigo');
});

test('duplicado sin metadatos distingue placa de código', async () => {
  stub('activo','create',async()=>{throw new Prisma.PrismaClientKnownRequestError('interno',{code:'P2002',clientVersion:'7'});});
  stub('activo','findUnique',async({where})=> where.placa ? {id:14} : null);
  const result=await request('/activo','POST',vehicle);
  assert.equal(result.status,409);
  assert.match(result.body.message,/placa TEST999/);
  assert.equal(result.body.validationErrors[0].field,'placa');
});

test('edición duplicada no confunde el código del propio activo con la placa repetida', async () => {
  stub('activo','update',async()=>{throw new Prisma.PrismaClientKnownRequestError('interno',{code:'P2002',clientVersion:'7'});});
  stub('activo','findUnique',async({where})=> where.placa ? {id:14} : {id:55,kilometrajeActual:1000,kilometrajeRegistro:900});
  const result=await request('/activo/55','PUT',{codigo:vehicle.codigo,placa:vehicle.placa});
  assert.equal(result.status,409);
  assert.equal(result.body.validationErrors[0].field,'placa');
});
test('PUT valida kilometraje usando el valor anterior', async () => {
  assert.equal((await request('/activo/55','PUT',{kilometrajeActual:800})).status,400);
});
test('PUT vehículo inexistente responde 404', async () => {
  stub('activo','findUnique',async()=>null);
  assert.equal((await request('/activo/55','PUT',{nombre:'Nombre actualizado'})).status,404);
});
test('cambio administrativo con orden abierta responde 409', async () => {
  stub('ordenMantenimiento','count',async({where})=>{assert.deepEqual(where.estadoOrdenId.notIn,[4,7,8]);return 1;});
  assert.equal((await request('/activo/55','PUT',{estadoActivoId:3})).status,409);
});
test('paginación envía skip/take y responde con metadatos coherentes', async () => {
  stub('activo','findMany',async({skip,take})=>{assert.equal(skip,5);assert.equal(take,5);return [{id:6}];});
  stub('activo','count',async()=>12);
  originals.push([prisma,'$transaction',prisma.$transaction]); prisma.$transaction=async operations=>Promise.all(operations);
  const result=await request('/activo?page=2&limit=5');
  assert.deepEqual(result.body.meta,{total:12,page:2,limit:5,totalPages:3,hasNextPage:true,hasPrevPage:true});
});
test('paginación inválida usa valores por defecto y limita a 100', async () => {
  stub('activo','count',async()=>0);
  originals.push([prisma,'$transaction',prisma.$transaction]); prisma.$transaction=async operations=>Promise.all(operations);
  for(const [query,take] of [['?page=-1&limit=abc',10],['?limit=999',100]]) {
    stub('activo','findMany',async(args)=>{assert.equal(args.skip,0);assert.equal(args.take,take);return [];});
    assert.equal((await request('/activo'+query)).status,200);
  }
});
test('crear solicitud fija Solicitada y no acepta costos o transiciones', async () => {
  stub('ordenMantenimiento','create',async({data})=>{
    assert.equal(data.estadoOrdenId,1);
    assert.equal(data.costoTotal,undefined);
    assert.equal(data.historial.create.estadoNuevoId,1);
    assert.equal(data.historial.create.estadoAnteriorId,null);
    return {id:66,...data};
  });
  assert.equal((await request('/orden','POST',order)).status,201);
  for(const extra of [{estadoOrdenId:2},{costoTotal:99},{repuestos:[]}]) {
    const result=await request('/orden','POST',{...order,...extra}); assert.equal(result.status,400); assert.ok(result.body.validationErrors.length);
  }
});
test('la solicitud de interfaz genera código, toma el kilometraje del activo y registra el historial', async () => {
  const year = new Date().getFullYear();
  stub('ordenMantenimiento','findFirst',async()=>({codigo:`OM-${year}-0007`}));
  stub('ordenMantenimiento','create',async({data})=>{
    assert.equal(data.codigo,`OM-${year}-0008`);
    assert.equal(data.kilometrajeAlSolicitar,1000);
    assert.equal(data.usuarioSolicitanteId,1);
    assert.equal(data.historial.create.usuarioId,1);
    return {id:66,...data};
  });
  const payload = {activoId:55,tipoMantenimientoId:1,prioridadId:1,motivo:order.motivo};
  assert.equal((await request('/orden','POST',payload)).status,201);
});
test('un activo en mantenimiento admite solicitudes de emergencia únicamente', async () => {
  stub('activo','findUnique',async()=>({id:55,estadoActivoId:2}));
  stub('tipoMantenimiento','findUnique',async()=>({id:1,activo:true,clase:{nombre:'Correctivo'}}));
  const blocked = await request('/orden','POST',order);
  assert.equal(blocked.status,409);
  assert.match(blocked.body.message,/Emergencia/);
  stub('tipoMantenimiento','findUnique',async()=>({id:1,activo:true,clase:{nombre:'Emergencia'}}));
  stub('ordenMantenimiento','create',async({data})=>({id:66,...data}));
  assert.equal((await request('/orden','POST',order)).status,201);
});
test('orden valida vehículo, solicitante y tipo de mantenimiento', async () => {
  stub('activo','findUnique',async()=>null);
  assert.equal((await request('/orden','POST',order)).status,404);
  stub('activo','findUnique',async()=>({id:55,estadoActivoId:1}));
  stub('usuario','findUnique',async()=>({id:1,activo:false}));
  assert.equal((await request('/orden','POST',order)).status,400);
  stub('usuario','findUnique',async()=>({id:1,activo:true}));
  stub('tipoMantenimiento','findUnique',async()=>null);
  assert.equal((await request('/orden','POST',order)).status,400);
});
test('actualizar solicitud omite campos no enviados y acepta fecha null', async () => {
  stub('ordenMantenimiento','update',async({data})=>{assert.deepEqual(data,{motivo:'Motivo modificado de prueba',fechaProgramada:null});return {id:66,...data};});
  assert.equal((await request('/orden/66','PUT',{motivo:'Motivo modificado de prueba',fechaProgramada:null})).status,200);
});
test('edición de orden fuera de Solicitada responde 409 y no escribe', async () => {
  stub('ordenMantenimiento','findUnique',async()=>({id:66,estadoOrdenId:5}));
  stub('ordenMantenimiento','update',async()=>assert.fail('No debe editar una orden en ejecución'));
  assert.equal((await request('/orden/66','PUT',{motivo:'Motivo modificado de prueba'})).status,409);
});
test('C3: diagnosticar rechaza transición inválida con el estado actual', async () => {
  stub('ordenMantenimiento','findUnique',async()=>({id:66,estadoOrdenId:5,estadoOrden:{id:5,nombre:'En Ejecución'}}));
  stub('ordenMantenimiento','update',async()=>assert.fail('No debe escribir una transición inválida'));
  const result=await request('/orden/66/diagnosticar','POST',{diagnostico:'Diagnóstico válido de prueba',prioridadId:2},coordinator);
  assert.equal(result.status,409);
  assert.match(result.body.message,/estado actual|Transición inválida/i);
});
test('C3: aprobar exige rol Administrador', async () => {
  const result=await request('/orden/66/aprobar','POST',{fechaProgramada:'2026-12-15'},{
    id:9, roleId:3, role:'Coordinador/Técnico',
  });
  assert.equal(result.status,403);
});
test('C3: la fecha de aprobación anterior a hoy se rechaza antes de actualizar', async () => {
  stub('ordenMantenimiento','update',async()=>assert.fail('No debe programar una orden en el pasado'));
  const result = await request('/orden/66/aprobar','POST',{fechaProgramada:'2000-01-01'});
  assert.equal(result.status,400);
  assert.ok(result.body.validationErrors.some(issue => issue.field === 'fechaProgramada'));
});
test('C3: el Administrador no ejecuta las acciones reservadas al Coordinador/Técnico', async () => {
  assert.equal((await request('/orden/66/diagnosticar','POST',{
    diagnostico:'Diagnóstico válido de prueba',prioridadId:2,
  })).status,403);
  assert.equal((await request('/orden/66/iniciar','POST',{})).status,403);
});
test('C3: diagnóstico válido crea historial y cambia a Diagnosticada', async () => {
  stub('ordenMantenimiento','findUnique',async()=>({
    id:66, activoId:55, tipoMantenimientoId:1, fechaInicio:null,
    estadoOrdenId:1, estadoOrden:{id:1,nombre:'Solicitada'},
  }));
  stub('prioridad','findUnique',async({where})=>({id:where.id}));
  stub('ordenMantenimiento','update',async({data})=>{
    if(data.diagnostico) assert.equal(data.diagnostico,'Diagnóstico válido de prueba');
    if(data.estadoOrdenId) assert.equal(data.estadoOrdenId,2);
    return {id:66,...data};
  });
  stub('ordenMantenimiento','updateMany',async({where,data})=>{
    assert.deepEqual(where,{id:66,estadoOrdenId:1});
    assert.equal(data.estadoOrdenId,2);
    return { count: 1 };
  });
  originals.push([prisma,'$transaction',prisma.$transaction]);
  prisma.$transaction=async callback=>callback(prisma);
  stub('historialEstadoOrden','create',async({data})=>{
    assert.equal(data.estadoAnteriorId,1);
    assert.equal(data.estadoNuevoId,2);
    assert.equal(data.usuarioId,coordinator.id);
  });
  const result=await request('/orden/66/diagnosticar','POST',{
    diagnostico:'Diagnóstico válido de prueba',prioridadId:2,
  },coordinator);
  assert.equal(result.status,200);
});
test('C4: asignar técnico exige En Ejecución y especialidad requerida', async () => {
  stub('ordenMantenimiento','findUnique',async()=>({
    id:66, estadoOrdenId:5, tipoMantenimiento:{especialidadId:2}, tecnicos:[]
  }));
  originals.push([prisma,'$transaction',prisma.$transaction]);
  prisma.$transaction=async callback=>callback(prisma);
  stub('tecnico','findUnique',async()=>({
    id:7, activo:true, disponible:true, tarifaHora:25,
    especialidades:[{especialidadId:3}],
  }));
  let result=await request('/orden/66/tecnicos','POST',{tecnicoId:7},coordinator);
  assert.equal(result.status,409);

  stub('tecnico','findUnique',async()=>({
    id:7, activo:true, disponible:true, tarifaHora:25,
    especialidades:[{especialidadId:2}],
  }));
  stub('ordenTecnico','create',async({data})=>{
    assert.equal(data.tarifaHoraAplicada,25);
  });
  stub('ordenMantenimiento','findUnique',async()=>({
    id:66, estadoOrdenId:5,
    tipoMantenimiento:{especialidadId:2},
    tecnicos:[]
  }));
  result=await request('/orden/66/tecnicos','POST',{tecnicoId:7},coordinator);
  assert.equal(result.status,201);
});
test('C4: registrar horas acumula y rechaza órdenes que no están en ejecución', async () => {
  stub('ordenMantenimiento','findUnique',async()=>({id:66,estadoOrdenId:5}));
  originals.push([prisma,'$transaction',prisma.$transaction]);
  prisma.$transaction=async callback=>callback(prisma);
  stub('ordenTecnico','findUnique',async()=>({horasTrabajadas:2}));
  stub('ordenTecnico','updateMany',async({where,data})=>{
    assert.deepEqual(where,{ordenId:66,tecnicoId:7,horasTrabajadas:{lte:'9996.99'}});
    assert.deepEqual(data,{horasTrabajadas:{increment:3}});
    return {count:1};
  });
  stub('ordenMantenimiento','findUnique',async()=>({id:66,estadoOrdenId:5,tecnicos:[{tecnicoId:7,horasTrabajadas:5}]}));
  let result=await request('/orden/66/tecnicos/7/horas','POST',{horasTrabajadas:3},coordinator);
  assert.equal(result.status,200);

  stub('ordenMantenimiento','findUnique',async()=>({id:66,estadoOrdenId:3}));
  result=await request('/orden/66/tecnicos/7/horas','POST',{horasTrabajadas:3},coordinator);
  assert.equal(result.status,409);
});
test('C4: repuesto suficiente descuenta stock y insuficiente pasa a espera', async () => {
  stub('ordenMantenimiento','findUnique',async()=>({id:66,estadoOrdenId:5,activoId:55}));
  originals.push([prisma,'$transaction',prisma.$transaction]);
  prisma.$transaction=async callback=>callback(prisma);
  stub('repuesto','findUnique',async()=>({id:4,activo:true,stockActual:10}));
  stub('repuestoProveedor','findUnique',async()=>({
    repuestoId:4,proveedorId:2,precio:15,proveedor:{id:2,nombre:'Proveedor',activo:true}
  }));
  stub('ordenRepuesto','create',async({data})=>{
    assert.equal(data.pendiente,false);
  });
  stub('repuesto','updateMany',async({where,data})=>{
    assert.deepEqual(where,{id:4,activo:true,stockActual:{gte:3}});
    assert.deepEqual(data,{stockActual:{decrement:3}});
    return {count:1};
  });
  stub('ordenMantenimiento','findUnique',async()=>({id:66,estadoOrdenId:5,repuestos:[]}));
  let result=await request('/orden/66/repuestos','POST',{repuestoId:4,proveedorId:2,cantidad:3},coordinator);
  assert.equal(result.status,201);

  stub('repuesto','findUnique',async()=>({id:4,activo:true,stockActual:1}));
  stub('ordenMantenimiento','findUnique',async()=>({id:66,estadoOrdenId:5,activoId:55}));
  stub('ordenRepuesto','create',async({data})=>assert.equal(data.pendiente,true));
  stub('repuesto','updateMany',async()=>({count:0}));
  stub('ordenMantenimiento','updateMany',async({data})=>{
    assert.equal(data.estadoOrdenId,6);
    return {count:1};
  });
  stub('historialEstadoOrden','create',async()=>({id:1}));
  result=await request('/orden/66/repuestos','POST',{repuestoId:4,proveedorId:2,cantidad:3},coordinator);
  assert.equal(result.status,201);
});
test('C4: la reanudación comprueba el stock total si hay varias líneas del mismo repuesto', async () => {
  const repuesto = {id:4,codigo:'REP-0004',nombre:'Pastillas',stockActual:3,activo:true};
  stub('ordenMantenimiento','findUnique',async()=>({id:66,estadoOrdenId:6}));
  stub('ordenRepuesto','findMany',async()=>[{cantidad:2,repuesto},{cantidad:2,repuesto}]);
  const preview = await request('/orden/66/repuestos-pendientes','GET',undefined,coordinator);
  assert.deepEqual(preview.body.data,[{repuesto,cantidad:4,disponible:false}]);
  originals.push([prisma,'$transaction',prisma.$transaction]);
  prisma.$transaction=async callback=>callback(prisma);
  stub('repuesto','updateMany',async({where})=>{
    assert.deepEqual(where.stockActual,{gte:4});
    return {count:0};
  });
  stub('ordenRepuesto','updateMany',async()=>assert.fail('Los pendientes no se deben marcar como utilizados'));
  const blocked = await request('/orden/66/reanudar','POST',{},coordinator);
  assert.equal(blocked.status,409);
  assert.match(blocked.body.message,/REP-0004/);
});
test('C5: completar calcula, persiste costos e historiales y libera el activo', async () => {
  let orderRead=0;
  stub('ordenMantenimiento','findUnique',async()=>orderRead++ === 0 ? ({
    id:66, activoId:55, estadoOrdenId:5, estadoOrden:{id:5,nombre:'En Ejecución'},
    tipoMantenimiento:{clase:{nombre:'Correctivo'}},
  }) : ({
    id:66, estadoOrdenId:7, costoTotal:new Prisma.Decimal('26.50'),
    tecnicos:[{horasTrabajadas:new Prisma.Decimal('2'),tarifaHoraAplicada:new Prisma.Decimal('10')}],
    repuestos:[{cantidad:2,costoUnitario:new Prisma.Decimal('3.25'),pendiente:false}],
  }));
  originals.push([prisma,'$transaction',prisma.$transaction]);
  prisma.$transaction=async callback=>callback(prisma);
  stub('ordenTecnico','findMany',async()=>[{
    horasTrabajadas:new Prisma.Decimal('2.00'),
    tarifaHoraAplicada:new Prisma.Decimal('10.00'),
  }]);
  stub('ordenRepuesto','count',async()=>0);
  stub('ordenRepuesto','findMany',async()=>[{
    cantidad:2,costoUnitario:new Prisma.Decimal('3.25'),pendiente:false,
  }]);
  stub('ordenMantenimiento','updateMany',async({where,data})=>{
    assert.deepEqual(where,{id:66,estadoOrdenId:5});
    assert.equal(data.estadoOrdenId,7);
    assert.equal(data.costoTotal,'26.50');
    assert.ok(data.fechaCierre instanceof Date);
    return {count:1};
  });
  stub('historialEstadoOrden','create',async({data})=>{
    assert.equal(data.estadoAnteriorId,5);
    assert.equal(data.estadoNuevoId,7);
    assert.equal(data.usuarioId,coordinator.id);
    assert.equal(data.observacion,'Trabajo terminado');
  });
  stub('ordenMantenimiento','count',async()=>0);
  stub('activo','findUnique',async()=>({id:55,estadoActivoId:2}));
  stub('activo','update',async({data})=>assert.equal(data.estadoActivoId,1));
  stub('historialEstadoActivo','create',async({data})=>{
    assert.equal(data.estadoAnteriorId,2);
    assert.equal(data.estadoNuevoId,1);
    assert.equal(data.usuarioId,coordinator.id);
  });
  const result=await request('/orden/66/completar','POST',{observacion:'Trabajo terminado'},coordinator);
  assert.equal(result.status,200);
  assert.equal(result.body.data.estadoOrdenId,7);
  assert.equal(result.body.data.costoTotal,'26.5');
});
test('C5: completar bloquea técnicos sin horas y repuestos pendientes', async () => {
  stub('ordenMantenimiento','findUnique',async()=>({
    id:66, estadoOrdenId:5, estadoOrden:{id:5,nombre:'En Ejecución'},
  }));
  originals.push([prisma,'$transaction',prisma.$transaction]);
  prisma.$transaction=async callback=>callback(prisma);
  stub('ordenTecnico','findMany',async()=>[]);
  stub('ordenMantenimiento','updateMany',async()=>assert.fail('No debe cerrar sin técnico con horas'));
  let result=await request('/orden/66/completar','POST',{},coordinator);
  assert.equal(result.status,409);

  stub('ordenTecnico','findMany',async()=>[{horasTrabajadas:new Prisma.Decimal('1'),tarifaHoraAplicada:new Prisma.Decimal('10')}]);
  stub('ordenRepuesto','count',async()=>1);
  result=await request('/orden/66/completar','POST',{},coordinator);
  assert.equal(result.status,409);
});
test('C5: no completa ni registra historial si la orden cambió de estado', async () => {
  stub('ordenMantenimiento','findUnique',async()=>({
    id:66, estadoOrdenId:5, estadoOrden:{id:5,nombre:'En Ejecución'},
  }));
  originals.push([prisma,'$transaction',prisma.$transaction]);
  prisma.$transaction=async callback=>callback(prisma);
  stub('ordenTecnico','findMany',async()=>[{
    horasTrabajadas:new Prisma.Decimal('1'),
    tarifaHoraAplicada:new Prisma.Decimal('10'),
  }]);
  stub('ordenRepuesto','count',async()=>0);
  stub('ordenRepuesto','findMany',async()=>[]);
  stub('ordenMantenimiento','updateMany',async()=>({count:0}));
  stub('historialEstadoOrden','create',async()=>assert.fail('No debe registrar historial sin completar'));
  const result=await request('/orden/66/completar','POST',{},coordinator);
  assert.equal(result.status,409);
});
test('C5: cancelar una solicitud sin iniciar no cambia el estado del vehículo', async () => {
  stub('ordenMantenimiento','findUnique',async()=>({id:66,activoId:55,estadoOrdenId:1}));
  originals.push([prisma,'$transaction',prisma.$transaction]);
  prisma.$transaction=async callback=>callback(prisma);
  stub('ordenMantenimiento','updateMany',async()=>({count:1}));
  stub('historialEstadoOrden','create',async()=>({id:1}));
  stub('ordenMantenimiento','count',async()=>assert.fail('Una solicitud sin iniciar no libera el vehículo'));
  stub('activo','update',async()=>assert.fail('El activo debe conservar su estado'));
  const result=await request('/orden/66/cancelar','POST',{observacion:'Solicitud duplicada'});
  assert.equal(result.status,200);
});
test('C5: cancelar conserva observación y no libera activo con otras órdenes abiertas', async () => {
  let orderRead=0;
  stub('ordenMantenimiento','findUnique',async()=>orderRead++ === 0 ? ({
    id:66, activoId:55, estadoOrdenId:5, estadoOrden:{id:5,nombre:'En Ejecución'},
  }) : ({id:66,estadoOrdenId:8}));
  originals.push([prisma,'$transaction',prisma.$transaction]);
  prisma.$transaction=async callback=>callback(prisma);
  stub('ordenMantenimiento','updateMany',async({where,data})=>{
    assert.deepEqual(where,{id:66,estadoOrdenId:5});
    assert.equal(data.estadoOrdenId,8);
    return {count:1};
  });
  stub('historialEstadoOrden','create',async({data})=>{
    assert.equal(data.estadoAnteriorId,5);
    assert.equal(data.estadoNuevoId,8);
    assert.equal(data.observacion,'Cancelada por el solicitante');
  });
  stub('ordenMantenimiento','count',async()=>1);
  stub('activo','update',async()=>assert.fail('El activo debe permanecer en mantenimiento'));
  const result=await request('/orden/66/cancelar','POST',{observacion:'Cancelada por el solicitante'});
  assert.equal(result.status,200);
  assert.equal(result.body.data.estadoOrdenId,8);
});
test('C5: cancelar la última orden abierta devuelve activo a Operativo con historial', async () => {
  let orderRead=0;
  stub('ordenMantenimiento','findUnique',async()=>orderRead++ === 0 ? ({
    id:66, activoId:55, estadoOrdenId:6, estadoOrden:{id:6,nombre:'En Espera de Repuesto'},
  }) : ({id:66,estadoOrdenId:8}));
  originals.push([prisma,'$transaction',prisma.$transaction]);
  prisma.$transaction=async callback=>callback(prisma);
  stub('ordenMantenimiento','updateMany',async()=>({count:1}));
  stub('historialEstadoOrden','create',async({data})=>{
    assert.equal(data.estadoAnteriorId,6);
    assert.equal(data.estadoNuevoId,8);
    assert.equal(data.observacion,'Trabajo detenido');
  });
  stub('ordenMantenimiento','count',async()=>0);
  stub('activo','findUnique',async()=>({id:55,estadoActivoId:2}));
  stub('activo','update',async({where,data})=>{
    assert.equal(where.id,55);
    assert.equal(data.estadoActivoId,1);
  });
  stub('historialEstadoActivo','create',async({data})=>{
    assert.equal(data.ordenId,66);
    assert.equal(data.estadoAnteriorId,2);
    assert.equal(data.estadoNuevoId,1);
    assert.equal(data.observacion,'Trabajo detenido');
  });

  const result=await request('/orden/66/cancelar','POST',{observacion:'Trabajo detenido'});
  assert.equal(result.status,200);
});
test('C5: una orden en espera de repuesto no impide liberar el activo si no hay órdenes en ejecución', async () => {
  let orderRead=0;
  stub('ordenMantenimiento','findUnique',async()=>orderRead++ === 0 ? ({
    id:66, activoId:55, estadoOrdenId:5, estadoOrden:{id:5,nombre:'En Ejecución'},
  }) : ({id:66,estadoOrdenId:8}));
  originals.push([prisma,'$transaction',prisma.$transaction]);
  prisma.$transaction=async callback=>callback(prisma);
  stub('ordenMantenimiento','updateMany',async()=>({count:1}));
  stub('historialEstadoOrden','create',async()=>({id:1}));
  stub('ordenMantenimiento','count',async({where})=>{
    assert.equal(where.estadoOrdenId,5);
    return 0;
  });
  stub('activo','findUnique',async()=>({id:55,estadoActivoId:2}));
  stub('activo','update',async({data})=>assert.equal(data.estadoActivoId,1));
  stub('historialEstadoActivo','create',async({data})=>{
    assert.equal(data.estadoAnteriorId,2);
    assert.equal(data.estadoNuevoId,1);
  });

  const result=await request('/orden/66/cancelar','POST',{observacion:'Trabajo detenido'});
  assert.equal(result.status,200);
});
test('PUT vacío y recurso inexistente tienen 400 y 404 respectivamente', async () => {
  assert.equal((await request('/orden/66','PUT',{})).status,400);
  stub('ordenMantenimiento','findUnique',async()=>null);
  assert.equal((await request('/orden/66','PUT',{motivo:'Motivo modificado de prueba'})).status,404);
});
test('mapper traduce errores conocidos y distingue borrar de insertar', () => {
  for(const [code,method,status] of [['P2002','POST',409],['P2025','PUT',404],['P2003','POST',400],['P2003','DELETE',409],['P2014','PUT',409]]) {
    const error=new Prisma.PrismaClientKnownRequestError('interno',{code,clientVersion:'7'});
    assert.equal(mapPrismaError(error,method).statusCode,status);
  }
  assert.equal(mapPrismaError(new Error('inesperado'),'GET'),null);
  assert.equal(AppError.internalServer().isOperational,false);
});
