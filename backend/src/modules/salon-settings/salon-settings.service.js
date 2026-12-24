'use strict';

const { normalizeTime, bookingStepMinutes } = require('../../shared/time');
const { DEFAULT_SETTINGS, DEFAULT_THEME, DEFAULT_CONTENT } = require('./salon-settings.defaults');
const repository = require('./salon-settings.repository');

function mergeContent(saved) {
  const base = JSON.parse(JSON.stringify(DEFAULT_CONTENT));
  if (!saved || typeof saved !== 'object') return base;
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined || value === null) continue;
    base[key] = value;
  }
  if (!Array.isArray(base.doors) || base.doors.length !== 3) base.doors = DEFAULT_CONTENT.doors;
  if (!Array.isArray(base.heroStats) || base.heroStats.length !== 3) base.heroStats = DEFAULT_CONTENT.heroStats;
  if (!Array.isArray(base.faqs)) base.faqs = [];
  return base;
}

function serialize(row) {
  if (!row) return { ...DEFAULT_SETTINGS, content: mergeContent(null) };
  return {
    ...DEFAULT_SETTINGS,
    ...row,
    id: String(row.id),
    openTime: normalizeTime(row.openTime),
    closeTime: normalizeTime(row.closeTime),
    // Booking starts are every 30 minutes; a smaller owner step is kept.
    slotMinutes: bookingStepMinutes(row.slotMinutes),
    theme: { ...DEFAULT_THEME, ...(row.theme || {}) },
    content: mergeContent(row.content),
  };
}

async function getSettings() {
  return serialize(await repository.getSettingsRow());
}

async function updateSettings(data) {
  const { theme, content, ...settings } = data;
  const payload = { ...settings };
  if (payload.slotMinutes !== undefined) {
    payload.slotMinutes = bookingStepMinutes(payload.slotMinutes);
  }
  if (theme !== undefined || content !== undefined) {
    const current = await getSettings();
    if (theme !== undefined) payload.theme = { ...current.theme, ...theme };
    if (content !== undefined) {
      payload.content = mergeContent({ ...current.content, ...content });
    }
  }
  return serialize(await repository.saveSettings(payload));
}

async function getTheme() {
  const settings = await getSettings();
  return settings.theme;
}

async function updateTheme(theme) {
  const settings = await updateSettings({ theme });
  return settings.theme;
}

module.exports = { getSettings, updateSettings, getTheme, updateTheme, serialize, mergeContent };
