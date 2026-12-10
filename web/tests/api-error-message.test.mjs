import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apiErrorMessage, apiValidationErrors } from '../src/app/core/services/api-error-message.ts';
const body=(status,message,validationErrors)=>({success:false,statusCode:status,message,validationErrors});
test('500 y red no muestran mensajes técnicos aunque tengan un cuerpo con formato válido',()=>{
  for(const status of [0,500,503]){
    const error=body(status,'SELECT password FROM usuarios; conexión mysql secreta',[{field:'sql',message:'interno'}]);
    assert.doesNotMatch(apiErrorMessage(status,error),/SELECT|mysql|secreta/);
    assert.deepEqual(apiValidationErrors(status,error),[]);
  }
});
test('400, 404 y 409 conservan la explicación útil del backend',()=>{
  for(const status of [400,404,409])assert.equal(apiErrorMessage(status,body(status,'Mensaje del dominio')),'Mensaje del dominio');
});
test('cuerpos malformados o inconsistentes tienen una respuesta segura',()=>{
  for(const value of [null,'HTML del proxy',{},body(500,'interno'),body(400,'   ')]){
    assert.match(apiErrorMessage(400,value),/No se pudo completar/);
    assert.deepEqual(apiValidationErrors(400,value),[]);
  }
  assert.match(apiErrorMessage(404,null),/no fue encontrado/);
});
test('errores por campo: acepta validación y conflicto, descarta elementos malformados',()=>{
  const valid={field:'codigo',message:'El código ya existe'};
  const fields=[null,'texto',{},valid,{field:12,message:'error'},{field:'correo',message:[]},{field:'',message:'error'}];
  for(const status of [400,409])assert.deepEqual(apiValidationErrors(status,body(status,'Error',fields)),[valid]);
  assert.deepEqual(apiValidationErrors(400,body(400,'Error',{field:'codigo'})),[]);
});
