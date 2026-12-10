const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const cors = require('cors');
const { getCorsOptions } = require('../dist/config/cors');

test('CORS: lee una lista explícita, elimina duplicados y no habilita comodines', () => {
  assert.deepEqual(getCorsOptions(' http://localhost:4200, http://127.0.0.1:4200,http://localhost:4200 ').origin,
    ['http://localhost:4200', 'http://127.0.0.1:4200']);
  assert.deepEqual(getCorsOptions('').origin, []);
  for (const origin of ['*', 'null', 'localhost:4200', 'https://ejemplo.com/ruta', 'http://localhost:4200/', 'file:///tmp']) {
    assert.throws(() => getCorsOptions(origin), /CORS_ORIGINS/);
  }
});

test('CORS: utiliza la variable de entorno y no permite orígenes si está ausente', () => {
  const previous = process.env.CORS_ORIGINS;
  try {
    process.env.CORS_ORIGINS = 'https://flota.example.com';
    assert.deepEqual(getCorsOptions().origin, ['https://flota.example.com']);
    delete process.env.CORS_ORIGINS;
    assert.deepEqual(getCorsOptions().origin, []);
  } finally {
    if (previous === undefined) delete process.env.CORS_ORIGINS;
    else process.env.CORS_ORIGINS = previous;
  }
});

test('CORS HTTP: permite ambos frontends, valida preflight y conserva Postman sin Origin', async () => {
  const app = express();
  app.use(cors(getCorsOptions('http://localhost:4200,http://127.0.0.1:4200')));
  app.get('/', (_request, response) => response.json({ success: true }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    for (const origin of ['http://localhost:4200', 'http://127.0.0.1:4200']) {
      const response = await fetch(base, { headers: { Origin: origin } });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('access-control-allow-origin'), origin);
      assert.match(response.headers.get('vary'), /Origin/);
      const preflight = await fetch(base, { method: 'OPTIONS', headers: {
        Origin: origin, 'Access-Control-Request-Method': 'PUT', 'Access-Control-Request-Headers': 'content-type',
      } });
      assert.equal(preflight.status, 204);
      assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
      assert.match(preflight.headers.get('access-control-allow-methods'), /PUT/);
      assert.match(preflight.headers.get('access-control-allow-headers'), /content-type/);
    }
    for (const origin of ['https://otro.example.com', 'http://localhost:4200.evil.example', 'null']) {
      const response = await fetch(base, { headers: { Origin: origin } });
      assert.equal(response.headers.get('access-control-allow-origin'), null);
      const preflight = await fetch(base, { method: 'OPTIONS', headers: {
        Origin: origin, 'Access-Control-Request-Method': 'PUT',
      } });
      assert.equal(preflight.headers.get('access-control-allow-origin'), null);
    }
    const postman = await fetch(base);
    assert.equal(postman.status, 200);
    assert.equal(postman.headers.get('access-control-allow-origin'), null);
    assert.deepEqual(await postman.json(), { success: true });
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
