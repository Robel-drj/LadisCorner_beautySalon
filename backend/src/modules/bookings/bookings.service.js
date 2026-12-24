'use strict';

const { withTransaction } = require('../../config/db');
const { badRequest, conflict, notFound } = require('../../shared/errors');
const {
  addMinutes, dayOfWeek, timeToMinutes, todayInTimezone, nowMinutesInTimezone,
  isBookingSlotExpired, SALON_TIMEZONE, bookingStepMinutes,
} = require('../../shared/time');
const { normalizePhone, generateBookingCode } = require('../../shared/utils');
const settingsService = require('../salon-settings/salon-settings.service');
const servicesRepository = require('../services/services.repository');
const branchesService = require('../branches/branches.service');
const financeService = require('../finance/finance.service');
const repository = require('./bookings.repository');
const {
  selectedServiceIds, resolveSelectedServices, serviceTotals,
  mainService, eligibleWorkers,
} = require('./availability.service');
const { HELD_STATUSES } = require('./bookings.constants');

/**
 * Can this worker do this service?
 * Yes when the service is explicitly linked (worker_services), or its
 * category is one of the worker's specialties, or the worker has neither
 * links nor specialties (can do everything). The specialty fallback means
 * a newly added service is bookable without re-linking every worker.
 */
async function workerCanDoService(client, worker, service, linkedIds) {
  const linked = linkedIds || await repository.workerServiceIds(client, worker.id);
  if (linked.includes(Number(service.id))) return true;
  const specialties = worker.specialties || [];
  if (specialties.length > 0) return specialties.includes(service.category);
  return linked.length === 0;
}

async function workerCanDoAllServices(client, worker, services) {
  const linked = await repository.workerServiceIds(client, worker.id);
  for (const service of services) {
    // eslint-disable-next-line no-await-in-loop
    if (!(await workerCanDoService(client, worker, service, linked))) return false;
  }
  return true;
}

/** Attach linked service ids so the pure eligibility rule can run. */
async function withServiceIds(client, workers) {
  const enriched = [];
  for (const worker of workers) {
    // eslint-disable-next-line no-await-in-loop
    const serviceIds = worker.serviceIds
      || await repository.workerServiceIds(client, worker.id);
    enriched.push({ ...worker, serviceIds });
  }
  return enriched;
}

/**
 * Eligible main workers from a branch pool: all-capable workers first;
 * if none, workers who can do the longest selected service.
 */
async function eligibleBranchWorkers(client, workers, services) {
  return eligibleWorkers(await withServiceIds(client, workers), services);
}

/**
 * Resolve the booking's branch: the requested branchId when sent, otherwise
 * derived from the worker. The branch must exist, be active, and be the
 * branch the worker belongs to. Returns the branch.
 */
async function resolveBookingBranch(client, worker, requestedBranchId) {
  const branchId = requestedBranchId ?? worker.branchId;
  if (branchId === null || branchId === undefined) {
    throw badRequest('Selected worker has no branch. Please choose another worker.');
  }
  const branch = await branchesService.requireActiveBranch(branchId, client);
  if (Number(worker.branchId) !== Number(branch.id)) {
    throw badRequest(
      `${worker.name} does not work at ${branch.name}. `
      + 'Please choose a worker from that branch.',
    );
  }
  return branch;
}

async function assertSlotFree(client, { workerId, date, start, end, excludeId, force }) {
  const overlapping = await repository.findOverlappingBookings(client, {
    workerId, date, start, end, excludeId,
  });
  if (overlapping.length > 0) {
    throw conflict('That worker is already booked at that date and time. Please choose another time.');
  }
  if (!force) {
    const blocked = await repository.findOverlappingBlockedSlots(client, {
      workerId, date, start, end,
    });
    if (blocked.length > 0) {
      throw conflict('That time is blocked and cannot be booked. Please choose another time.');
    }
  }
}

function assertPublicSchedule(settings, { date, time, endTime }) {
  if (!settings.openDays.includes(dayOfWeek(date))) {
    throw badRequest('The salon is closed on that day.');
  }
  const today = todayInTimezone(SALON_TIMEZONE);
  if (date < today) throw badRequest('That date has already passed.');
  // A start remains bookable until the next 30-minute boundary in
  // Africa/Addis_Ababa salon time (5:00 until 5:30, 5:30 until 6:00).
  const step = bookingStepMinutes(settings.slotMinutes);
  if (isBookingSlotExpired(
    date, time, today, nowMinutesInTimezone(SALON_TIMEZONE), step,
  )) {
    throw badRequest('That time has already passed today.');
  }
  if (timeToMinutes(time) < timeToMinutes(settings.openTime)
      || timeToMinutes(endTime) > timeToMinutes(settings.closeTime)) {
    throw badRequest(`Bookings run from ${settings.openTime} to ${settings.closeTime}.`);
  }
  const offset = timeToMinutes(time) - timeToMinutes(settings.openTime);
  if (offset % step !== 0) {
    throw badRequest(`Please pick a start time every ${step} minutes from ${settings.openTime} (for example 5:00 or 5:30 Ethiopian time).`);
  }
}

/**
 * Create a booking with conflict prevention:
 * the worker row is locked inside a transaction while overlaps are checked,
 * and a partial unique index on (worker, date, start time) for held statuses
 * is the database-level backstop. Cancelled / no-show / released bookings
 * never block a slot.
 */
async function createBooking(input, { owner = false, walkIn = false } = {}) {
  const settings = await settingsService.getSettings();

  const booking = await withTransaction(async (client) => {
    const services = await resolveSelectedServices(
      selectedServiceIds(input), { owner, client },
    );
    const service = services[0];
    const { durationMin, totalPrice, serviceNames } = serviceTotals(services);
    const endTime = addMinutes(input.time, durationMin);
    if (timeToMinutes(endTime) <= timeToMinutes(input.time)) {
      throw badRequest('That booking would run past midnight.');
    }
    if (!owner) assertPublicSchedule(settings, { date: input.date, time: input.time, endTime });

    const requestedBranchId = input.branchId ?? null;
    // A named branch must exist and be active, whichever worker is picked.
    if (requestedBranchId !== null) {
      await branchesService.requireActiveBranch(requestedBranchId, client);
    }

    let worker = null;
    let branch = null;
    if (input.workerId === 'any' || input.workerId === undefined) {
      const branchPool = (await repository.lockActiveWorkers(client))
        .filter((candidate) => candidate.branchActive
          && (requestedBranchId === null
            || Number(candidate.branchId) === Number(requestedBranchId)));
      const { workers: candidates } = await eligibleBranchWorkers(
        client, branchPool, services,
      );
      for (const candidate of candidates) {
        try {
          // eslint-disable-next-line no-await-in-loop
          await assertSlotFree(client, {
            workerId: candidate.id, date: input.date,
            start: input.time, end: endTime, force: owner && input.force,
          });
          worker = candidate;
          break;
        } catch (err) {
          if (err.code !== 'CONFLICT') throw err;
        }
      }
      if (!worker) {
        throw conflict('No worker is available at that date and time. Please choose another time.');
      }
      branch = await resolveBookingBranch(client, worker, requestedBranchId);
    } else {
      worker = await repository.lockWorker(client, input.workerId);
      if (!worker) throw badRequest('Selected worker does not exist.');
      if (!worker.active && !owner) throw badRequest('Selected worker is not available.');
      // Derive the branch from the worker when none was sent; a sent
      // branchId must be active and match the worker's branch.
      branch = await resolveBookingBranch(client, worker, requestedBranchId);
      if (!(owner && input.force)) {
        const branchPool = (await repository.lockActiveWorkers(client))
          .filter((candidate) => candidate.branchActive
            && Number(candidate.branchId) === Number(branch.id));
        // Include the named worker even if inactive/owner walk-in.
        const pool = branchPool.some((c) => Number(c.id) === Number(worker.id))
          ? branchPool : [...branchPool, worker];
        const { workers: eligible, mainService: main, fallback } =
          await eligibleBranchWorkers(client, pool, services);
        if (!eligible.some((c) => Number(c.id) === Number(worker.id))) {
          throw badRequest(fallback && main
            ? `${worker.name} cannot do the longest selected service (${main.name}). Please choose another worker.`
            : `${worker.name} does not offer all selected services (${serviceNames}). Please choose another worker.`);
        }
      }
      await assertSlotFree(client, {
        workerId: worker.id, date: input.date,
        start: input.time, end: endTime, force: owner && input.force,
      });
    }

    const isWalkIn = walkIn || Boolean(input.walkIn);
    const status = owner ? (input.status || 'confirmed') : 'pending';
    const data = {
      serviceId: Number(service.id),
      workerId: worker.id,
      branchId: Number(branch.id),
      date: input.date,
      time: input.time,
      endTime,
      durationMin,
      customerName: input.customerName,
      phone: normalizePhone(input.phone),
      email: input.email || null,
      status,
      notes: input.notes || '',
      source: isWalkIn ? 'walk_in' : (owner ? 'owner' : 'online'),
      walkIn: isWalkIn,
      totalPrice,
      currency: service.currency || settings.currency,
    };

    // Retry only on a booking-code collision, using a savepoint so the
    // transaction survives; a slot conflict must fail the whole booking.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await client.query('SAVEPOINT booking_insert');
      try {
        // eslint-disable-next-line no-await-in-loop
        const inserted = await repository.insertBooking(client, {
          ...data, code: generateBookingCode(isWalkIn ? 'WALK' : 'LUL'),
        });
        await repository.replaceBookingServices(client, inserted.id, services);
        await financeService.syncBookingFinance(client, {
          ...inserted, serviceName: serviceNames, serviceNames,
          serviceIds: services.map((item) => String(item.id)), services,
        });
        await client.query('RELEASE SAVEPOINT booking_insert');
        return inserted;
      } catch (err) {
        await client.query('ROLLBACK TO SAVEPOINT booking_insert');
        const isCodeCollision = err.code === '23505'
          && String(err.constraint || '').includes('booking_code');
        if (!isCodeCollision) throw err;
      }
    }
    throw conflict('Could not generate a booking code. Please try again.');
  });

  return repository.getBookingById(booking.id);
}

async function findByCodeAndPhone(code, phone) {
  const booking = await repository.getBookingByCode(code.trim());
  if (!booking || normalizePhone(booking.phone) !== normalizePhone(phone)) {
    throw notFound('No booking found with that code and phone number.');
  }
  return booking;
}

const lookupBooking = (code, phone) => findByCodeAndPhone(code, phone);

async function cancelBookingByCode(code, phone) {
  const booking = await findByCodeAndPhone(code, phone);
  if (booking.status === 'cancelled') return booking;
  if (!['pending', 'confirmed'].includes(booking.status)) {
    throw conflict(`A ${booking.status} booking cannot be cancelled online. Please call the salon.`);
  }
  await withTransaction(async (client) => {
    const locked = await repository.lockBooking(client, booking.id);
    if (locked && ['pending', 'confirmed'].includes(locked.status)) {
      const updated = await repository.updateBooking(client, booking.id, {
        status: 'cancelled', cancelledAt: new Date(),
      });
      await financeService.syncBookingFinance(client, updated);
    }
  });
  return repository.getBookingById(booking.id);
}

// ---- Owner operations ----------------------------------------------------

const listBookings = (filters) => repository.listBookings(filters);

async function getBooking(id) {
  const booking = await repository.getBookingById(id);
  if (!booking) throw notFound('Booking not found.');
  return booking;
}

const ALLOWED_TRANSITIONS = {
  confirm: { to: 'confirmed', from: ['pending', 'cancelled', 'no-show', 'released'] },
  cancel: { to: 'cancelled', from: ['pending', 'confirmed'] },
  finish: { to: 'finished', from: ['pending', 'confirmed'] },
  'no-show': { to: 'no-show', from: ['pending', 'confirmed'] },
  release: { to: 'released', from: ['pending', 'confirmed'] },
};

async function changeStatus(id, action) {
  const rule = ALLOWED_TRANSITIONS[action];
  await withTransaction(async (client) => {
    const booking = await repository.lockBooking(client, id);
    if (!booking) throw notFound('Booking not found.');
    if (booking.status === rule.to) {
      await financeService.syncBookingFinance(client, booking);
      return;
    }
    if (!rule.from.includes(booking.status)) {
      throw conflict(`Cannot ${action} a booking that is ${booking.status}.`);
    }
    if (HELD_STATUSES.includes(rule.to)) {
      // Reactivating/finishing must not steal another booking's slot.
      await repository.lockWorker(client, booking.workerId);
      const overlapping = await repository.findOverlappingBookings(client, {
        workerId: booking.workerId, date: booking.date,
        start: booking.time, end: booking.endTime, excludeId: booking.id,
      });
      if (overlapping.length > 0) {
        throw conflict('That slot has been taken by another booking.');
      }
    }
    const updated = await repository.updateBooking(client, id, {
      status: rule.to,
      cancelledAt: rule.to === 'cancelled' ? new Date() : null,
    });
    await financeService.syncBookingFinance(client, updated);
  });
  return getBooking(id);
}

/** Move (and optionally reassign) a booking, re-checking conflicts. */
async function moveBooking(id, { date, time, workerId, branchId, force }, extraFields = {}) {
  await withTransaction(async (client) => {
    const booking = await repository.lockBooking(client, id);
    if (!booking) throw notFound('Booking not found.');

    const explicitlyChangingServices = extraFields.serviceIds?.length
      || extraFields.serviceId !== undefined;
    let services;
    if (explicitlyChangingServices) {
      services = await resolveSelectedServices(
        selectedServiceIds(extraFields), { owner: true, client },
      );
    } else {
      // A plain move/edit preserves the original service snapshots,
      // combined price and combined duration exactly.
      const existingItems = await repository.listBookingServices(booking.id, client);
      services = existingItems.length ? existingItems.map((item) => ({
        ...item, id: item.serviceId,
      })) : await resolveSelectedServices(
        [Number(booking.serviceId)], { owner: true, client },
      );
    }
    const service = services[0];
    const serviceId = Number(service.id ?? service.serviceId);
    const totals = serviceTotals(services);
    const durationMin = explicitlyChangingServices
      ? totals.durationMin : Number(booking.durationMin || totals.durationMin);
    const totalPrice = explicitlyChangingServices
      ? totals.totalPrice : Number(booking.totalPrice ?? totals.totalPrice);
    const serviceNames = totals.serviceNames;
    delete extraFields.serviceIds;

    const targetWorkerId = workerId && workerId !== 'any'
      ? workerId : Number(booking.workerId);
    const worker = await repository.lockWorker(client, targetWorkerId);
    if (!worker) throw badRequest('Selected worker does not exist.');

    // The booking's branch follows its worker. Validate existence/active/
    // match when a branchId is sent or the worker's branch differs from the
    // booking's current branch; a plain time move within a branch that has
    // since been deactivated still works.
    const requestedBranchId = branchId ?? extraFields.branchId ?? null;
    let targetBranchId = Number(booking.branchId);
    if (requestedBranchId !== null
        || Number(worker.branchId) !== Number(booking.branchId)) {
      const branch = await resolveBookingBranch(client, worker, requestedBranchId);
      targetBranchId = Number(branch.id);
    }
    delete extraFields.branchId;

    if (!force && !(await workerCanDoAllServices(client, worker, services))) {
      // A combined booking's main worker only has to do the longest
      // selected service; the salon arranges the shorter ones.
      const main = services.length > 1 ? mainService(services) : null;
      const linked = await repository.workerServiceIds(client, worker.id);
      const canMain = main
        && await workerCanDoService(client, worker, main, linked);
      if (!canMain) {
        throw badRequest(main
          ? `${worker.name} cannot do the longest selected service (${main.name}).`
          : `${worker.name} does not offer all selected services (${serviceNames}).`);
      }
    }

    const endTime = addMinutes(time, durationMin);
    if (timeToMinutes(endTime) <= timeToMinutes(time)) {
      throw badRequest('That booking would run past midnight.');
    }

    const resultingStatus = extraFields.status || booking.status;
    if (HELD_STATUSES.includes(resultingStatus)) {
      await assertSlotFree(client, {
        workerId: targetWorkerId, date, start: time, end: endTime,
        excludeId: booking.id, force,
      });
    }

    const updated = await repository.updateBooking(client, id, {
      ...extraFields,
      serviceId,
      workerId: targetWorkerId,
      branchId: targetBranchId,
      date,
      time,
      endTime,
      durationMin,
      totalPrice,
      currency: service.currency || booking.currency,
      cancelledAt: resultingStatus === 'cancelled' ? new Date() : null,
    });
    if (explicitlyChangingServices) {
      await repository.replaceBookingServices(client, id, services);
    }
    await financeService.syncBookingFinance(client, {
      ...updated, serviceName: serviceNames, serviceNames,
      serviceIds: services.map((item) => String(item.id ?? item.serviceId)),
      services,
    });
  });
  return getBooking(id);
}

async function updateBooking(id, data) {
  const { id: _id, code: _code, force, walkIn, ...fields } = data;
  if (fields.phone) fields.phone = normalizePhone(fields.phone);
  if (fields.email === '') fields.email = null;
  if (walkIn !== undefined) fields.walkIn = walkIn;

  const movesSlot = fields.date !== undefined || fields.time !== undefined
    || fields.workerId !== undefined || fields.serviceId !== undefined
    || fields.serviceIds !== undefined || fields.branchId !== undefined;

  if (movesSlot) {
    const current = await getBooking(id);
    const { date, time, workerId, branchId, ...rest } = fields;
    return moveBooking(id, {
      date: date || current.date,
      time: time || current.time,
      workerId: workerId !== undefined ? workerId : Number(current.workerId),
      branchId,
      force,
    }, rest);
  }

  if (fields.status !== undefined) {
    const action = Object.keys(ALLOWED_TRANSITIONS)
      .find((key) => ALLOWED_TRANSITIONS[key].to === fields.status);
    const { status, ...rest } = fields;
    if (Object.keys(rest).length > 0) {
      await withTransaction(async (client) => {
        const updated = await repository.updateBooking(client, id, rest);
        if (updated) await financeService.syncBookingFinance(client, updated);
      });
    }
    return action ? changeStatus(id, action) : getBooking(id);
  }

  const updated = await withTransaction(async (client) => {
    const row = await repository.updateBooking(client, id, fields);
    if (row) await financeService.syncBookingFinance(client, row);
    return row;
  });
  if (!updated) throw notFound('Booking not found.');
  return getBooking(id);
}

async function deleteBooking(id) {
  await withTransaction(async (client) => {
    const booking = await repository.lockBooking(client, id);
    if (!booking) throw notFound('Booking not found.');
    await financeService.handleBookingDeleted(client, booking);
    if (!(await repository.deleteBooking(id, client))) {
      throw notFound('Booking not found.');
    }
  });
  return { ok: true, id: String(id) };
}

// ---- Blocked slots -------------------------------------------------------

const listBlockedSlots = (filters) => repository.listBlockedSlots(filters);

async function createBlockedSlot(input) {
  const settings = await settingsService.getSettings();
  const endTime = input.endTime
    || addMinutes(input.time, input.durationMin || bookingStepMinutes(settings.slotMinutes));
  if (timeToMinutes(endTime) <= timeToMinutes(input.time)) {
    throw badRequest('Blocked slot end time must be after its start time.');
  }
  return repository.createBlockedSlot({
    workerId: input.workerId === 'any' || input.workerId === undefined
      ? null : input.workerId,
    date: input.date,
    time: input.time,
    endTime,
    reason: input.reason || '',
  });
}

async function deleteBlockedSlot(id) {
  if (!(await repository.deleteBlockedSlot(id))) throw notFound('Blocked slot not found.');
  return { ok: true, id: String(id) };
}

module.exports = {
  createBooking, lookupBooking, cancelBookingByCode, listBookings, getBooking,
  changeStatus, moveBooking, updateBooking, deleteBooking,
  listBlockedSlots, createBlockedSlot, deleteBlockedSlot, workerCanDoService,
  workerCanDoAllServices, eligibleBranchWorkers,
  resolveBookingBranch,
};
