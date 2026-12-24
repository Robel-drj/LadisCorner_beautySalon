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
