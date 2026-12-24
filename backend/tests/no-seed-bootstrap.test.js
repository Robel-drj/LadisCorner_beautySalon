'use strict';

/** No-seed production behaviour: minimal bootstrap + blank defaults. */
process.env.NODE_ENV = 'test';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ensureMinimalBootstrap } = require('../src/scripts/bootstrap');
const {
  DEFAULT_SETTINGS, DEFAULT_CONTENT,
} = require('../src/modules/salon-settings/salon-settings.defaults');
const { mergeContent, serialize } = require('../src/modules/salon-settings/salon-settings.service');

function fakeDb({ settingsExists = false, ownerExists = false } = {}) {
  const calls = [];
  return {
    calls,
    query: async (sql, params) => {
      calls.push({ sql, params });
      if (/INSERT INTO salon_settings/.test(sql)) {
        return { rows: settingsExists ? [] : [{ id: 1 }] };
      }
      if (/SELECT id FROM owners/.test(sql)) {
        return { rows: ownerExists ? [{ id: 1 }] : [] };
      }
      if (/INSERT INTO owners/.test(sql)) return { rows: [{ id: 1 }] };
      throw new Error(`unexpected SQL: ${sql}`);
    },
  };
}

const owner = {
  username: 'owner', email: null, name: 'Hilina Beauty Salon and Spa',
  password: 'test-password',
};
const hash = async () => 'hashed';

test('fresh bootstrap creates only blank settings and the owner', async () => {
  const db = fakeDb();
  const result = await ensureMinimalBootstrap(db, owner, hash);
  assert.deepEqual(result, { settingsCreated: true, ownerCreated: true });
  const sql = db.calls.map((c) => c.sql).join('\n');
  assert.doesNotMatch(sql, /INSERT INTO (services|workers|branches|gallery_items|reviews|faqs)/);
  const ownerInsert = db.calls.find((c) => /INSERT INTO owners/.test(c.sql));
  assert.equal(ownerInsert.params[3], 'hashed');
});

test('existing owner/settings are left untouched (no password reset)', async () => {
  const db = fakeDb({ settingsExists: true, ownerExists: true });
  const result = await ensureMinimalBootstrap(db, owner, hash);
  assert.deepEqual(result, { settingsCreated: false, ownerCreated: false });
  assert.equal(db.calls.some((c) => /INSERT INTO owners/.test(c.sql)), false);
  assert.equal(db.calls.some((c) => /UPDATE/.test(c.sql)), false);
});

test('fresh bootstrap without OWNER_PASSWORD fails before creating owner', async () => {
  const db = fakeDb();
  await assert.rejects(
    ensureMinimalBootstrap(db, { ...owner, password: null }, hash),
    /OWNER_PASSWORD is not set/,
  );
});

test('defaults carry no demo facts, pictures, stats or FAQs', () => {
  assert.equal(DEFAULT_SETTINGS.name, 'Hilina Beauty Salon and Spa');
  assert.equal(DEFAULT_SETTINGS.tagline, '');
  assert.equal(DEFAULT_SETTINGS.phone, '');
  assert.equal(DEFAULT_SETTINGS.address, '');
  assert.equal(DEFAULT_SETTINGS.heroImageUrl, '');
  const text = JSON.stringify(DEFAULT_CONTENT);
  assert.doesNotMatch(text, /Bole|Ladies Corner|assets\/photos|8,500|600\+|Demo/);
  assert.deepEqual(DEFAULT_CONTENT.faqs, []);
  assert.ok(DEFAULT_CONTENT.heroStats.every((s) => s.value === '' && s.label === ''));
  assert.ok(DEFAULT_CONTENT.doors.every((d) => d.text === '' && d.imageUrl === ''));
});

test('saved owner content displays exactly; empty FAQ list is respected', () => {
  const saved = {
    heroTitle: 'Owner title', heroText: 'Owner words',
    doors: [
      { name: 'Hair', text: 'Real', imageUrl: 'https://example.com/a.jpg' },
      { name: 'Makeup', text: '', imageUrl: '' },
      { name: 'Nails', text: '', imageUrl: '' },
    ],
    faqs: [],
  };
  const merged = mergeContent(saved);
  assert.equal(merged.heroTitle, 'Owner title');
  assert.equal(merged.heroText, 'Owner words');
  assert.equal(merged.doors[0].imageUrl, 'https://example.com/a.jpg');
  assert.deepEqual(merged.faqs, []);
  // Structural labels still fill gaps.
  assert.equal(merged.navServices, 'Services');
});

test('serialize with no settings row is blank, not demo', () => {
  const settings = serialize(null);
  assert.equal(settings.name, 'Hilina Beauty Salon and Spa');
  assert.equal(settings.phone, '');
  assert.equal(settings.content.heroText, '');
  assert.equal(settings.content.footerText, '');
});
