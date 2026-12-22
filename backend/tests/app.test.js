'use strict';

/**
 * HTTP tests that need no database: health, 404s, auth guard and
 * validation failures all respond before any SQL runs.
 */
process.env.NODE_ENV = 'test';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const { pool } = require('../src/config/db');

let server;
let baseUrl;

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await pool.end().catch(() => undefined);
});

test('GET /api/health returns ok', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: 'ok' });
});

test('unknown route returns a JSON 404', async () => {
  const res = await fetch(`${baseUrl}/api/does-not-exist`);
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.equal(body.error.code, 'NOT_FOUND');
});

test('owner routes require a JWT', async () => {
  const res = await fetch(`${baseUrl}/api/owner/bookings`);
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.equal(body.error.code, 'UNAUTHORIZED');
});

test('owner routes reject a malformed JWT', async () => {
  const res = await fetch(`${baseUrl}/api/owner/services`, {
    headers: { Authorization: 'Bearer not-a-real-token' },
  });
  assert.equal(res.status, 401);
});

test('login validation rejects an empty body', async () => {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error.code, 'BAD_REQUEST');
  assert.ok(Array.isArray(body.error.details));
});

test('booking validation rejects an impossible date before touching the DB', async () => {
  const res = await fetch(`${baseUrl}/api/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      serviceId: 1, workerId: 'any', date: '2026-02-30', time: '10:00',
      customerName: 'Bethel A.', phone: '0911234567',
    }),
  });
  assert.equal(res.status, 400);
});

test('availability validation requires a date', async () => {
  const res = await fetch(`${baseUrl}/api/availability`);
  assert.equal(res.status, 400);
});

test('security headers are present', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-powered-by'), null);
});

test('owner worker ratings require a JWT', async () => {
  const res = await fetch(`${baseUrl}/api/owner/worker-ratings`);
  assert.equal(res.status, 401);
});

test('worker rating validation rejects bad stars before touching the DB', async () => {
  const res = await fetch(`${baseUrl}/api/worker-ratings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: 'LUL-ABC123', phone: '0911234567', stars: 9 }),
  });
  assert.equal(res.status, 400);
});
