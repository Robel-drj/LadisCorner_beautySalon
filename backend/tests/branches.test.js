'use strict';

/**
 * Branch tests that need no database: validation schemas, serializers,
 * branch resolution with a fake DB client, the migration/seed SQL, and
 * HTTP auth/validation responses that happen before any SQL runs.
 */
process.env.NODE_ENV = 'test';

const fs = require('fs');
const path = require('path');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const env = require('../src/config/env');
const { pool } = require('../src/config/db');
const {
  createBranchSchema, updateBranchSchema,
} = require('../src/modules/branches/branches.validation');
const branchesRepository = require('../src/modules/branches/branches.repository');
const workersRepository = require('../src/modules/workers/workers.repository');
const bookingsRepository = require('../src/modules/bookings/bookings.repository');
const { resolveBookingBranch } = require('../src/modules/bookings/bookings.service');
const {
  createBookingSchema, listBookingsQuerySchema, availabilityQuerySchema,
} = require('../src/modules/bookings/bookings.validation');
const {
  createWorkerSchema, updateWorkerSchema,
} = require('../src/modules/workers/workers.validation');

const databaseDir = path.join(__dirname, '..', '..', 'database');

test('branch create schema applies defaults and keeps camelCase fields', () => {
  const parsed = createBranchSchema.parse({
    name: 'Branch 1', location: 'Wesen, around Kota Zero',
  });
  assert.equal(parsed.name, 'Branch 1');
  assert.equal(parsed.location, 'Wesen, around Kota Zero');
  assert.equal(parsed.phone, '');
  assert.equal(parsed.hours, '');
  assert.equal(parsed.mapUrl, '');
  assert.equal(parsed.mapQuery, '');
  assert.equal(parsed.sortOrder, 0);
  // isActive has no schema default; the service defaults new branches on.
  assert.equal(parsed.isActive, undefined);
});

test('branch schema validates mapUrl and requires a name', () => {
  assert.equal(createBranchSchema.safeParse({ location: 'x' }).success, false);
  assert.equal(createBranchSchema.safeParse({
    name: 'Branch 2', mapUrl: 'javascript:alert(1)',
  }).success, false);
  assert.equal(createBranchSchema.safeParse({
    name: 'Branch 2', mapUrl: 'https://maps.google.com/?q=Wesen',
    isActive: false, sortOrder: '2',
  }).success, true);
  assert.equal(updateBranchSchema.safeParse({ isActive: false }).success, true);
  assert.equal(updateBranchSchema.safeParse({}).success, false);
});

test('branch serializer sends string id and boolean isActive', () => {
  const branch = branchesRepository.serialize({
    id: 1, name: 'Branch 1', location: 'Wesen, around Kota Zero', phone: '',
    hours: '', mapUrl: '', mapQuery: 'Wesen', isActive: true, sortOrder: 1,
  });
  assert.equal(branch.id, '1');
  assert.equal(branch.isActive, true);
  assert.equal(branch.mapQuery, 'Wesen');
});

test('worker serializer includes branchId and branchName', () => {
  const worker = workersRepository.serialize({
    id: 3, name: 'Selam', rating: 5, specialties: ['Makeup'], serviceIds: [],
    branchId: 2, branchName: 'Branch 2', ratingAverage: 0, ratingCount: 0,
  });
  assert.equal(worker.branchId, '2');
  assert.equal(worker.branchName, 'Branch 2');
});

test('booking serializer includes branchId and branchName', () => {
  const booking = bookingsRepository.serialize({
    id: 9, serviceId: 1, workerId: 3, branchId: 1, branchName: 'Branch 1',
    date: '2026-12-24', time: '10:00:00', endTime: '11:00:00', totalPrice: '800',
  });
  assert.equal(booking.branchId, '1');
  assert.equal(booking.branchName, 'Branch 1');
});

test('worker schemas accept an optional branchId', () => {
  const base = { name: 'Hanna', role: 'Nails' };
  assert.equal(createWorkerSchema.parse(base).branchId, undefined);
  assert.equal(createWorkerSchema.parse({ ...base, branchId: '2' }).branchId, 2);
  assert.equal(createWorkerSchema.parse({ ...base, branchId: null }).branchId, null);
  assert.equal(createWorkerSchema.safeParse({ ...base, branchId: 0 }).success, false);
  assert.equal(updateWorkerSchema.parse({ branchId: 2 }).branchId, 2);
});

test('booking schemas accept branchId on create, list filter and availability', () => {
  const parsed = createBookingSchema.parse({
    serviceId: 1, workerId: 3, branchId: '2', date: '2026-12-24', time: '10:00',
    customerName: 'Bethel A.', phone: '0911234567',
  });
  assert.equal(parsed.branchId, 2);
  const derived = createBookingSchema.parse({
    serviceId: 1, workerId: 3, date: '2026-12-24', time: '10:00',
    customerName: 'Bethel A.', phone: '0911234567',
  });
  assert.equal(derived.branchId, undefined);
  assert.equal(listBookingsQuerySchema.parse({ branchId: '1' }).branchId, 1);
  assert.equal(availabilityQuerySchema.parse({
    date: '2026-12-24', branchId: '2',
  }).branchId, 2);
  assert.equal(listBookingsQuerySchema.safeParse({ branchId: 'x' }).success, false);
});

/** Fake transaction client answering branch lookups from a fixed table. */
function fakeClient(branches) {
  return {
    query: async (sql, params) => {
      const branch = branches[params[0]];
      return { rows: branch ? [branch] : [] };
    },
  };
}

const branchRow = (id, isActive = true) => ({
  id, name: `Branch ${id}`, location: '', phone: '', hours: '',
  mapUrl: '', mapQuery: '', isActive, sortOrder: id,
});

test('booking branch is derived from the worker when none is sent', async () => {
  const client = fakeClient({ 1: branchRow(1), 2: branchRow(2) });
  const branch = await resolveBookingBranch(client, { name: 'Selam', branchId: 2 }, null);
  assert.equal(branch.id, '2');
});

test('booking branch must match the worker branch', async () => {
  const client = fakeClient({ 1: branchRow(1), 2: branchRow(2) });
  await assert.rejects(
    resolveBookingBranch(client, { name: 'Selam', branchId: 2 }, 1),
    /does not work at Branch 1/,
  );
});

test('booking branch must exist and be active', async () => {
  const client = fakeClient({ 1: branchRow(1, false) });
  await assert.rejects(
    resolveBookingBranch(client, { name: 'Selam', branchId: 1 }, null),
    /not available/,
  );
  await assert.rejects(
    resolveBookingBranch(client, { name: 'Selam', branchId: 9 }, 9),
    /does not exist/,
  );
});

test('migration 005 creates branches and backfills workers/bookings', () => {
  const sql = fs.readFileSync(
    path.join(databaseDir, 'migrations', '005_branches.sql'), 'utf8',
  );
  assert.match(sql, /CREATE TABLE IF NOT EXISTS branches/);
  assert.match(sql, /'Branch 1', 'Wesen, around Kota Zero'/);
  assert.match(sql, /'Branch 2', 'Location to be added'/);
  assert.match(sql, /WHERE NOT EXISTS \(SELECT 1 FROM branches\)/);
  assert.match(sql, /ALTER TABLE workers\s+ADD COLUMN IF NOT EXISTS branch_id/);
  assert.match(sql, /ALTER TABLE bookings ADD COLUMN IF NOT EXISTS branch_id/);
  assert.match(sql, /UPDATE workers[\s\S]*?WHERE branch_id IS NULL/);
  assert.match(sql, /UPDATE bookings[\s\S]*?WHERE branch_id IS NULL/);
  assert.match(sql, /workers_branch_id_fk/);
  assert.match(sql, /bookings_branch_id_fk/);
  assert.match(sql, /ON DELETE RESTRICT/);
});

test('seed adds starter branches only if none exist (no overwrite)', () => {
  const sql = fs.readFileSync(
    path.join(databaseDir, 'seeds', '001_demo_content.sql'), 'utf8',
  );
  assert.match(sql, /to_regclass\('branches'\)/);
  assert.match(sql, /'Branch 1', 'Wesen, around Kota Zero'/);
  assert.match(sql, /WHERE NOT EXISTS \(SELECT 1 FROM branches\)/);
});

// ---- HTTP: auth + validation happen before any SQL -----------------------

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

test('owner branches require a JWT', async () => {
  for (const [method, route] of [
    ['GET', '/api/owner/branches'],
    ['POST', '/api/owner/branches'],
    ['PATCH', '/api/owner/branches/1'],
    ['DELETE', '/api/owner/branches/1'],
  ]) {
    // eslint-disable-next-line no-await-in-loop
    const res = await fetch(`${baseUrl}${route}`, { method });
    assert.equal(res.status, 401, `${method} ${route}`);
  }
});

test('owner branch validation rejects a missing name before touching the DB', async () => {
  const token = jwt.sign(
    { sub: 1, username: 'owner', role: 'owner' }, env.jwtSecret,
  );
  const res = await fetch(`${baseUrl}/api/owner/branches`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ location: 'Wesen, around Kota Zero' }),
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error.code, 'BAD_REQUEST');
});
