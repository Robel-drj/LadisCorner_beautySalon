'use strict';

/** Pure date/time helpers. Dates are 'YYYY-MM-DD', times are 'HH:MM' (24h). */

/** Booking past/grace decisions always use salon time, never server-local time. */
const SALON_TIMEZONE = 'Africa/Addis_Ababa';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function isValidTime(value) {
  return typeof value === 'string' && TIME_RE.test(value);
}

/** Normalise a DATE value (string or Date) to 'YYYY-MM-DD'. */
function normalizeDate(value) {
  if (!value) return value;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

/** Normalise 'HH:MM:SS' (from Postgres TIME) or 'H:MM' to 'HH:MM'. */
function normalizeTime(value) {
  if (!value) return value;
  const [h, m] = String(value).split(':');
  return `${String(Number(h)).padStart(2, '0')}:${String(Number(m || 0)).padStart(2, '0')}`;
}

function timeToMinutes(time) {
  const [h, m] = normalizeTime(time).split(':').map(Number);
  return h * 60 + m;
}

function minutesToTime(minutes) {
  const clamped = Math.max(0, Math.min(minutes, 24 * 60 - 1));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

function addMinutes(time, minutes) {
  return minutesToTime(timeToMinutes(time) + minutes);
}

/** 0 = Sunday .. 6 = Saturday, matching the frontend's openDays. */
function dayOfWeek(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** True when [aStart,aEnd) overlaps [bStart,bEnd). Touching edges do not overlap. */
function overlaps(aStart, aEnd, bStart, bEnd) {
  return timeToMinutes(aStart) < timeToMinutes(bEnd)
    && timeToMinutes(bStart) < timeToMinutes(aEnd);
}

/**
 * Generate bookable start times between open and close.
 * A slot is offered only if start + duration fits before closing.
 */
function generateSlots({ openTime, closeTime, slotMinutes, durationMin }) {
  const step = Math.max(5, slotMinutes || 60);
  const duration = Math.max(5, durationMin || step);
  const slots = [];
  for (let start = timeToMinutes(openTime); start + duration <= timeToMinutes(closeTime); start += step) {
    slots.push({ time: minutesToTime(start), endTime: minutesToTime(start + duration) });
  }
  return slots;
}

/** Today's date ('YYYY-MM-DD') in the salon timezone. */
function todayInTimezone(timeZone, now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}

/**
 * A same-day slot stays bookable through its whole hour.
 * It expires when salon time reaches slot + 60 minutes:
 * e.g. a 13:00 slot (7:00 Ethiopian) is open at 13:17, 13:45 and 13:59,
 * and expired at 14:00 (8:00 Ethiopian).
 */
const BOOKING_GRACE_MINUTES = 60;

function isBookingSlotExpired(date, time, today, nowMinutes) {
  if (date < today) return true;
  if (date > today) return false;
  return timeToMinutes(time) + BOOKING_GRACE_MINUTES <= nowMinutes;
}

/** Current time as minutes after midnight in the salon timezone. */
function nowMinutesInTimezone(timeZone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === 'hour').value) % 24;
  const minute = Number(parts.find((p) => p.type === 'minute').value);
  return hour * 60 + minute;
}

module.exports = {
  isValidDate, isValidTime, normalizeDate, normalizeTime, timeToMinutes, minutesToTime,
  addMinutes, dayOfWeek, overlaps, generateSlots, todayInTimezone, nowMinutesInTimezone,
  SALON_TIMEZONE, BOOKING_GRACE_MINUTES, isBookingSlotExpired,
};
