'use strict';

const settingsService = require('../salon-settings/salon-settings.service');
const servicesService = require('../services/services.service');
const workersService = require('../workers/workers.service');
const galleryService = require('../gallery/gallery.service');
const reviewsService = require('../reviews/reviews.service');
const faqsService = require('../faqs/faqs.service');

/** Everything the public website needs, in one request. */
async function getSiteContent() {
  const [settings, services, workers, gallery, reviews, faqs] = await Promise.all([
    settingsService.getSettings(),
    servicesService.listPublic({}),
    workersService.listPublic(),
    galleryService.listPublic({}),
    reviewsService.listPublic(),
    faqsService.listPublic(),
  ]);
  return { settings, theme: settings.theme, services, workers, gallery, reviews, faqs };
}

module.exports = { getSiteContent };
