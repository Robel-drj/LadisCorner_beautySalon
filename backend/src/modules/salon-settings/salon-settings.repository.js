'use strict';

const { query } = require('../../config/db');
const { insertRow, updateRowById } = require('../../shared/dbHelpers');

const COLUMNS = `
  id, name, tagline, description, phone, email, telegram, instagram, tiktok,
  address, map_url AS "mapUrl", hero_title AS "heroTitle",
  hero_subtitle AS "heroSubtitle", hero_image_url AS "heroImageUrl",
  about_title AS "aboutTitle", about_text AS "aboutText", currency,
  open_time::text AS "openTime", close_time::text AS "closeTime",
  slot_minutes AS "slotMinutes", open_days AS "openDays", theme, content,
  updated_at AS "updatedAt"`;

const FIELD_MAP = {
  name: 'name', tagline: 'tagline', description: 'description', phone: 'phone',
  email: 'email', telegram: 'telegram', instagram: 'instagram', tiktok: 'tiktok',
  address: 'address', mapUrl: 'map_url', heroTitle: 'hero_title',
  heroSubtitle: 'hero_subtitle', heroImageUrl: 'hero_image_url',
  aboutTitle: 'about_title', aboutText: 'about_text', currency: 'currency',
  openTime: 'open_time', closeTime: 'close_time', slotMinutes: 'slot_minutes',
  openDays: 'open_days', theme: 'theme', content: 'content',
};

async function getSettingsRow(db = { query }) {
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM salon_settings WHERE id = 1`,
  );
  return rows[0] || null;
}

/** Settings live in a single row (id = 1); create it on first save. */
async function saveSettings(data) {
  const existing = await getSettingsRow();
  const payload = { ...data };
  if (payload.theme !== undefined) payload.theme = JSON.stringify(payload.theme);
  if (payload.content !== undefined) payload.content = JSON.stringify(payload.content);
  if (existing) {
    return updateRowById({ query }, 'salon_settings', 1, FIELD_MAP, payload, COLUMNS);
  }
  return insertRow({ query }, 'salon_settings', { id: 'id', ...FIELD_MAP },
    { id: 1, ...payload }, COLUMNS);
}

module.exports = { getSettingsRow, saveSettings };
