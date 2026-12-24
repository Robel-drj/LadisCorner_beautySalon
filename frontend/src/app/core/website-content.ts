import { WebsiteContent } from './models';

/**
 * Minimal structural labels only. Owner-editable wording and pictures are
 * blank until saved in the database (salon_settings.content); saved values
 * deep-merge over these defaults. Keep in sync with backend
 * salon-settings.defaults.js DEFAULT_CONTENT.
 */
export const DEFAULT_CONTENT: WebsiteContent = {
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

export function mergeContent(saved: unknown): WebsiteContent {
  const base = structuredClone(DEFAULT_CONTENT) as any;
  if (!saved || typeof saved !== 'object') return base;
  for (const [k, v] of Object.entries(saved as any)) {
    if (v === undefined || v === null) continue;
    base[k] = v;
  }
  // Doors/stats keep their editor shape; FAQs may intentionally be empty.
  if (!Array.isArray(base.doors) || base.doors.length !== 3) base.doors = structuredClone(DEFAULT_CONTENT.doors);
  if (!Array.isArray(base.heroStats) || base.heroStats.length !== 3) base.heroStats = structuredClone(DEFAULT_CONTENT.heroStats);
  if (!Array.isArray(base.faqs)) base.faqs = [];
  return base as WebsiteContent;
}
