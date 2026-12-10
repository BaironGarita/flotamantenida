const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const previous = 'Flota Mantenida.postman_collection.json';
const current = 'Flota Mantenida Avance 3.postman_collection.json';
function collection(name) {
  return JSON.parse(fs.readFileSync(path.join(__dirname, '../postman', name), 'utf8'));
}

test('las colecciones usan URLs válidas y no contienen expectativas HTTP indefinidas', () => {
  for (const file of [previous, current]) {
    for (const folder of collection(file).item) for (const item of folder.item || []) {
      assert.equal(typeof item.request.url, 'string', item.name);
      const literal = item.request.url.replace(/\{\{\w+\}\}/g, 'variable');
      assert.ok(!/[{}]/.test(literal), item.name + ': llaves sobrantes');
      assert.ok(!JSON.stringify(item.event || []).includes('status(undefined)'), item.name);
    }
  }
});

test('la colección del Avance 3 toma las credenciales y tokens de variables', () => {
  const definition = collection(current);
  assert.equal(definition.auth.bearer[0].value, '{{tokenAdmin}}');
  for (const key of ['contrasenaDemo', 'tokenAdmin', 'tokenCoordinador', 'tokenSolicitante']) {
    assert.equal(definition.variable.find(entry => entry.key === key)?.value, '', key);
  }
});
