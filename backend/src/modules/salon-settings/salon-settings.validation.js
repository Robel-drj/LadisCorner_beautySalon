'use strict';

const { z, timeString, imageUrlString, hexColor } = require('../../shared/validation');
const { timeToMinutes } = require('../../shared/time');

const themeSchema = z.object({
  name: z.string().trim().max(80),
  bg: hexColor, surface: hexColor, surfaceAlt: hexColor, text: hexColor,
  muted: hexColor, primary: hexColor, primaryText: hexColor,
  accent: hexColor, border: hexColor,
}).partial().refine((data) => Object.keys(data).length > 0, 'Theme is empty.');


const contentSchema = z.object({
  topStripText: z.string().trim().max(4000),
  headerBrand: z.string().trim().max(4000),
  headerSubtitle: z.string().trim().max(4000),
  navServices: z.string().trim().max(4000),
  navGallery: z.string().trim().max(4000),
  navPrices: z.string().trim().max(4000),
  navTeam: z.string().trim().max(4000),
  navReviews: z.string().trim().max(4000),
  navVisit: z.string().trim().max(4000),
  ownerButton: z.string().trim().max(4000),
  bookButton: z.string().trim().max(4000),
  mobileCallButton: z.string().trim().max(4000),
  mobileBookButton: z.string().trim().max(4000),
  heroEyebrow: z.string().trim().max(4000),
  heroTitle: z.string().trim().max(4000),
  heroText: z.string().trim().max(4000),
  heroPrimaryButton: z.string().trim().max(4000),
  heroSecondaryButton: z.string().trim().max(4000),
  heroCaptionTitle: z.string().trim().max(4000),
  heroCaptionText: z.string().trim().max(4000),
  servicesHeading: z.string().trim().max(4000),
  servicesText: z.string().trim().max(4000),
  servicesSearchPlaceholder: z.string().trim().max(4000),
  servicesEmptyText: z.string().trim().max(4000),
  bridalEyebrow: z.string().trim().max(4000),
  bridalTitle: z.string().trim().max(4000),
  bridalText: z.string().trim().max(4000),
  bridalButton: z.string().trim().max(4000),
  bridalNote: z.string().trim().max(4000),
  bridalImageUrl: imageUrlString,
  galleryHeading: z.string().trim().max(4000),
  galleryText: z.string().trim().max(4000),
  galleryEmptyText: z.string().trim().max(4000),
  priceHeading: z.string().trim().max(4000),
  priceText: z.string().trim().max(4000),
  teamHeading: z.string().trim().max(4000),
  teamText: z.string().trim().max(4000),
  teamBookPrefix: z.string().trim().max(4000),
  smallTitle: z.string().trim().max(4000),
  smallText: z.string().trim().max(4000),
  smallImageUrl: imageUrlString,
  reviewsHeading: z.string().trim().max(4000),
  bookingHeading: z.string().trim().max(4000),
  bookingText: z.string().trim().max(4000),
  upcomingHeading: z.string().trim().max(4000),
  upcomingEmptyText: z.string().trim().max(4000),
  cancelHeading: z.string().trim().max(4000),
  cancelText: z.string().trim().max(4000),
  visitHeading: z.string().trim().max(4000),
  hoursHeading: z.string().trim().max(4000),
  weekdayHoursLabel: z.string().trim().max(4000),
  weekdayHours: z.string().trim().max(4000),
  sundayHoursLabel: z.string().trim().max(4000),
  sundayHours: z.string().trim().max(4000),
  hoursNote: z.string().trim().max(4000),
  questionsHeading: z.string().trim().max(4000),
  footerTitle: z.string().trim().max(4000),
  footerText: z.string().trim().max(4000),
  footerLine: z.string().trim().max(4000),
  footerOwnerButton: z.string().trim().max(4000),
  heroStats: z.array(z.object({
    value: z.string().trim().max(40), label: z.string().trim().max(120),
  })).max(6),
  doors: z.array(z.object({
    name: z.string().trim().max(80), text: z.string().trim().max(300),
    imageUrl: imageUrlString,
  })).max(6),
  faqs: z.array(z.object({
    question: z.string().trim().max(500), answer: z.string().trim().max(4000),
  })).max(50),
}).partial();

const settingsSchema = z.object({
  name: z.string().trim().min(1).max(120),
  tagline: z.string().trim().max(300),
  description: z.string().trim().max(4000),
  phone: z.string().trim().max(40),
  email: z.string().trim().max(160).refine(
    (v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Invalid email.'),
  telegram: z.string().trim().max(80),
  instagram: z.string().trim().max(80),
  tiktok: z.string().trim().max(80),
  address: z.string().trim().max(400),
  mapUrl: z.string().trim().max(2048),
  heroTitle: z.string().trim().max(200),
  heroSubtitle: z.string().trim().max(500),
  heroImageUrl: imageUrlString,
  aboutTitle: z.string().trim().max(200),
  aboutText: z.string().trim().max(6000),
  currency: z.string().trim().min(1).max(10),
  openTime: timeString,
  closeTime: timeString,
  slotMinutes: z.coerce.number().int().min(5).max(480),
  openDays: z.array(z.coerce.number().int().min(0).max(6)).max(7),
  theme: themeSchema.optional(),
  content: contentSchema.optional(),
}).partial().refine((data) => Object.keys(data).length > 0, 'Settings are empty.')
  .refine(
    (data) => !(data.openTime && data.closeTime)
      || timeToMinutes(data.openTime) < timeToMinutes(data.closeTime),
    { message: 'openTime must be before closeTime.', path: ['closeTime'] },
  );

module.exports = { settingsSchema, themeSchema, contentSchema };
