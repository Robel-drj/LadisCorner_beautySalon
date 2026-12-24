/**
 * Pure booking rules shared by the booking form and its regression
 * tests. These MUST mirror the backend availability rules
 * (backend/src/modules/bookings/availability.service.js):
 *
 * - A worker linked to specific services (serviceIds) can do those
 *   services; otherwise her specialties decide; a worker with neither
 *   links nor specialties can do everything.
 * - Workers have no saved working-days/hours fields in the database
 *   today, so missing/empty days means "works every salon open day"
 *   and missing start/end means "works the salon hours that day".
 *   (Treating empty days as "works no day" once disabled every
 *   booking time on the live site.)
 */
export interface WorkerCapability {
  specialties?: string[] | null;
  serviceIds?: (string | number)[] | null;
}

export interface WorkerSchedule extends WorkerCapability {
  days?: number[] | null;
  startTime?: string | null;
  endTime?: string | null;
}

export function canWorkerDoService(
  worker: WorkerCapability,
  service: { id: string; category: string } | null | undefined,
): boolean {
  if (!service) return true;
  const linked = (worker.serviceIds ?? []).map(String);
  if (linked.includes(String(service.id))) return true;
  const specialties = worker.specialties ?? [];
  if (specialties.length > 0) return specialties.includes(service.category);
  return linked.length === 0;
}

function mins(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
}

/** Can this worker take a booking starting at `time` on weekday `day`
 * (0=Sunday) lasting `durationMin`, when the salon is open
 * `salonOpen`–`salonClose` that day? Explicit worker days/hours win;
 * missing ones follow the salon. */
export function workerAvailableForSlot(
  worker: WorkerSchedule,
  slot: { day: number; time: string; durationMin: number; salonOpen: string; salonClose: string },
): boolean {
  const days = worker.days ?? [];
  if (days.length > 0 && !days.includes(slot.day)) return false;
  const start = worker.startTime || slot.salonOpen;
  const end = worker.endTime || slot.salonClose;
  return mins(slot.time) >= mins(start)
    && mins(slot.time) + slot.durationMin <= mins(end);
}

export interface PricedService {
  id: string;
  name?: string;
  category: string;
  price: number;
  durationMin: number;
}

/** Worker must be capable of every selected service/package, not just one. */
export function canWorkerDoAllServices(
  worker: WorkerCapability,
  services: { id: string; category: string }[],
): boolean {
  return services.every((service) => canWorkerDoService(worker, service));
}

/**
 * Main service for a combined booking: the selected item that takes the
 * longest time. Ties go to the higher price, then the first selected.
 */
export function mainService<T extends PricedService>(services: T[]): T | null {
  let main: T | null = null;
  for (const service of services) {
    if (!main
      || Number(service.durationMin || 0) > Number(main.durationMin || 0)
      || (Number(service.durationMin || 0) === Number(main.durationMin || 0)
        && Number(service.price || 0) > Number(main.price || 0))) {
      main = service;
    }
  }
  return main;
}

export interface EligibleWorkers<W, S extends PricedService> {
  workers: W[];
  mainService: S | null;
  /** True when nobody can do everything, so the longest service decides. */
  fallback: boolean;
}

/**
 * Workers who may take a combined booking. Prefer a worker who can do
 * ALL selected services. If nobody can, do not block the customer:
 * the main worker is chosen by the longest selected service and the
 * salon arranges the shorter services. Single-service bookings keep
 * the original rule exactly.
 */
export function eligibleWorkers<W extends WorkerCapability, S extends PricedService>(
  workers: W[],
  services: S[],
): EligibleWorkers<W, S> {
  const main = mainService(services);
  if (services.length <= 1) {
    return {
      workers: workers.filter((w) => canWorkerDoAllServices(w, services)),
      mainService: main,
      fallback: false,
    };
  }
  const allCapable = workers.filter((w) => canWorkerDoAllServices(w, services));
  if (allCapable.length) {
    return { workers: allCapable, mainService: main, fallback: false };
  }
  return {
    workers: main ? workers.filter((w) => canWorkerDoService(w, main)) : [],
    mainService: main,
    fallback: true,
  };
}

/** Combined customer-facing total for one or more selected services/packages. */
export function selectedServiceTotals(services: PricedService[]): {
  totalPrice: number; durationMin: number; label: string;
} {
  return {
    totalPrice: services.reduce((sum, s) => sum + Number(s.price || 0), 0),
    durationMin: services.reduce((sum, s) => sum + Number(s.durationMin || 0), 0),
    label: services.map((s) => s.name || 'Service').join(' + '),
  };
}

export function formatDuration(durationMin: number): string {
  const hours = Math.floor(durationMin / 60);
  const minutes = durationMin % 60;
  if (!hours) return `${minutes} min`;
  if (!minutes) return hours === 1 ? '1 hour' : `${hours} hours`;
  return `${hours}h ${minutes}m`;
}


/** Booking starts are every 30 minutes; a smaller owner step is kept,
 * a larger legacy setting (60) is capped at 30. Mirrors backend. */
export function bookingStepMinutes(slotMinutes?: number | null): number {
  const value = Number(slotMinutes);
  if (!Number.isFinite(value) || value <= 0) return 30;
  return Math.max(5, Math.min(30, Math.round(value)));
}

function timeText(minutes: number): string {
  const clamped = Math.max(0, Math.min(minutes, 24 * 60 - 1));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:`
    + String(clamped % 60).padStart(2, '0');
}

export interface BookingWindow {
  time: string; durationMin: number; endTime: string; finishTime: string;
  nextAvailableTime: string; slotMinutes: number;
}

/**
 * Exact finish and next bookable start. Example: Ethiopian 5:30
 * (stored 11:30) + 2h45 finishes Ethiopian 8:15 (14:15); the next
 * booking for that worker can start Ethiopian 8:30 (14:30).
 */
export function bookingWindow(input: {
  time: string; durationMin: number; slotMinutes?: number | null;
  openTime?: string;
}): BookingWindow {
  const step = bookingStepMinutes(input.slotMinutes);
  const start = mins(input.time);
  const duration = Math.max(0, Number(input.durationMin) || 0);
  const finish = start + duration;
  const anchor = input.openTime ? mins(input.openTime) : 0;
  const next = anchor + Math.ceil((finish - anchor) / step) * step;
  return {
    time: timeText(start), durationMin: duration,
    endTime: timeText(finish), finishTime: timeText(finish),
    nextAvailableTime: timeText(next), slotMinutes: step,
  };
}

/** Start times on the booking-step grid anchored at opening time. */
export function bookingStartTimes(
  openTime: string, closeTime: string, slotMinutes?: number | null,
): string[] {
  const step = bookingStepMinutes(slotMinutes);
  const out: string[] = [];
  for (let t = mins(openTime); t < mins(closeTime); t += step) {
    out.push(timeText(t));
  }
  return out;
}

/** Same-day expiry: 5:00 open until 5:30, 5:30 open until 6:00. */
export function isBookingSlotExpired(
  date: string, time: string, today: string, nowMinutes: number,
  slotMinutes?: number | null,
): boolean {
  if (date < today) return true;
  if (date > today) return false;
  return mins(time) + bookingStepMinutes(slotMinutes) <= nowMinutes;
}

/** [start, finish) overlap; touching edges are free. */
export function timeRangesOverlap(
  aStart: string, aEnd: string, bStart: string, bEnd: string,
): boolean {
  return mins(aStart) < mins(bEnd) && mins(bStart) < mins(aEnd);
}

/**
 * Last start that still finishes by closing, rounded DOWN to the
 * booking-step grid anchored at opening. Example: 08:00-20:00 salon,
 * 2h45 selected, 30-min starts -> last start 17:00 (11:00 Ethiopian);
 * Ethiopian 11:30 onwards would finish after 2:00 evening closing.
 * Returns null when the selection cannot fit in the open hours at all.
 */
export function lastBookingStart(input: {
  openTime: string; closeTime: string; durationMin: number;
  slotMinutes?: number | null;
}): string | null {
  const step = bookingStepMinutes(input.slotMinutes);
  const open = mins(input.openTime);
  const latest = mins(input.closeTime) - Math.max(0, Number(input.durationMin) || 0);
  if (latest < open) return null;
  return timeText(open + Math.floor((latest - open) / step) * step);
}
