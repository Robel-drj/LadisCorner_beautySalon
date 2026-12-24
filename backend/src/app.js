'use strict';

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');
const { apiLimiter } = require('./middleware/rateLimit');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./modules/auth/auth.routes');
const settingsRoutes = require('./modules/salon-settings/salon-settings.routes');
const servicesRoutes = require('./modules/services/services.routes');
const workersRoutes = require('./modules/workers/workers.routes');
const branchesRoutes = require('./modules/branches/branches.routes');
const galleryRoutes = require('./modules/gallery/gallery.routes');
const reviewsRoutes = require('./modules/reviews/reviews.routes');
const faqsRoutes = require('./modules/faqs/faqs.routes');
const bookingsRoutes = require('./modules/bookings/bookings.routes');
const workerRatingsRoutes = require('./modules/worker-ratings/worker-ratings.routes');
const financeRoutes = require('./modules/finance/finance.routes');
const uploadsRoutes = require('./modules/uploads/uploads.routes');
const publicRoutes = require('./modules/public/public.routes');

const app = express();

if (env.trustProxy) app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(helmet({
  // Allow the frontend (different origin) to display uploaded images.
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
app.use(cors({
  origin(origin, callback) {
    if (!origin || env.corsOrigins.includes('*') || env.corsOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`Origin ${origin} is not allowed by CORS.`));
  },
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

// Uploaded images, served as /uploads/<filename>.
app.use('/uploads', express.static(env.uploadDir, { maxAge: '7d' }));

app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

app.use('/api', apiLimiter);

// Public website content.
app.use('/api', publicRoutes); // /api/site
app.use('/api/public', publicRoutes); // /api/public/site
app.use('/api', settingsRoutes.publicRouter); // /api/settings, /api/theme
app.use('/api/public', settingsRoutes.publicRouter);
app.use('/api/services', servicesRoutes.publicRouter);
app.use('/api/workers', workersRoutes.publicRouter);
app.use('/api/branches', branchesRoutes.publicRouter);
app.use('/api/gallery', galleryRoutes.publicRouter);
app.use('/api/reviews', reviewsRoutes.publicRouter);
app.use('/api/faqs', faqsRoutes.publicRouter);
app.use('/api', bookingsRoutes.publicRouter); // /api/availability, /api/bookings...
app.use('/api/worker-ratings', workerRatingsRoutes.publicRouter);

// Owner auth.
app.use('/api/auth', authRoutes);

// Owner dashboard (all routes require a Bearer JWT).
const owner = express.Router();
owner.use(settingsRoutes.ownerRouter); // /settings, /theme
owner.use('/services', servicesRoutes.ownerRouter);
owner.use('/workers', workersRoutes.ownerRouter);
owner.use('/branches', branchesRoutes.ownerRouter);
owner.use('/gallery', galleryRoutes.ownerRouter);
owner.use('/reviews', reviewsRoutes.ownerRouter);
owner.use('/faqs', faqsRoutes.ownerRouter);
owner.use(bookingsRoutes.ownerRouter); // /bookings..., /blocked-slots...
owner.use('/worker-ratings', workerRatingsRoutes.ownerRouter);
owner.use('/finance', financeRoutes.ownerRouter);
owner.use('/uploads', uploadsRoutes.ownerRouter);
app.use('/api/owner', owner);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
