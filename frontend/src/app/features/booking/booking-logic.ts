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
