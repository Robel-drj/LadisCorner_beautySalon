// Ethiopian <-> European (Gregorian) calendar conversion.
// The backend/database always store the Gregorian ISO date (YYYY-MM-DD);
// Ethiopian dates are only a customer/owner-facing way to pick and read it.

export interface EthiopianDate { year: number; month: number; day: number; }

export const ETHIOPIAN_MONTHS: { amharic: string; name: string }[] = [
  { amharic: 'መስከረም', name: 'Meskerem' },
  { amharic: 'ጥቅምት', name: 'Tikimt' },
  { amharic: 'ኅዳር', name: 'Hidar' },
  { amharic: 'ታኅሣሥ', name: 'Tahsas' },
  { amharic: 'ጥር', name: 'Tir' },
  { amharic: 'የካቲት', name: 'Yekatit' },
  { amharic: 'መጋቢት', name: 'Megabit' },
  { amharic: 'ሚያዝያ', name: 'Miyazya' },
  { amharic: 'ግንቦት', name: 'Ginbot' },
  { amharic: 'ሰኔ', name: 'Sene' },
  { amharic: 'ሐምሌ', name: 'Hamle' },
  { amharic: 'ነሐሴ', name: 'Nehase' },
  { amharic: 'ጳጉሜን', name: 'Pagumen' },
];

/** Ethiopian leap year: Pagumen has 6 days instead of 5. */
export function isEthiopianLeapYear(year: number): boolean {
  return year % 4 === 3;
}

export function ethiopianDaysInMonth(year: number, month: number): number {
  if (month === 13) return isEthiopianLeapYear(year) ? 6 : 5;
  return 30;
}

export function isValidEthiopianDate(d: EthiopianDate): boolean {
  return Number.isInteger(d.year) && d.year > 0 &&
    d.month >= 1 && d.month <= 13 &&
    d.day >= 1 && d.day <= ethiopianDaysInMonth(d.year, d.month);
}

// Julian Day Number conversions. Ethiopian epoch (Meskerem 1, year 1)
// is JDN 1724221.
function gregorianToJdn(y: number, m: number, d: number): number {
  const a = Math.floor((14 - m) / 12);
  const y2 = y + 4800 - a;
  const m2 = m + 12 * a - 3;
  return d + Math.floor((153 * m2 + 2) / 5) + 365 * y2 +
    Math.floor(y2 / 4) - Math.floor(y2 / 100) + Math.floor(y2 / 400) - 32045;
}

function jdnToGregorian(jdn: number): { year: number; month: number; day: number } {
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor(146097 * b / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor(1461 * d / 4);
  const m = Math.floor((5 * e + 2) / 153);
  return {
    day: e - Math.floor((153 * m + 2) / 5) + 1,
    month: m + 3 - 12 * Math.floor(m / 10),
    year: 100 * b + d - 4800 + Math.floor(m / 10),
  };
}

function ethiopianToJdn(d: EthiopianDate): number {
  return 1724221 + (d.year - 1) * 365 + Math.floor(d.year / 4) +
    (d.month - 1) * 30 + d.day - 1;
}

function jdnToEthiopian(jdn: number): EthiopianDate {
  let year = Math.floor((jdn - 1724221) / 365.2425) + 1;
  while (ethiopianToJdn({ year, month: 1, day: 1 }) > jdn) year--;
  while (ethiopianToJdn({ year: year + 1, month: 1, day: 1 }) <= jdn) year++;
  const dayOfYear = jdn - ethiopianToJdn({ year, month: 1, day: 1 });
  return { year, month: Math.floor(dayOfYear / 30) + 1, day: (dayOfYear % 30) + 1 };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Gregorian ISO date (YYYY-MM-DD) -> Ethiopian date, or null if invalid. */
export function gregorianIsoToEthiopian(iso: string): EthiopianDate | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  if (!m) return null;
  return jdnToEthiopian(gregorianToJdn(Number(m[1]), Number(m[2]), Number(m[3])));
}

/** Ethiopian date -> Gregorian ISO date (YYYY-MM-DD), or '' if invalid. */
export function ethiopianToGregorianIso(d: EthiopianDate): string {
  if (!isValidEthiopianDate(d)) return '';
  const g = jdnToGregorian(ethiopianToJdn(d));
  return `${g.year}-${pad(g.month)}-${pad(g.day)}`;
}

/** e.g. "ታኅሣሥ 13, 2019 (Tahsas)" */
export function formatEthiopian(iso: string): string {
  const e = gregorianIsoToEthiopian(iso);
  if (!e) return iso ?? '';
  const month = ETHIOPIAN_MONTHS[e.month - 1];
  return `${month.amharic} ${e.day}, ${e.year} (${month.name})`;
}

/** e.g. "22 December 2026" */
export function formatEuropean(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  if (!m) return iso ?? '';
  const names = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  return `${Number(m[3])} ${names[Number(m[2]) - 1]} ${m[1]}`;
}

/** Both calendars, e.g. "ታኅሣሥ 13, 2019 (Tahsas) · 22 December 2026" */
export function formatBothCalendars(iso: string): string {
  if (!gregorianIsoToEthiopian(iso)) return iso ?? '';
  return `${formatEthiopian(iso)} · ${formatEuropean(iso)}`;
}

// Ethiopian time counting: the Ethiopian day starts at dawn, so
// Ethiopian o'clock = European 24h hour - 6 (wrapped to 1-12).
// e.g. 09:00 European = 3:00 ጠዋት, 12:00 = 6:00 ቀን,
// 13:00 = 7:00 ቀን, 18:00 = 12:00 ምሽት. Stored time stays European HH:MM.

function parseTime(t: string): { h: number; m: number } | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(t ?? '');
  if (!m) return null;
  return { h: Number(m[1]) % 24, m: Number(m[2]) };
}

/** e.g. "9:00 AM", "12:00 PM", "6:00 PM" */
export function formatEuropeanTime(t: string): string {
  const p = parseTime(t);
  if (!p) return t ?? '';
  const suffix = p.h < 12 ? 'AM' : 'PM';
  const hour = p.h % 12 === 0 ? 12 : p.h % 12;
  return `${hour}:${pad(p.m)} ${suffix}`;
}

/** e.g. "3:00 ጠዋት", "6:00 ቀን", "12:00 ምሽት", "6:00 ሌሊት" */
export function formatEthiopianTime(t: string): string {
  const p = parseTime(t);
  if (!p) return t ?? '';
  const ethHour = ((p.h - 7) % 12 + 12) % 12 + 1;
  const period = p.h >= 5 && p.h < 12 ? 'ጠዋት'
    : p.h >= 12 && p.h < 18 ? 'ቀን'
    : p.h >= 18 ? 'ምሽት' : 'ሌሊት';
  return `${ethHour}:${pad(p.m)} ${period}`;
}

/** e.g. "9:00 AM · 3:00 Ethiopian (ጠዋት)" */
export function formatBothTimes(t: string): string {
  if (!parseTime(t)) return t ?? '';
  const eth = formatEthiopianTime(t);
  const [clock, period] = eth.split(' ');
  return `${formatEuropeanTime(t)} · ${clock} Ethiopian (${period})`;
}
