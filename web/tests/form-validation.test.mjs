import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  textIssue,
  integerIssue,
  moneyIssue,
  nonFutureDateIssue,
  formIssues,
} from '../src/app/shared/form-validation.ts';

test('selecciones N:N: cero y fracciones no son IDs válidos', () => {
  for (const value of [0, -1, 1.5, NaN]) assert.ok(integerIssue(value, 1, 2147483647));
  assert.equal(integerIssue(7, 1, 2147483647), undefined);
});
test('stocks admiten cero; entrega exige días enteros mayores que cero', () => {
  assert.equal(integerIssue(0, 0, 4294967295), undefined);
  for (const value of [0, 0.5, -1, 65536]) assert.ok(integerIssue(value, 1, 65535));
  assert.equal(integerIssue(2, 1, 65535), undefined);
});
test('tarifa y precio rechazan cero, exceso de decimales y desbordamiento', () => {
  for (const value of [0, -2, 1.001, Infinity, NaN, 100000000])
    assert.ok(moneyIssue(value, 99999999.99));
  for (const value of [0.01, 12000, 99999999.99])
    assert.equal(moneyIssue(value, 99999999.99), undefined);
});
test('texto obligatorio no acepta espacios; descripción opcional sí admite vacío', () => {
  assert.ok(textIssue('   ', 1, 255));
  assert.equal(textIssue('  Mecánica  ', 2, 100), undefined);
  assert.ok(textIssue('a'.repeat(256), 1, 255));
  assert.equal(textIssue('', 0, 255, true), undefined);
});
test('certificación valida calendario y fecha local, no el día UTC siguiente', () => {
  const today = new Date(2026, 10, 13, 23, 30);
  assert.equal(nonFutureDateIssue('2026-11-13', today), undefined);
  for (const value of ['', '2026-11-14', '2026-02-30', '2026-02-29', '2026-01-01T00:00:00Z'])
    assert.ok(nonFutureDateIssue(value, today));
  assert.equal(nonFutureDateIssue('2024-02-29', today), undefined);
});
test('resumen muestra solo los campos inválidos y su mensaje', () => {
  assert.deepEqual(
    formIssues([
      {
        label: 'Precio',
        state: { invalid: () => true, errors: () => [{ message: 'Mayor que cero' }] },
      },
      { label: 'Proveedor', state: { invalid: () => false, errors: () => [] } },
    ]),
    [{ label: 'Precio', message: 'Mayor que cero' }],
  );
});
