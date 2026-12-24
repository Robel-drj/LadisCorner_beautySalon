'use strict';

/** Minimal fallbacks for a fresh database: real salon name and structural
 * labels only, with owner-editable facts/pictures blank. */
const DEFAULT_THEME = {
  name: 'Coffee & White (default)',
  bg: '#fffaf5', surface: '#ffffff', surfaceAlt: '#f3e7da',
  text: '#2b1a12', muted: '#7a5f4f', primary: '#6f4e37',
  primaryText: '#ffffff', accent: '#c08a3e', border: '#e8d8c8',
};

const DEFAULT_SETTINGS = {
  name: 'Hilina Beauty Salon and Spa',
  tagline: '',
  description: '',
  phone: '',
  email: '',
  telegram: '',
  instagram: '',
  tiktok: '',
  address: '',
  mapUrl: '',
  heroTitle: '',
  heroSubtitle: '',
  heroImageUrl: '',
  aboutTitle: '',
  aboutText: '',
  currency: 'ETB',
  openTime: '09:00',
  closeTime: '20:00',
  slotMinutes: 30,
  openDays: [0, 1, 2, 3, 4, 5, 6],
  theme: DEFAULT_THEME,
  content: {},
};

/** Minimal structural labels only; saved owner content deep-merges over
 * this. Keep in sync with frontend/src/app/core/website-content.ts. */
const DEFAULT_CONTENT = {
  "topStripText": "",
  "headerBrand": "Hilina Beauty Salon",
  "headerSubtitle": "BEAUTY SALON · የውበት ሳሎን",
  "navServices": "Services",
  "navGallery": "Gallery",
  "navPrices": "Prices",
  "navTeam": "Our team",
  "navReviews": "Reviews",
  "navVisit": "Visit us",
  "ownerButton": "Owner dashboard",
  "bookButton": "Book appointment",
  "mobileCallButton": "Call salon",
  "mobileBookButton": "Book now",
  "heroEyebrow": "",
  "heroTitle": "",
  "heroText": "",
  "heroPrimaryButton": "Book your visit",
  "heroSecondaryButton": "See services & prices",
  "heroStats": [
    {
      "value": "",
      "label": ""
    },
    {
      "value": "",
      "label": ""
    },
    {
      "value": "",
      "label": ""
    }
  ],
  "heroCaptionTitle": "",
  "heroCaptionText": "",
  "doors": [
    {
      "name": "Hair",
      "text": "",
      "imageUrl": ""
    },
    {
      "name": "Makeup",
      "text": "",
      "imageUrl": ""
    },
    {
      "name": "Nails",
      "text": "",
      "imageUrl": ""
    }
  ],
  "servicesHeading": "Our services",
  "servicesText": "",
  "servicesSearchPlaceholder": "Search services",
  "servicesEmptyText": "No services are listed yet.",
  "bridalEyebrow": "",
  "bridalTitle": "",
  "bridalText": "",
  "bridalButton": "Book appointment",
  "bridalNote": "",
  "bridalImageUrl": "",
  "galleryHeading": "Recent work",
  "galleryText": "",
  "galleryEmptyText": "No gallery pictures yet.",
  "priceHeading": "Price list",
  "priceText": "",
  "teamHeading": "Our team",
  "teamText": "",
  "teamBookPrefix": "Book with",
  "smallTitle": "",
  "smallText": "",
  "smallImageUrl": "",
  "reviewsHeading": "Reviews",
  "bookingHeading": "Book an appointment",
  "bookingText": "",
  "upcomingHeading": "Upcoming appointments",
  "upcomingEmptyText": "No appointments booked yet.",
  "cancelHeading": "Need to cancel your appointment?",
  "cancelText": "Write the booking code we gave you and your phone number.",
  "visitHeading": "Visit us",
  "hoursHeading": "Opening hours",
  "weekdayHoursLabel": "Monday–Saturday",
  "weekdayHours": "09:00–20:00",
  "sundayHoursLabel": "Sunday",
  "sundayHours": "10:00–18:00",
  "hoursNote": "",
  "questionsHeading": "Questions",
  "faqs": [],
  "footerTitle": "Hilina Beauty Salon and Spa · የውበት ሳሎን",
  "footerText": "",
  "footerLine": "",
  "footerOwnerButton": "Salon owner? Open owner dashboard"
};

module.exports = { DEFAULT_SETTINGS, DEFAULT_THEME, DEFAULT_CONTENT };
