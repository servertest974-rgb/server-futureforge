const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const { seedSchemes } = require('./seedSchemes');
const Counter = require('./models/Counter');
const QuickRegistration = require('./models/QuickRegistration');
const Registration = require('./models/Registration');
const Scheme = require('./models/Scheme');
const Newsletter = require('./models/Newsletter');
const JobListing = require('./models/JobListing');
const BlogPost = require('./models/BlogPost');
const Initiative = require('./models/Initiative');
const EventItem = require('./models/EventItem');
const { ensureAdminSeedData } = require('./utils/adminSeed');
const volunteerRoutes = require('./routes/volunteerRoutes');
const surveyRoutes = require('./routes/surveyRoutes');
const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const uploadRoutes = require('./routes/uploadRoutes');
const formSubmissionsRoutes = require('./routes/formSubmissionsRoutes');
const publicFeedsRoutes = require('./routes/publicFeedsRoutes');
const {
  ALLOWED_EMAIL_RE,
  normalizeMobileNumber,
  sanitizeDetails,
  verifyAttachmentList,
  parseOptionalAge,
} = require('./utils/formValidation');

const app = express();

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:3000')
  .split(',')
  .map((s) => s.trim());

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      return cb(null, true);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));

const escapeRegex = (val) => String(val || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const REGISTRATION_CATEGORIES = [
  'Member Registration',
  'Student Registration',
  'Job Seeker Registration',
  'Employer Registration',
  'Job Vacancy Posting',
  'Skill Development Registration',
  'Women Empowerment Registration',
  'Entrepreneurship Registration',
  'Volunteer Registration',
  'Village Representative Registration',
  'Mentor Registration',
  'Partnership Registration',
  'Health Awareness Registration',
  'Legal Awareness Registration',
  'Government Scheme Registration',
  'Local Talent Registration',
  'Event Registration',
  'Newsletter Subscription',
];
const REGISTRATION_INTERESTS = [
  'Education',
  'Employment',
  'Skill Development',
  'Women Empowerment',
  'Entrepreneurship',
  'Volunteering',
  'Rural Development',
  'Health Awareness',
  'Legal Awareness',
  'Government Schemes',
  'Local Talent',
  'Youth Leadership',
  'Other',
];

let connectedByApp = false;
let schemesChecked = false;

const ensureServerlessDb = async ({ seedIfEmpty = false } = {}) => {
  if (mongoose.connection.readyState !== 1) {
    connectedByApp = true;
    await connectDB();
  }
  if (seedIfEmpty && connectedByApp && !schemesChecked && mongoose.connection.readyState === 1) {
    schemesChecked = true;
    const schemeCount = await Scheme.countDocuments();
    if (schemeCount === 0) {
      await seedSchemes({ skipConnect: true, closeAfter: false });
    }
  }
};

const tryEnsureDbForStatus = async () => {
  if (mongoose.connection.readyState === 1 || !process.env.MONGODB_URI) {
    return;
  }
  try {
    await ensureServerlessDb({ seedIfEmpty: false });
  } catch (err) {
    console.error('Status DB connection check failed:', err.message);
  }
};

// 0. Root & API Entry (prevents 404 on bare deployment URL)
app.get(['/', '/api'], async (req, res) => {
  await tryEnsureDbForStatus();
  res.json({
    success: true,
    service: 'Future Forge API',
    status: 'running',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    health: '/api/health',
    timestamp: new Date().toISOString(),
  });
});

// 1. Health Check
app.get('/api/health', async (req, res) => {
  await tryEnsureDbForStatus();
  res.json({
    success: true,
    service: 'Future Forge API',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString(),
  });
});

// Ensure MongoDB connection and initial schemes on serverless cold starts
app.use('/api', async (req, res, next) => {
  try {
    await ensureServerlessDb({ seedIfEmpty: req.path.startsWith('/schemes') });
    return next();
  } catch (err) {
    console.error('Database connection error:', err.message);
    return res.status(503).json({
      success: false,
      message: 'Database connection unavailable',
    });
  }
});

// 2. Quick Registration Endpoint
app.post('/api/quick-registration', async (req, res, next) => {
  try {
    const category = String(req.body.category || '').trim();
    const fullName = String(req.body.fullName || '').trim();
    const mobile = String(req.body.mobile || '').trim();

    if (!category || !fullName || !mobile) {
      return res.status(400).json({
        success: false,
        message: 'Category, full name, and mobile number are required.',
      });
    }

    const registrationId = await Counter.getNextRegistrationId();
    const record = await QuickRegistration.create({
      registrationId,
      category,
      fullName,
      mobile,
    });

    res.status(201).json({
      success: true,
      registrationId: record.registrationId,
      registration: record,
    });
  } catch (err) {
    next(err);
  }
});

// 3. Full public registration form (supports all category-specific registration forms + file attachments)
app.post('/api/registrations', async (req, res, next) => {
  try {
    const {
      formCode = '',
      category,
      fullName,
      gender = '',
      dateOfBirth = '',
      age = '',
      mobile,
      whatsappNumber = '',
      email = '',
      state = '',
      district = '',
      cityBlock = '',
      qualification = '',
      areasOfInterest = [],
      details = {},
      attachments = [],
      agreedToTerms,
    } = req.body;

    const cleanName = String(fullName || '').trim();
    const cleanMobile = normalizeMobileNumber(mobile);
    const cleanWhatsapp = whatsappNumber ? normalizeMobileNumber(whatsappNumber) : '';
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanInterests = Array.isArray(areasOfInterest)
      ? [...new Set(areasOfInterest.map((value) => String(value).trim()).filter(Boolean))]
      : [];
    const parsedDate = dateOfBirth ? new Date(dateOfBirth) : null;
    const parsedAge = parseOptionalAge(age);

    if (!REGISTRATION_CATEGORIES.includes(category)) {
      return res.status(400).json({ success: false, message: 'Please select a valid registration type.' });
    }
    if (!cleanName || cleanName.length > 160) {
      return res.status(400).json({ success: false, message: 'Please provide a name up to 160 characters.' });
    }
    if (!/^\d{10}$/.test(cleanMobile)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid 10-digit mobile number.' });
    }
    if (cleanWhatsapp && !/^\d{10}$/.test(cleanWhatsapp)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid 10-digit WhatsApp number.' });
    }
    if (gender && !['Female', 'Male', 'Other', 'Prefer not to say'].includes(gender)) {
      return res.status(400).json({ success: false, message: 'Please select a valid gender.' });
    }
    if (dateOfBirth && (!parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate > new Date())) {
      return res.status(400).json({ success: false, message: 'Please provide a valid date of birth.' });
    }
    if (Number.isNaN(parsedAge)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid age between 1 and 120.' });
    }
    if (cleanEmail && !ALLOWED_EMAIL_RE.test(cleanEmail)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
    }
    if (!Array.isArray(areasOfInterest) || cleanInterests.some((value) => !REGISTRATION_INTERESTS.includes(value))) {
      return res.status(400).json({ success: false, message: 'Please select valid areas of interest.' });
    }
    if (agreedToTerms !== true) {
      return res.status(400).json({ success: false, message: 'Please agree to the Terms & Privacy Policy.' });
    }

    const cleanAttachments = await verifyAttachmentList(attachments);
    const cleanDetails = sanitizeDetails(details);
    const registrationId = await Counter.getNextRegistrationId();

    const record = await Registration.create({
      registrationId,
      formCode: String(formCode || '').trim().slice(0, 24),
      category,
      fullName: cleanName,
      gender: gender || '',
      dateOfBirth: parsedDate,
      age: parsedAge,
      mobile: cleanMobile,
      whatsappNumber: cleanWhatsapp,
      email: cleanEmail,
      state: String(state).trim().slice(0, 100),
      district: String(district).trim().slice(0, 100),
      cityBlock: String(cityBlock).trim().slice(0, 120),
      qualification: String(qualification).trim().slice(0, 120),
      areasOfInterest: cleanInterests,
      details: cleanDetails,
      attachments: cleanAttachments,
      agreedToTerms,
    });

    res.status(201).json({ success: true, registrationId, item: record });
  } catch (err) {
    next(err);
  }
});

// 4. Filterable Government Schemes Endpoint
app.get('/api/schemes', async (req, res, next) => {
  try {
    const { q, state, category } = req.query;
    const filter = {};

    if (state && state !== 'All') {
      filter.$or = [{ state }, { state: 'All India' }];
    }
    if (category && category !== 'All') {
      filter.category = category;
    }
    if (q && String(q).trim()) {
      const rx = { $regex: escapeRegex(String(q).trim()), $options: 'i' };
      const textCond = [
        { title: rx },
        { titleHi: rx },
        { description: rx },
        { descriptionHi: rx },
        { ministry: rx },
      ];
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: textCond }];
        delete filter.$or;
      } else {
        filter.$or = textCond;
      }
    }

    const schemes = await Scheme.find(filter).sort({ createdAt: -1 });
    res.json({ success: true, count: schemes.length, schemes });
  } catch (err) {
    next(err);
  }
});

// 5. Newsletter Subscription Endpoint (Footer Email + Form 19 Full Details)
app.post('/api/newsletter', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const fullName = String(req.body.fullName || '').trim().slice(0, 120);
    const whatsappNumber = req.body.whatsappNumber ? normalizeMobileNumber(req.body.whatsappNumber) : '';
    const areaOfInterest = String(req.body.areaOfInterest || '').trim().slice(0, 120);
    const consent = req.body.consent !== false && req.body.agreedToTerms !== false;

    if (!email || !ALLOWED_EMAIL_RE.test(email)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address.',
      });
    }
    if (whatsappNumber && !/^\d{10}$/.test(whatsappNumber)) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid 10-digit WhatsApp number.',
      });
    }
    if (!consent) {
      return res.status(400).json({
        success: false,
        message: 'Please agree to receive updates.',
      });
    }

    const existing = await Newsletter.findOne({ email });
    if (existing) {
      if (fullName || whatsappNumber || areaOfInterest) {
        if (fullName) existing.fullName = fullName;
        if (whatsappNumber) existing.whatsappNumber = whatsappNumber;
        if (areaOfInterest) existing.areaOfInterest = areaOfInterest;
        existing.status = 'Active';
        await existing.save();
      }
      return res.json({
        success: true,
        alreadySubscribed: true,
        message: 'You are already subscribed to Future Forge updates.',
        subscription: existing,
      });
    }

    const sub = await Newsletter.create({
      fullName,
      email,
      whatsappNumber,
      areaOfInterest,
      consent: true,
    });
    res.status(201).json({
      success: true,
      message: 'Subscribed successfully to Future Forge updates.',
      subscription: sub,
    });
  } catch (err) {
    next(err);
  }
});

// 6. Public Read Feeds for Admin-Managed Content
app.get('/api/jobs', async (req, res, next) => {
  try {
    await ensureAdminSeedData(mongoose.connection);
    const jobs = await JobListing.find({ status: 'Open' }).sort({ createdAt: -1 }).lean();
    res.json({ success: true, count: jobs.length, jobs });
  } catch (err) {
    next(err);
  }
});

app.get('/api/blog', async (req, res, next) => {
  try {
    await ensureAdminSeedData(mongoose.connection);
    const posts = await BlogPost.find({ status: 'Published' }).sort({ publishedAt: -1, createdAt: -1 }).lean();
    res.json({ success: true, count: posts.length, posts });
  } catch (err) {
    next(err);
  }
});

app.get('/api/initiatives', async (req, res, next) => {
  try {
    await ensureAdminSeedData(mongoose.connection);
    const initiatives = await Initiative.find().sort({ createdAt: -1 }).lean();
    res.json({ success: true, count: initiatives.length, initiatives });
  } catch (err) {
    next(err);
  }
});

app.get('/api/events', async (req, res, next) => {
  try {
    await ensureAdminSeedData(mongoose.connection);
    const events = await EventItem.find().sort({ eventDate: 1 }).lean();
    res.json({ success: true, count: events.length, events });
  } catch (err) {
    next(err);
  }
});

// 7. Volunteer Survey, Uploads, Dedicated Form Submissions, Public Feeds & Auth APIs
app.use('/api/uploads', uploadRoutes);
app.use('/api', publicFeedsRoutes);
app.use('/api', formSubmissionsRoutes);
app.use('/api/volunteers/surveys', surveyRoutes);
app.use('/api/volunteers', volunteerRoutes);

// 8. Unified Citizen / Volunteer Portal Authentication API
app.use('/api/auth', authRoutes);

// 9. Admin Dashboard Routes
app.use('/api/admin', adminRoutes);

app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route not found: ${req.originalUrl}` });
});

app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(err.statusCode || 500).json({
    success: false,
    message: err.message || 'Internal server error',
  });
});

module.exports = app;
