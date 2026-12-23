'use strict';

const settingsService = require('../salon-settings/salon-settings.service');
const servicesService = require('../services/services.service');
const workersService = require('../workers/workers.service');
const galleryService = require('../gallery/gallery.service');
const reviewsService = require('../reviews/reviews.service');
const faqsService = require('../faqs/faqs.service');
const branchesService = require('../branches/branches.service');

/** Active branches; empty list if migration 005 has not been applied yet. */
async function listBranchesIfExists() {
  try {
    return await branchesService.listPublic();
  } catch (err) {
    if (err.code === '42P01') return []; // branches table does not exist yet
    throw err;
  }
}

/** Everything the public website needs, in one request. */
async function getSiteContent() {
  const [settings, services, workers, gallery, reviews, faqs, branches] = await Promise.all([
    settingsService.getSettings(),
    servicesService.listPublic({}),
    workersService.listPublic(),
    galleryService.listPublic({}),
    reviewsService.listPublic(),
    faqsService.listPublic(),
    listBranchesIfExists(),
  ]);
  return { settings, theme: settings.theme, services, workers, gallery, reviews, faqs, branches };
}

module.exports = { getSiteContent };
