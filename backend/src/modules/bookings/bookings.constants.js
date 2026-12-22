'use strict';

/** Statuses that hold the worker's slot and block other bookings. */
const HELD_STATUSES = ['pending', 'confirmed', 'finished'];

/** Statuses that free the slot for someone else. */
const FREE_STATUSES = ['cancelled', 'no-show', 'released'];

const ALL_STATUSES = [...HELD_STATUSES, ...FREE_STATUSES];

module.exports = { HELD_STATUSES, FREE_STATUSES, ALL_STATUSES };
