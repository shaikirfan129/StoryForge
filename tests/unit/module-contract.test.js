import test from 'node:test';
import assert from 'node:assert/strict';
import { assertUniqueModuleIds, validateModuleDescriptor } from '../../src/core/module-contract.js';

test('accepts a valid module descriptor', () => {
  assert.deepEqual(
    validateModuleDescriptor({ id: 'library', name: 'Library', version: '1.0.0' }),
    { valid: true, errors: [] },
  );
});

test('rejects missing descriptor fields and invalid ids', () => {
  const result = validateModuleDescriptor({ id: 'Bad ID', name: '', version: 1 });
  assert.equal(result.valid, false);
  assert.equal(result.errors.length, 3);
});

test('rejects duplicate module ids', () => {
  const modules = [
    { id: 'library', name: 'Library', version: '1.0.0' },
    { id: 'library', name: 'Duplicate Library', version: '1.0.0' },
  ];
  assert.throws(() => assertUniqueModuleIds(modules), /Duplicate module id: library/);
});

test('rejects malformed module descriptors in a registry', () => {
  assert.throws(
    () => assertUniqueModuleIds([{ id: 'library', name: 'Library' }]),
    /version/,
  );
});
