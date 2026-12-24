'use strict';

const { badRequest } = require('../../shared/errors');
const {
  dayOfWeek, generateSlots, overlaps, bookingStepMinutes,
  todayInTimezone, nowMinutesInTimezone, isBookingSlotExpired, SALON_TIMEZONE,
} = require('../../shared/time');
const settingsService = require('../salon-settings/salon-settings.service');
const servicesRepository = require('../services/services.repository');
const workersRepository = require('../workers/workers.repository');
const branchesService = require('../branches/branches.service');
const repository = require('./bookings.repository');

/** Pure capability check using a worker row that already has serviceIds. */
function canWorkerDoService(worker, service) {
  if (!service) return true;
  const linked = (worker.serviceIds || []).map(String);
  if (linked.includes(String(service.id))) return true;
  if (worker.specialties && worker.specialties.length > 0) {
    return worker.specialties.includes(service.category);
  }
  return linked.length === 0;
}

/**
 * Slots for one date. A slot is available when at least one capable worker
 * has no overlapping held booking (pending/confirmed/finished) and no
 * overlapping blocked slot, and the start's 30-minute window has not ended.
 */
const PACKAGE_CATEGORIES = ['Bridal & Packages', 'Bridal'];
const isPackageService = (service) => PACKAGE_CATEGORIES.includes(service?.category);

function selectedServiceIds({ serviceId, serviceIds } = {}) {
  const ids = serviceIds?.length ? serviceIds : (serviceId ? [serviceId] : []);
  return [...new Set(ids.map(Number))];
}

async function resolveSelectedServices(ids, { owner = false, client } = {}) {
  if (!ids.length) throw badRequest('Please choose at least one service or package.');
  if (new Set(ids).size !== ids.length) {
    throw badRequest('The same service cannot be selected twice.');
  }
  const services = [];
  for (const id of ids) {
    // eslint-disable-next-line no-await-in-loop
    const service = await servicesRepository.getServiceById(id, client);
    if (!service) throw badRequest('Selected service does not exist.');
    if (!service.active && !owner) throw badRequest('Selected service is not available.');
    services.push(service);
  }
  // Any active services/packages may be combined across categories.
  return services;
}

/**
 * Main service for a combined booking: longest duration wins; ties go
 * to higher price, then first selected.
 */
function mainService(services) {
  let main = null;
  for (const service of services || []) {
    if (!main
      || Number(service.durationMin || 0) > Number(main.durationMin || 0)
      || (Number(service.durationMin || 0) === Number(main.durationMin || 0)
        && Number(service.price || 0) > Number(main.price || 0))) {
      main = service;
    }
  }
  return main;
}

/**
 * Prefer workers who can do ALL selected services. If nobody can, the
 * main worker is chosen by the longest selected service instead of
 * blocking the booking; the salon arranges the shorter services.
 * Single-service behaviour is unchanged.
 */
function eligibleWorkers(workers, services) {
  const main = mainService(services);
  if (!services || services.length <= 1) {
    return {
      workers: workers.filter((worker) => (services || []).every(
        (service) => canWorkerDoService(worker, service),
      )),
      mainService: main,
      fallback: false,
    };
  }
  const allCapable = workers.filter((worker) => services.every(
    (service) => canWorkerDoService(worker, service),
  ));
  if (allCapable.length) {
    return { workers: allCapable, mainService: main, fallback: false };
  }
  return {
    workers: main
      ? workers.filter((worker) => canWorkerDoService(worker, main)) : [],
    mainService: main,
    fallback: true,
  };
}

function serviceTotals(services) {
  return {
    totalPrice: services.reduce((sum, service) => sum + Number(service.price || 0), 0),
    durationMin: services.reduce((sum, service) => sum + Number(service.durationMin || 0), 0),
    serviceNames: services.map((service) => service.name).join(' + '),
  };
}

async function getAvailability({ date, workerId, serviceId, serviceIds, branchId }) {
  const requestedServiceIds = selectedServiceIds({ serviceId, serviceIds });
  const settings = await settingsService.getSettings();
  const step = bookingStepMinutes(settings.slotMinutes);
  const base = {
    date,
    openTime: settings.openTime,
    closeTime: settings.closeTime,
    slotMinutes: step,
    workerId: workerId === undefined ? 'any' : String(workerId),
    branchId: branchId === undefined ? null : String(branchId),
    serviceId: requestedServiceIds[0] ? String(requestedServiceIds[0]) : null,
    serviceIds: requestedServiceIds.map(String),
  };

  if (branchId !== undefined) {
    await branchesService.requireActiveBranch(branchId);
  }

  if (!settings.openDays.includes(dayOfWeek(date))) {
    return { ...base, open: false, durationMin: step, slots: [] };
  }

  const services = requestedServiceIds.length
    ? await resolveSelectedServices(requestedServiceIds) : [];
  const { durationMin: selectedDuration, totalPrice } = serviceTotals(services);
  const durationMin = services.length ? selectedDuration : step;

  let branchWorkers = await workersRepository.listWorkers();
  if (branchId !== undefined) {
    branchWorkers = branchWorkers.filter(
      (worker) => String(worker.branchId) === String(branchId),
    );
  }
  // Eligibility is decided against the whole branch pool first, so a
  // named main worker is only used when nobody can do everything.
  const eligibility = eligibleWorkers(branchWorkers, services);
  let workers = eligibility.workers;
  if (workerId !== undefined && workerId !== 'any') {
    if (!branchWorkers.some((worker) => String(worker.id) === String(workerId))) {
      throw badRequest('Selected worker is not available.');
    }
    workers = workers.filter((worker) => String(worker.id) === String(workerId));
  }

  const [bookings, blockedSlots] = await Promise.all([
    repository.listActiveBookingsForDate(date),
    repository.listBlockedSlotsForDate(date),
  ]);

  const today = todayInTimezone(SALON_TIMEZONE);
  const nowMinutes = nowMinutesInTimezone(SALON_TIMEZONE);

  const slots = generateSlots({
    openTime: settings.openTime,
    closeTime: settings.closeTime,
    slotMinutes: step,
    durationMin,
  }).map((slot) => {
    const isPast = isBookingSlotExpired(date, slot.time, today, nowMinutes, step);
    const availableWorkerIds = isPast ? [] : workers
      .filter((worker) => {
        const booked = bookings.some((booking) => String(booking.workerId) === String(worker.id)
          && overlaps(slot.time, slot.endTime, booking.time, booking.endTime));
        const blocked = blockedSlots.some((blockedSlot) => (
          blockedSlot.workerId === 'any' || String(blockedSlot.workerId) === String(worker.id)
        ) && overlaps(slot.time, slot.endTime, blockedSlot.time, blockedSlot.endTime));
        return !booked && !blocked;
      })
      .map((worker) => String(worker.id));
    return { ...slot, available: availableWorkerIds.length > 0, availableWorkerIds };
  });

  return {
    ...base, open: true, durationMin, totalPrice, slots,
    mainServiceId: eligibility.mainService
      ? String(eligibility.mainService.id) : null,
    mainServiceName: eligibility.mainService?.name || null,
    mainServiceDurationMin: eligibility.mainService
      ? Number(eligibility.mainService.durationMin || 0) : null,
    mainWorkerFallback: eligibility.fallback,
    eligibleWorkerIds: workers.map((worker) => String(worker.id)),
  };
}

module.exports = {
  getAvailability, canWorkerDoService, isPackageService,
  selectedServiceIds, resolveSelectedServices, serviceTotals,
  mainService, eligibleWorkers,
};
