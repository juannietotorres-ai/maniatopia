import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from './huespedes.test.mjs';

function database() {
  const ids = new Set();
  return {
    prepare(sql) {
      return {
        first: async () => ({ total: ids.size }),
        bind(id) {
          return {
            run: async () => {
              if (sql.startsWith('INSERT')) ids.add(id);
              else if (sql.startsWith('DELETE')) ids.delete(id);
              else throw new Error('Consulta inesperada');
            }
          };
        }
      };
    }
  };
}

function request(method, body) {
  return new Request('https://example.test/api/huespedes-web', {
    method,
    headers: body ? { 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.1' } : {},
    body: body && JSON.stringify(body)
  });
}

test('registra una vez cada identificador y permite retirarlo', async () => {
  const env = { DB: database(), LIMITADOR: { limit: async () => ({ success: true }) } };
  const id = 'a'.repeat(64);
  assert.equal((await worker.fetch(request('POST', { id }), env)).status, 200);
  assert.equal((await worker.fetch(request('POST', { id }), env)).status, 200);
  assert.equal((await (await worker.fetch(request('GET'), env)).json()).total, 1);
  assert.equal((await worker.fetch(request('DELETE', { id }), env)).status, 200);
  assert.equal((await (await worker.fetch(request('GET'), env)).json()).total, 0);
});

test('rechaza identificadores y métodos no válidos', async () => {
  const env = { DB: database(), LIMITADOR: { limit: async () => ({ success: true }) } };
  assert.equal((await worker.fetch(request('POST', { id: 'incorrecto' }), env)).status, 400);
  assert.equal((await worker.fetch(request('PUT'), env)).status, 405);
  assert.equal((await (await worker.fetch(request('GET'), env)).json()).total, 0);
});

test('limita las escrituras', async () => {
  const id = 'a'.repeat(64);
  const env = { DB: database(), LIMITADOR: { limit: async () => ({ success: false }) } };
  assert.equal((await worker.fetch(request('POST', { id }), env)).status, 429);
  assert.equal((await (await worker.fetch(request('GET'), env)).json()).total, 0);
});
