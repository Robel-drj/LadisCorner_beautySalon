'use strict';

const { badRequest } = require('../../shared/errors');
const {
  dayOfWeek, generateSlots, overlaps,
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
 * overlapping blocked slot, and the slot's hour has not ended yet.
 */
const PACKAGE_CATEGORIES = ['Bridal & Packages', 'Bridal'];
const isPackageService = (service) => PACKAGE_CATEGORIES.includes(service?.category);

function selectedServiceIds({ serviceId, serviceIds } = {}) {
  const ids = serviceIds?.length ? serviceIds : (serviceId ? [serviceId] : []);
  return [...new Set(ids.map(Number))];
}

async function resolveSelectedServices(ids, { owner = false, client } = {}) {
  if (!ids.length) throw badRequest('Please choose a service or at least one package.');
  if (new Set(ids).size !== ids.length) {
    throw badRequest('The same package cannot be selected twice.');
  }
  const services = [];
  for (const id of ids) {
    // eslint-disable-next-line no-await-in-loop
    const service = await servicesRepository.getServiceById(id, client);
    if (!service) throw badRequest('Selected service does not exist.');
    if (!service.active && !owner) throw badRequest('Selected service is not available.');
    services.push(service);
  }
  if (services.length > 1 && !services.every(isPackageService)) {
    throw badRequest('Only packages can be selected together. Please choose one normal service, or one or more packages.');
  }
  return services;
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
  const base = {
    date,
    openTime: settings.openTime,
    closeTime: settings.closeTime,
    slotMinutes: settings.slotMinutes,
    workerId: workerId === undefined ? 'any' : String(workerId),
    branchId: branchId === undefined ? null : String(branchId),
    serviceId: requestedServiceIds[0] ? String(requestedServiceIds[0]) : null,
    serviceIds: requestedServiceIds.map(String),
  };

  if (branchId !== undefined) {
    await branchesService.requireActiveBranch(branchId);
  }

  if (!settings.openDays.includes(dayOfWeek(date))) {
    return { ...base, open: false, durationMin: settings.slotMinutes, slots: [] };
  }

  const services = requestedServiceIds.length
    ? await resolveSelectedServices(requestedServiceIds) : [];
  const { durationMin: selectedDuration, totalPrice } = serviceTotals(services);
  const durationMin = services.length ? selectedDuration : settings.slotMinutes;

  let workers = await workersRepository.listWorkers();
  if (branchId !== undefined) {
    workers = workers.filter((worker) => String(worker.branchId) === String(branchId));
  }
  if (workerId !== undefined && workerId !== 'any') {
    workers = workers.filter((worker) => String(worker.id) === String(workerId));
    if (workers.length === 0) throw badRequest('Selected worker is not available.');
  }
  workers = workers.filter((worker) => services.every(
    (service) => canWorkerDoService(worker, service),
  ));

  const [bookings, blockedSlots] = await Promise.all([
    repository.listActiveBookingsForDate(date),
    repository.listBlockedSlotsForDate(date),
  ]);

  const today = todayInTimezone(SALON_TIMEZONE);
  const nowMinutes = nowMinutesInTimezone(SALON_TIMEZONE);

  const slots = generateSlots({
    openTime: settings.openTime,
    closeTime: settings.closeTime,
    slotMinutes: settings.slotMinutes,
    durationMin,
  }).map((slot) => {
    const isPast = isBookingSlotExpired(date, slot.time, today, nowMinutes);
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

  return { ...base, open: true, durationMin, totalPrice, slots };
}

module.exports = {
  getAvailability, canWorkerDoService, isPackageService,
  selectedServiceIds, resolveSelectedServices, serviceTotals,
};
