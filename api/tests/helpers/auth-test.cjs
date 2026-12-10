const { createHmac } = require('node:crypto');

process.env.JWT_SECRET = 'test-only-secret-with-at-least-32-bytes';
process.env.JWT_EXPIRES_IN = '1h';

const TEST_SECRET = process.env.JWT_SECRET;
const DEFAULT_USER = { id: 1, roleId: 1, role: 'Administrador' };

function createTestToken(user = DEFAULT_USER, expiresAt = Math.floor(Date.now() / 1000) + 3600) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ ...user, iat: Math.floor(Date.now() / 1000), exp: expiresAt })).toString('base64url');
  const content = `${header}.${payload}`;
  const signature = createHmac('sha256', TEST_SECRET).update(content).digest('base64url');
  return `${content}.${signature}`;
}

async function authenticatedFetch(input, init = {}, user = DEFAULT_USER) {
  const headers = new Headers(init.headers);
  if (!headers.has('Authorization')) headers.set('Authorization', `Bearer ${createTestToken(user)}`);
  return fetch(input, { ...init, headers });
}

module.exports = { authenticatedFetch, createTestToken };
