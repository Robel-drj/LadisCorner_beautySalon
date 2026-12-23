'use strict';

/** Fallbacks used before the seed has run, so the public site is never blank. */
const DEFAULT_THEME = {
  name: 'Coffee & White (default)',
  bg: '#fffaf5', surface: '#ffffff', surfaceAlt: '#f3e7da',
  text: '#2b1a12', muted: '#7a5f4f', primary: '#6f4e37',
  primaryText: '#ffffff', accent: '#c08a3e', border: '#e8d8c8',
};

const DEFAULT_SETTINGS = {
  name: 'Hilina Beauty Salon and Spa',
  tagline: 'Hair, makeup, nails & bridal beauty in the heart of Bole.',
  description: '',
  phone: '',
  email: '',
  telegram: '',
  instagram: '',
  tiktok: '',
  address: 'Bole, Addis Ababa, Ethiopia',
  mapUrl: '',
  heroTitle: '',
  heroSubtitle: '',
  heroImageUrl: '',
  aboutTitle: '',
  aboutText: '',
  currency: 'ETB',
  openTime: '09:00',
  closeTime: '20:00',
  slotMinutes: 60,
  openDays: [0, 1, 2, 3, 4, 5, 6],
  theme: DEFAULT_THEME,
  content: {},
};

/** Exact current demo wording/pictures; owner edits deep-merge over this.
 * Keep in sync with frontend/src/app/core/website-content.ts. */
const DEFAULT_CONTENT = {
  "topStripText": "Bole, Addis Ababa · Walk-ins welcome",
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
  "heroEyebrow": "እንኳን ደህና መጣችሁ — welcome, beautiful",
  "heroTitle": "Hair, makeup & nails, done with care in Bole.",
  "heroText": "Welcome to Hilina Beauty Salon and Spa. We are a small women's salon in Bole, Addis Ababa — albaso and bridal hair, makeup that matches your skin, and nails that last. Come as you are, leave feeling like yourself, only more polished.",
  "heroPrimaryButton": "Book your visit",
  "heroSecondaryButton": "See services & prices",
  "heroStats": [
    {
      "value": "10+",
      "label": "years of care"
    },
    {
      "value": "600+",
      "label": "brides styled"
    },
    {
      "value": "4.9 ★",
      "label": "from our clients"
    }
  ],
  "heroCaptionTitle": "Wedding season?",
  "heroCaptionText": "Book bridal hair 2–3 weeks early.",
  "doors": [
    {
      "name": "Hair",
      "text": "Albaso, braids, colour & styling",
      "imageUrl": "assets/photos/albaso.jpg"
    },
    {
      "name": "Makeup",
      "text": "Soft glam to full bridal",
      "imageUrl": "assets/photos/makeup-natural.jpg"
    },
    {
      "name": "Nails",
      "text": "Gel, French tips & pedicure",
      "imageUrl": "assets/photos/nails-classic.jpg"
    }
  ],
  "servicesHeading": "Our services",
  "servicesText": "Honest prices in birr. If your hair needs something different, we tell you before we start — no surprises at the till.",
  "servicesSearchPlaceholder": "Search… e.g. gel",
  "servicesEmptyText": "Nothing matches your search. Try “hair”, “gel” or “bridal” — or call us, we probably do it.",
  "bridalEyebrow": "FOR YOUR BIG DAY",
  "bridalTitle": "Bride's full package — 8,500 birr",
  "bridalText": "✓ Albaso or updo hair, styled to hold all day\n✓ Bridal makeup with a free trial before the wedding\n✓ Gel nails, lashes, and help with your gold set\n✓ A quiet corner for you, tea and snacks included",
  "bridalButton": "Book the bridal package",
  "bridalNote": "Bringing your bridesmaids? Each girl is 2,800 birr for hair, makeup & nails.",
  "bridalImageUrl": "assets/photos/bride-package.jpg",
  "galleryHeading": "Recent work",
  "galleryText": "Real clients, real hair. Tap a photo to see it bigger, and show us the style you like when you come.",
  "galleryEmptyText": "No photos here yet — come and see our work in the salon.",
  "priceHeading": "Price list",
  "priceText": "Same prices on the wall in the salon. Long or very thick hair may add a little — we agree it with you first.",
  "teamHeading": "Meet the girls",
  "teamText": "Ask for your favourite by name when you book — many clients have “their” person.",
  "teamBookPrefix": "Book with",
  "smallTitle": "A small, friendly place",
  "smallText": "We are not a big fancy spa — we are your neighbourhood salon. Music on, coffee or tea if you want, and time to talk while your hair is done. Mothers and daughters often come together on Saturdays.",
  "smallImageUrl": "assets/photos/bridesmaids.jpg",
  "reviewsHeading": "What clients say",
  "bookingHeading": "Book an appointment",
  "bookingText": "Choose your service, worker and time. Crossed-out times are already taken or closed. Your time is held for you at once, and we call your phone to confirm.",
  "upcomingHeading": "Upcoming appointments",
  "upcomingEmptyText": "No appointments booked yet — be the first, or just walk in.",
  "cancelHeading": "Need to cancel your appointment?",
  "cancelText": "Write the booking code we gave you and your phone number.",
  "visitHeading": "Visit us",
  "hoursHeading": "Opening hours",
  "weekdayHoursLabel": "Monday–Saturday",
  "weekdayHours": "09:00–20:00",
  "sundayHoursLabel": "Sunday",
  "sundayHours": "10:00–18:00",
  "hoursNote": "Saturdays fill fast, especially in wedding season. Booking a day before helps us keep your time.",
  "questionsHeading": "Questions",
  "faqs": [
    {
      "question": "Do I need an appointment?",
      "answer": "Walk-ins are welcome for wash & style, nails and brows. Please book braids, colour and bridal so we keep enough time for you."
    },
    {
      "question": "Can I bring a photo of the style I want?",
      "answer": "Yes, please do. We will tell you honestly if it suits your hair and what it will cost before we start."
    },
    {
      "question": "How do I pay?",
      "answer": "Cash or Telebirr after your appointment. For bridal packages we ask a small deposit to hold your day."
    },
    {
      "question": "What if I am late?",
      "answer": "Call us if you can. If you are more than 20 minutes late on a busy day, we may need to move your appointment."
    },
    {
      "question": "Do you do home service for brides?",
      "answer": "Yes, within Addis Ababa for the full bridal package. Write it in your booking note and we will call you to arrange it."
    }
  ],
  "footerTitle": "Hilina Beauty Salon and Spa · የውበት ሳሎን",
  "footerText": "Demo design — the owner can change the name, prices, pictures, team and hours from the owner dashboard.",
  "footerLine": "Bole, Addis Ababa · Mon–Sat 09:00–20:00, Sun 10:00–18:00",
  "footerOwnerButton": "Salon owner? Open owner dashboard"
};

module.exports = { DEFAULT_SETTINGS, DEFAULT_THEME, DEFAULT_CONTENT };
