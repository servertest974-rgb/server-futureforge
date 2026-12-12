const express = require('express');
const mongoose = require('mongoose');
const Counter = require('../models/Counter');
const QuickRegistration = require('../models/QuickRegistration');
const Registration = require('../models/Registration');
const Scheme = require('../models/Scheme');
const Newsletter = require('../models/Newsletter');
const AdminUser = require('../models/AdminUser');
const Volunteer = require('../models/Volunteer');
const FamilySurvey = require('../models/FamilySurvey');
const JobListing = require('../models/JobListing');
const BlogPost = require('../models/BlogPost');
const Initiative = require('../models/Initiative');
const EventItem = require('../models/EventItem');
const MediaItem = require('../models/MediaItem');
const SiteSetting = require('../models/SiteSetting');
const UpdateBroadcast = require('../models/UpdateBroadcast');
const ContactInquiry = require('../models/ContactInquiry');
const SupportPledge = require('../models/SupportPledge');
const JobVacancy = require('../models/JobVacancy');
const GuestBlogSubmission = require('../models/GuestBlogSubmission');
const BlogComment = require('../models/BlogComment');
const UploadedFile = require('../models/UploadedFile');
const { hashPassword, verifyPassword, signToken, requireAdmin } = require('../utils/adminAuth');
const { ensureAdminSeedData } = require('../utils/adminSeed');
const { validateVolunteerPayload } = require('../utils/volunteerValidation');
const { buildSurveyWorkbookBuffer } = require('../utils/surveyWorkbook');
const { buildDatasetWorkbookBuffer } = require('../utils/adminExportWorkbook');
const { computeSurveyStats } = require('./surveyRoutes');
const adminSubmissionsRoutes = require('./adminSubmissionsRoutes');

const COORD_ROLES = ['Super Admin', 'Coordinator'];
const EDITOR_ROLES = ['Super Admin', 'Editor'];
const WRITE_ROLES = ['Super Admin', 'Coordinator', 'Editor'];
const SUPER_ROLES = ['Super Admin'];

const router = express.Router();

const escapeRegex = (val) => String(val || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const sanitizeCsvCell = (val) => {
  const raw = String(val ?? '').replace(/\r?\n/g, ' ');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
};
const slugify = (val) =>
  String(val || 'post')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || `post-${Date.now()}`;

const classifyCategory = (item) => {
  const cat = String(item.category || '').toLowerCase();
  const gender = String(item.gender || '').toLowerCase();
  return {
    isStudent: cat.includes('student'),
    isJobSeeker: cat.includes('job seeker'),
    isEmployer: cat.includes('employer'),
    isWoman: gender === 'female' || cat.includes('women'),
    isVolunteer: cat.includes('volunteer'),
    isMentor: cat.includes('mentor'),
    isVillageRep: cat.includes('village') || cat.includes('rural'),
    isMemberGroup:
      cat.includes('member') ||
      cat.includes('volunteer') ||
      cat.includes('mentor') ||
      cat.includes('village') ||
      cat.includes('partner'),
  };
};

const normalizeUnifiedRegistration = (doc, source) => {
  const detailsObj = doc.details && typeof doc.details === 'object' ? doc.details : {};
  const village = String(
    detailsObj.villageName || detailsObj.gramPanchayat || detailsObj.village || doc.villageName || ''
  ).trim();
  return {
    _id: String(doc._id),
    source,
    formCode: doc.formCode || '',
    registrationId: doc.volunteerId || doc.registrationId,
    category: doc.category || (source === 'volunteer' ? 'Volunteer Registration' : ''),
    fullName: doc.fullName,
    gender: doc.gender || '',
    dateOfBirth: doc.dateOfBirth || null,
    age: doc.age ?? null,
    mobile: doc.mobile || '',
    whatsappNumber: doc.whatsappNumber || '',
    email: doc.email || '',
    state: doc.state || '',
    district: doc.district || '',
    cityBlock: doc.cityBlock || '',
    village,
    qualification: doc.qualification || '',
    areasOfInterest: Array.isArray(doc.areasOfInterest) ? doc.areasOfInterest : [],
    details: doc.details || {},
    attachments: Array.isArray(doc.attachments) ? doc.attachments : [],
    assignedRole: doc.assignedRole || '',
    status: doc.status || 'Pending',
    loginApproved: source === 'volunteer' ? Boolean(doc.loginApproved) : undefined,
    loginApprovalStatus:
      source === 'volunteer' ? doc.loginApprovalStatus || (doc.loginApproved ? 'Approved' : 'Pending') : undefined,
    approvedBy: doc.approvedBy || '',
    adminNotes: doc.adminNotes || '',
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
};

const fetchCombinedRegistrations = async () => {
  const [fullDocs, quickDocs, volunteerDocs] = await Promise.all([
    Registration.find().sort({ createdAt: -1 }).lean(),
    QuickRegistration.find().sort({ createdAt: -1 }).lean(),
    Volunteer.find().sort({ createdAt: -1 }).lean(),
  ]);
  return [
    ...volunteerDocs.map((d) => normalizeUnifiedRegistration(d, 'volunteer')),
    ...fullDocs.map((d) => normalizeUnifiedRegistration(d, 'full')),
    ...quickDocs.map((d) => normalizeUnifiedRegistration(d, 'quick')),
  ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
};

const buildCrudRouter = (
  Model,
  { sort = { createdAt: -1 }, normalizeCreate, normalizeUpdate, writeRoles = WRITE_ROLES } = {}
) => {
  const sub = express.Router();

  sub.get('/', async (req, res, next) => {
    try {
      const filter = {};
      const q = String(req.query.q || '').trim();
      const status = String(req.query.status || '').trim();
      const category = String(req.query.category || '').trim();
      if (status && status !== 'All') filter.status = status;
      if (category && category !== 'All') filter.category = category;
      if (q) {
        const rx = { $regex: escapeRegex(q), $options: 'i' };
        filter.$or = [{ titleEn: rx }, { titleHi: rx }, { title: rx }, { companyEn: rx }, { locationEn: rx }];
      }
      const items = await Model.find(filter).sort(sort).lean();
      res.json({ success: true, count: items.length, items });
    } catch (err) {
      next(err);
    }
  });

  sub.post('/', requireAdmin(writeRoles), async (req, res, next) => {
    try {
      const payload = normalizeCreate ? await normalizeCreate(req.body) : req.body;
      const item = await Model.create(payload);
      res.status(201).json({ success: true, item });
    } catch (err) {
      if (err.name === 'ValidationError' || err.code === 11000) {
        err.statusCode = 400;
      }
      next(err);
    }
  });

  sub.patch('/:id', requireAdmin(writeRoles), async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ success: false, message: 'Invalid record identifier.' });
      }
      const rawBody = { ...req.body };
      delete rawBody._id;
      delete rawBody.__v;
      delete rawBody.createdAt;
      delete rawBody.updatedAt;
      const updates = normalizeUpdate ? await normalizeUpdate(rawBody) : rawBody;
      const item = await Model.findByIdAndUpdate(req.params.id, updates, {
        new: true,
        runValidators: true,
      }).lean();
      if (!item) {
        return res.status(404).json({ success: false, message: 'Record not found.' });
      }
      res.json({ success: true, item });
    } catch (err) {
      if (err.name === 'ValidationError') {
        err.statusCode = 400;
      }
      next(err);
    }
  });

  sub.delete('/:id', requireAdmin(writeRoles), async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ success: false, message: 'Invalid record identifier.' });
      }
      const deleted = await Model.findByIdAndDelete(req.params.id).lean();
      if (!deleted) {
        return res.status(404).json({ success: false, message: 'Record not found.' });
      }
      res.json({ success: true, deletedId: req.params.id });
    } catch (err) {
      next(err);
    }
  });

  return sub;
};

// Public Auth Routes
router.post('/login', async (req, res, next) => {
  try {
    await ensureAdminSeedData(mongoose.connection);
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }

    const user = await AdminUser.findOne({ email });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }
    if (user.status !== 'Active') {
      return res.status(403).json({ success: false, message: 'This admin account is inactive.' });
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = signToken({ sub: String(user._id), role: user.role, email: user.email });
    res.json({
      success: true,
      token,
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        avatar: user.avatar,
        lastLoginAt: user.lastLoginAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

// All routes below require authenticated Admin session
router.use(requireAdmin());
router.use(adminSubmissionsRoutes);

router.get('/me', (req, res) => {
  res.json({ success: true, user: req.admin });
});

router.patch('/profile', async (req, res, next) => {
  try {
    const user = await AdminUser.findById(req.admin._id);
    if (!user) return res.status(404).json({ success: false, message: 'Admin profile not found.' });

    if (req.body.name) user.name = String(req.body.name).trim().slice(0, 100);
    if (req.body.avatar) user.avatar = String(req.body.avatar).trim();

    if (req.body.newPassword) {
      if (!verifyPassword(String(req.body.currentPassword || ''), user.passwordHash)) {
        return res.status(400).json({ success: false, message: 'Current password is incorrect.' });
      }
      if (String(req.body.newPassword).length < 6) {
        return res.status(400).json({ success: false, message: 'New password must be at least 6 characters.' });
      }
      user.passwordHash = hashPassword(String(req.body.newPassword));
    }

    await user.save();
    res.json({
      success: true,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatar: user.avatar,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Dashboard Overview KPIs, 30-Day Trends & Category Breakdown
router.get('/overview', async (req, res, next) => {
  try {
    await ensureAdminSeedData(mongoose.connection);

    const [
      registrations,
      openJobs,
      publishedBlogs,
      activeInitiatives,
      upcomingEvents,
      newsletterCount,
      adminUsersCount,
      pendingVolunteers,
      pendingVolunteerApprovals,
    ] = await Promise.all([
      fetchCombinedRegistrations(),
      JobListing.countDocuments({ status: 'Open' }),
      BlogPost.countDocuments({ status: 'Published' }),
      Initiative.countDocuments({ status: 'Active' }),
      EventItem.countDocuments({ status: 'Upcoming' }),
      Newsletter.countDocuments(),
      AdminUser.countDocuments({ status: 'Active' }),
      Volunteer.find({ loginApproved: { $ne: true }, loginApprovalStatus: { $ne: 'Rejected' }, status: { $ne: 'Rejected' } })
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
      Volunteer.countDocuments({ loginApproved: { $ne: true }, loginApprovalStatus: { $ne: 'Rejected' }, status: { $ne: 'Rejected' } }),
    ]);

    const stats = {
      totalRegistrations: registrations.length,
      students: 0,
      jobSeekers: 0,
      employers: 0,
      womenRegistered: 0,
      volunteers: 0,
      mentors: 0,
      villageReps: 0,
    };

    const breakdownCounts = {
      students: 0,
      jobSeekers: 0,
      women: 0,
      volunteers: 0,
      others: 0,
    };

    for (const item of registrations) {
      const c = classifyCategory(item);
      if (c.isStudent) stats.students += 1;
      if (c.isJobSeeker) stats.jobSeekers += 1;
      if (c.isEmployer) stats.employers += 1;
      if (c.isWoman) stats.womenRegistered += 1;
      if (c.isVolunteer) stats.volunteers += 1;
      if (c.isMentor) stats.mentors += 1;
      if (c.isVillageRep) stats.villageReps += 1;

      if (c.isStudent) breakdownCounts.students += 1;
      else if (c.isJobSeeker) breakdownCounts.jobSeekers += 1;
      else if (c.isWoman) breakdownCounts.women += 1;
      else if (c.isVolunteer) breakdownCounts.volunteers += 1;
      else breakdownCounts.others += 1;
    }

    // Build 30-day trend window ending today
    const now = new Date();
    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const dayMap = new Map();
    const days = [];

    for (let offset = 29; offset >= 0; offset -= 1) {
      const d = new Date(todayUtc.getTime() - offset * 86400000);
      const iso = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'UTC' });
      const point = { date: iso, label, dailyCount: 0, cumulativeCount: 0 };
      days.push(point);
      dayMap.set(iso, point);
    }

    const windowStart = new Date(todayUtc.getTime() - 29 * 86400000);
    let baseline = 0;
    for (const item of registrations) {
      const created = item.createdAt ? new Date(item.createdAt) : null;
      if (!created || Number.isNaN(created.getTime())) continue;
      if (created < windowStart) {
        baseline += 1;
      } else {
        const key = created.toISOString().slice(0, 10);
        const bucket = dayMap.get(key);
        if (bucket) bucket.dailyCount += 1;
      }
    }

    let running = baseline;
    for (const day of days) {
      running += day.dailyCount;
      day.cumulativeCount = running;
    }

    const total = stats.totalRegistrations || 0;
    const pct = (count) => (total > 0 ? Number(((count / total) * 100).toFixed(1)) : 0);

    const categoryBreakdown = [
      { key: 'students', label: 'Students', labelHi: 'विद्यार्थी', count: breakdownCounts.students, percentage: pct(breakdownCounts.students), color: '#2563EB' },
      { key: 'jobSeekers', label: 'Job Seekers', labelHi: 'रोजगार इच्छुक', count: breakdownCounts.jobSeekers, percentage: pct(breakdownCounts.jobSeekers), color: '#F26522' },
      { key: 'women', label: 'Women', labelHi: 'महिलाएँ', count: breakdownCounts.women, percentage: pct(breakdownCounts.women), color: '#EC4899' },
      { key: 'volunteers', label: 'Volunteers', labelHi: 'स्वयंसेवक', count: breakdownCounts.volunteers, percentage: pct(breakdownCounts.volunteers), color: '#0B2C52' },
      { key: 'others', label: 'Others', labelHi: 'अन्य', count: breakdownCounts.others, percentage: pct(breakdownCounts.others), color: '#16A34A' },
    ];

    res.json({
      success: true,
      lastUpdated: new Date().toISOString(),
      stats,
      counts: {
        openJobs,
        publishedBlogs,
        activeInitiatives,
        upcomingEvents,
        newsletterSubscribers: newsletterCount,
        adminUsers: adminUsersCount,
        pendingVolunteerApprovals,
      },
      trends30Days: days,
      categoryBreakdown,
      pendingVolunteers,
      recentRegistrations: registrations.slice(0, 8),
    });
  } catch (err) {
    next(err);
  }
});

// Registrations & Members Directory (supports Category, Status, Source, Group + State/District/Block geographic filters)
router.get('/registrations', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    const category = String(req.query.category || '').trim();
    const status = String(req.query.status || '').trim();
    const source = String(req.query.source || 'all').trim();
    const group = String(req.query.group || 'all').trim();
    const state = String(req.query.state || '').trim();
    const district = String(req.query.district || '').trim();
    const block = String(req.query.block || '').trim();
    const village = String(req.query.village || '').trim();

    let items = await fetchCombinedRegistrations();

    if (source === 'full' || source === 'quick' || source === 'volunteer') {
      items = items.filter((item) => item.source === source);
    }
    if (group === 'members') {
      items = items.filter((item) => classifyCategory(item).isMemberGroup);
    }

    const states = [...new Set(items.map((i) => i.state).filter(Boolean))].sort();
    const districtsScope = state && state !== 'All'
      ? items.filter((i) => i.state.toLowerCase() === state.toLowerCase())
      : items;
    const districts = [...new Set(districtsScope.map((i) => i.district).filter(Boolean))].sort();
    const blocksScope = district && district !== 'All'
      ? districtsScope.filter((i) => i.district.toLowerCase() === district.toLowerCase())
      : districtsScope;
    const blocks = [...new Set(blocksScope.map((i) => i.cityBlock).filter(Boolean))].sort();
    const villagesScope = block && block !== 'All'
      ? blocksScope.filter((i) => (i.cityBlock || '').toLowerCase() === block.toLowerCase())
      : blocksScope;
    const villages = [...new Set(villagesScope.map((i) => i.village || i.cityBlock).filter(Boolean))].sort();

    if (state && state !== 'All') {
      items = items.filter((item) => item.state.toLowerCase() === state.toLowerCase());
    }
    if (district && district !== 'All') {
      items = items.filter((item) => item.district.toLowerCase() === district.toLowerCase());
    }
    if (block && block !== 'All') {
      items = items.filter((item) => (item.cityBlock || '').toLowerCase() === block.toLowerCase());
    }
    if (village && village !== 'All') {
      items = items.filter(
        (item) =>
          (item.village || '').toLowerCase() === village.toLowerCase() ||
          (item.cityBlock || '').toLowerCase() === village.toLowerCase()
      );
    }
    if (category && category !== 'All') {
      items = items.filter((item) => item.category.toLowerCase().includes(category.toLowerCase()));
    }
    if (status && status !== 'All') {
      items = items.filter((item) => item.status === status);
    }
    if (q) {
      items = items.filter(
        (item) =>
          item.fullName.toLowerCase().includes(q) ||
          item.registrationId.toLowerCase().includes(q) ||
          item.mobile.toLowerCase().includes(q) ||
          item.email.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.district.toLowerCase().includes(q) ||
          (item.cityBlock || '').toLowerCase().includes(q) ||
          (item.village || '').toLowerCase().includes(q) ||
          (item.state || '').toLowerCase().includes(q)
      );
    }

    res.json({
      success: true,
      count: items.length,
      geoOptions: { states, districts, blocks, villages },
      items,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/registrations', requireAdmin(COORD_ROLES), async (req, res, next) => {
  try {
    const fullName = String(req.body.fullName || '').trim();
    const category = String(req.body.category || 'Member Registration').trim();
    const mobile = String(req.body.mobile || '').trim();
    if (!fullName || !mobile) {
      return res.status(400).json({ success: false, message: 'Full name and mobile are required.' });
    }
    const registrationId = await Counter.getNextRegistrationId();
    const created = await Registration.create({
      registrationId,
      category,
      fullName,
      gender: String(req.body.gender || '').trim(),
      mobile,
      email: String(req.body.email || '').trim().toLowerCase(),
      state: String(req.body.state || '').trim(),
      district: String(req.body.district || '').trim(),
      cityBlock: String(req.body.cityBlock || '').trim(),
      qualification: String(req.body.qualification || '').trim(),
      areasOfInterest: Array.isArray(req.body.areasOfInterest) ? req.body.areasOfInterest : [],
      agreedToTerms: true,
      status: req.body.status || 'Approved',
      adminNotes: String(req.body.adminNotes || '').trim(),
    });
    res.status(201).json({ success: true, item: normalizeUnifiedRegistration(created.toObject(), 'full') });
  } catch (err) {
    next(err);
  }
});

router.patch('/registrations/:source/:id', requireAdmin(COORD_ROLES), async (req, res, next) => {
  try {
    const { source, id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid registration ID.' });
    }
    const Model =
      source === 'quick'
        ? QuickRegistration
        : source === 'full'
        ? Registration
        : source === 'volunteer'
        ? Volunteer
        : null;
    if (!Model) {
      return res.status(400).json({ success: false, message: 'Invalid registration source.' });
    }
    const updates = {};
    if (req.body.status) {
      const nextStatus = String(req.body.status).trim();
      updates.status =
        source === 'volunteer' && nextStatus === 'Approved'
          ? 'Verified'
          : source === 'volunteer' && nextStatus === 'Reviewed'
          ? 'Pending'
          : nextStatus;
      if (source === 'volunteer' && (updates.status === 'Verified' || updates.status === 'Active')) {
        updates.verifiedAt = new Date();
      }
    }
    if (req.body.adminNotes !== undefined) updates.adminNotes = String(req.body.adminNotes).trim();
    if (source === 'volunteer') {
      if (req.body.assignedRole) updates.assignedRole = String(req.body.assignedRole).trim();
      if (typeof req.body.loginApproved === 'boolean') {
        updates.loginApproved = req.body.loginApproved;
        updates.loginApprovalStatus = req.body.loginApproved ? 'Approved' : 'Rejected';
        if (req.body.loginApproved) {
          updates.approvedBy = req.admin.name;
          updates.approvedAt = new Date();
          updates.rejectionReason = '';
          if (!updates.status) updates.status = 'Verified';
        }
      }
    }

    const updated = await Model.findByIdAndUpdate(id, updates, { new: true, runValidators: true }).lean();
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Registration record not found.' });
    }
    res.json({ success: true, item: normalizeUnifiedRegistration(updated, source) });
  } catch (err) {
    if (err.name === 'ValidationError') err.statusCode = 400;
    next(err);
  }
});

router.delete('/registrations/:source/:id', requireAdmin(COORD_ROLES), async (req, res, next) => {
  try {
    const { source, id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid registration ID.' });
    }
    const Model =
      source === 'quick'
        ? QuickRegistration
        : source === 'full'
        ? Registration
        : source === 'volunteer'
        ? Volunteer
        : null;
    if (!Model) {
      return res.status(400).json({ success: false, message: 'Invalid registration source.' });
    }
    const deleted = await Model.findByIdAndDelete(id).lean();
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Registration record not found.' });
    }
    res.json({ success: true, deletedId: id });
  } catch (err) {
    next(err);
  }
});

// Dedicated Volunteer Management & Login Approval (Admin)
router.get('/volunteers', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    const state = String(req.query.state || '').trim();
    const status = String(req.query.status || '').trim();
    const approval = String(req.query.loginApprovalStatus || req.query.approval || 'All').trim();
    const filter = {};
    if (state && state !== 'All') filter.state = state;
    if (status && status !== 'All') filter.status = status;
    if (approval && approval !== 'All') {
      if (approval === 'Pending') {
        filter.loginApproved = { $ne: true };
        filter.loginApprovalStatus = { $ne: 'Rejected' };
      } else if (approval === 'Approved') {
        filter.loginApproved = true;
      } else if (approval === 'Rejected') {
        filter.loginApprovalStatus = 'Rejected';
      }
    }

    const [filteredDocs, allTotal, pendingCount, approvedCount, rejectedCount] = await Promise.all([
      Volunteer.find(filter).sort({ createdAt: -1 }).lean(),
      Volunteer.countDocuments(),
      Volunteer.countDocuments({ loginApproved: { $ne: true }, loginApprovalStatus: { $ne: 'Rejected' } }),
      Volunteer.countDocuments({ loginApproved: true }),
      Volunteer.countDocuments({ loginApprovalStatus: 'Rejected' }),
    ]);

    let items = filteredDocs;
    if (q) {
      items = items.filter(
        (v) =>
          v.fullName.toLowerCase().includes(q) ||
          v.volunteerId.toLowerCase().includes(q) ||
          v.mobile.includes(q) ||
          v.district.toLowerCase().includes(q) ||
          v.cityBlock.toLowerCase().includes(q)
      );
    }
    res.json({
      success: true,
      count: items.length,
      counts: {
        total: allTotal,
        pendingApproval: pendingCount,
        approved: approvedCount,
        rejected: rejectedCount,
      },
      items,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/volunteers', requireAdmin(COORD_ROLES), async (req, res, next) => {
  try {
    const check = validateVolunteerPayload(req.body, { requireTerms: false });
    if (!check.valid) {
      return res.status(400).json({ success: false, message: check.message });
    }
    const exists = await Volunteer.findOne({ mobile: check.value.mobile }).lean();
    if (exists) {
      return res.status(409).json({
        success: false,
        message: `Volunteer already registered with ID ${exists.volunteerId}.`,
      });
    }
    const volunteerId = await Counter.getNextVolunteerId();
    const autoApprove = req.body.loginApproved !== false;
    const item = await Volunteer.create({
      ...check.value,
      volunteerId,
      registrationId: volunteerId,
      status: req.body.status || 'Verified',
      loginApproved: autoApprove,
      loginApprovalStatus: autoApprove ? 'Approved' : 'Pending',
      approvedBy: autoApprove ? req.admin.name : '',
      approvedAt: autoApprove ? new Date() : null,
      assignedRole: String(req.body.assignedRole || 'Field Volunteer').trim(),
      assignedDistrict: String(req.body.assignedDistrict || check.value.district).trim(),
      adminNotes: String(req.body.adminNotes || '').trim(),
      verifiedAt: new Date(),
    });
    res.status(201).json({ success: true, item });
  } catch (err) {
    next(err);
  }
});

router.post('/volunteers/:id/approve-login', requireAdmin(COORD_ROLES), async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid volunteer ID.' });
    }
    const volunteer = await Volunteer.findById(req.params.id);
    if (!volunteer) {
      return res.status(404).json({ success: false, message: 'Volunteer not found.' });
    }

    volunteer.loginApproved = true;
    volunteer.loginApprovalStatus = 'Approved';
    volunteer.approvedBy = req.admin.name;
    volunteer.approvedAt = new Date();
    volunteer.rejectionReason = '';
    volunteer.verifiedAt = volunteer.verifiedAt || new Date();
    if (volunteer.status === 'Pending' || volunteer.status === 'Rejected') {
      volunteer.status = req.body.status || 'Active';
    }
    if (req.body.assignedRole) volunteer.assignedRole = String(req.body.assignedRole).trim();
    if (req.body.assignedDistrict) volunteer.assignedDistrict = String(req.body.assignedDistrict).trim();
    if (req.body.adminNotes !== undefined) volunteer.adminNotes = String(req.body.adminNotes).trim();

    await volunteer.save();
    res.json({
      success: true,
      message: `Volunteer login approved for ${volunteer.volunteerId}.`,
      item: volunteer.toObject(),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/volunteers/:id/reject-login', requireAdmin(COORD_ROLES), async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid volunteer ID.' });
    }
    const volunteer = await Volunteer.findById(req.params.id);
    if (!volunteer) {
      return res.status(404).json({ success: false, message: 'Volunteer not found.' });
    }

    const isRevoke = req.body.action === 'revoke';
    volunteer.loginApproved = false;
    volunteer.loginApprovalStatus = isRevoke ? 'Pending' : 'Rejected';
    volunteer.rejectionReason = String(req.body.reason || req.body.rejectionReason || '').trim();
    volunteer.status = isRevoke ? 'Pending' : 'Rejected';
    if (req.body.adminNotes !== undefined) volunteer.adminNotes = String(req.body.adminNotes).trim();

    await volunteer.save();
    res.json({
      success: true,
      message: isRevoke
        ? `Volunteer login access revoked for ${volunteer.volunteerId}.`
        : `Volunteer login rejected for ${volunteer.volunteerId}.`,
      item: volunteer.toObject(),
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/volunteers/:id', requireAdmin(COORD_ROLES), async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid volunteer ID.' });
    }
    const updates = {};
    if (req.body.status) {
      updates.status = String(req.body.status).trim();
      if (updates.status === 'Verified' || updates.status === 'Active') {
        updates.verifiedAt = new Date();
      }
    }
    if (typeof req.body.loginApproved === 'boolean') {
      updates.loginApproved = req.body.loginApproved;
      updates.loginApprovalStatus = req.body.loginApproved
        ? 'Approved'
        : req.body.loginApprovalStatus || 'Pending';
      if (req.body.loginApproved) {
        updates.approvedBy = req.admin.name;
        updates.approvedAt = new Date();
        updates.rejectionReason = '';
      }
    }
    if (req.body.rejectionReason !== undefined) {
      updates.rejectionReason = String(req.body.rejectionReason).trim();
    }
    if (req.body.assignedRole !== undefined) updates.assignedRole = String(req.body.assignedRole).trim();
    if (req.body.assignedDistrict !== undefined) updates.assignedDistrict = String(req.body.assignedDistrict).trim();
    if (req.body.availability !== undefined) updates.availability = String(req.body.availability).trim();
    if (req.body.adminNotes !== undefined) updates.adminNotes = String(req.body.adminNotes).trim();

    const item = await Volunteer.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    }).lean();
    if (!item) return res.status(404).json({ success: false, message: 'Volunteer not found.' });
    res.json({ success: true, item });
  } catch (err) {
    if (err.name === 'ValidationError') err.statusCode = 400;
    next(err);
  }
});

router.delete('/volunteers/:id', requireAdmin(COORD_ROLES), async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid volunteer ID.' });
    }
    const deleted = await Volunteer.findByIdAndDelete(req.params.id).lean();
    if (!deleted) return res.status(404).json({ success: false, message: 'Volunteer not found.' });
    res.json({ success: true, deletedId: req.params.id });
  } catch (err) {
    next(err);
  }
});

// Admin Consolidated Family Surveys Directory & .xlsx Download
router.get('/surveys', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    const village = String(req.query.village || '').trim();
    const volunteerId = String(req.query.volunteerId || '').trim().toUpperCase();

    const allSurveys = await FamilySurvey.find().sort({ createdAt: -1 }).lean();
    const villages = [...new Set(allSurveys.map((s) => s.villageName).filter(Boolean))];
    let items = allSurveys;
    if (village && village !== 'All') {
      items = items.filter((s) => s.villageName === village);
    }
    if (volunteerId && volunteerId !== 'ALL') {
      items = items.filter((s) => String(s.volunteerId || '').toUpperCase() === volunteerId);
    }
    if (q) {
      items = items.filter(
        (s) =>
          s.headName.toLowerCase().includes(q) ||
          s.headPhone.includes(q) ||
          s.villageName.toLowerCase().includes(q) ||
          s.volunteerName.toLowerCase().includes(q) ||
          s.volunteerId.toLowerCase().includes(q)
      );
    }
    res.json({
      success: true,
      count: items.length,
      stats: computeSurveyStats(allSurveys),
      villages,
      items,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/surveys/export', async (req, res, next) => {
  try {
    const village = String(req.query.village || '').trim();
    const filter = {};
    if (village && village !== 'All') filter.villageName = village;

    const items = await FamilySurvey.find(filter).sort({ createdAt: 1 }).lean();
    const buffer = await buildSurveyWorkbookBuffer(items, {
      volunteerName: 'All Approved Volunteers (Admin Consolidated)',
      volunteerId: 'ADMIN',
      title: village && village !== 'All' ? `Consolidated Survey - ${village}` : 'Consolidated Gram Parivar Survey',
    });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', 'attachment; filename="gram-parivar-surveys-admin.xlsx"');
    res.send(Buffer.from(buffer));
  } catch (err) {
    next(err);
  }
});

// CRUD Modules matching Admin Sidebar Tabs
router.use(
  '/jobs',
  buildCrudRouter(JobListing, {
    writeRoles: COORD_ROLES,
    normalizeCreate: (body) => ({
      titleEn: String(body.titleEn || '').trim(),
      titleHi: String(body.titleHi || '').trim(),
      companyEn: String(body.companyEn || '').trim(),
      companyHi: String(body.companyHi || '').trim(),
      category: String(body.category || 'IT / Software').trim(),
      location: String(body.location || '').trim(),
      locationHi: String(body.locationHi || '').trim(),
      jobType: String(body.jobType || 'Full Time').trim(),
      qualification: String(body.qualification || '12th Pass / Graduate').trim(),
      experience: String(body.experience || '0 - 2 Years').trim(),
      salaryEn: String(body.salaryEn || 'Negotiable').trim(),
      badge: String(body.badge || 'New').trim(),
      descriptionEn: String(body.descriptionEn || '').trim(),
      descriptionHi: String(body.descriptionHi || '').trim(),
      status: body.status || 'Open',
    }),
  })
);

router.use(
  '/blog',
  buildCrudRouter(BlogPost, {
    sort: { publishedAt: -1, createdAt: -1 },
    writeRoles: EDITOR_ROLES,
    normalizeCreate: (body) => {
      const titleEn = String(body.titleEn || '').trim();
      const baseSlug = slugify(body.slug || titleEn);
      const tags = Array.isArray(body.tags)
        ? body.tags
        : String(body.tags || '')
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean);
      return {
        titleEn,
        titleHi: String(body.titleHi || '').trim(),
        slug: `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`,
        category: String(body.category || 'Education & Career').trim(),
        tags,
        author: String(body.author || 'Future Forge Editorial Team').trim(),
        authorRole: String(body.authorRole || 'Editorial Contributor').trim(),
        authorBio: String(body.authorBio || '').trim(),
        excerptEn: String(body.excerptEn || '').trim(),
        excerptHi: String(body.excerptHi || '').trim(),
        contentEn: String(body.contentEn || '').trim(),
        contentHi: String(body.contentHi || '').trim(),
        coverImage: String(body.coverImage || '/assets/blog-1.jpg').trim(),
        readingTimeMinutes: Math.max(1, Number(body.readingTimeMinutes) || 5),
        featured: Boolean(body.featured),
        status: body.status || 'Published',
        publishedAt: body.status === 'Published' ? new Date() : null,
      };
    },
  })
);

router.use('/initiatives', buildCrudRouter(Initiative, { writeRoles: EDITOR_ROLES }));
router.use('/schemes', buildCrudRouter(Scheme, { writeRoles: EDITOR_ROLES }));
router.use('/events', buildCrudRouter(EventItem, { sort: { eventDate: 1, createdAt: -1 }, writeRoles: WRITE_ROLES }));
router.use('/media', buildCrudRouter(MediaItem, { writeRoles: EDITOR_ROLES }));

// Updates / Newsletter Broadcasts
router.get('/updates', async (req, res, next) => {
  try {
    const [broadcasts, subscribers] = await Promise.all([
      UpdateBroadcast.find().sort({ createdAt: -1 }).limit(50).lean(),
      Newsletter.find().sort({ createdAt: -1 }).lean(),
    ]);
    res.json({ success: true, broadcasts, subscribers });
  } catch (err) {
    next(err);
  }
});

router.post('/updates', requireAdmin(WRITE_ROLES), async (req, res, next) => {
  try {
    const subjectEn = String(req.body.subjectEn || '').trim();
    const messageEn = String(req.body.messageEn || '').trim();
    const audience = req.body.audience || 'All Subscribers';
    if (!subjectEn || !messageEn) {
      return res.status(400).json({ success: false, message: 'Subject and message are required.' });
    }

    let recipientCount = 0;
    if (audience === 'All Subscribers') {
      recipientCount = await Newsletter.countDocuments({ status: { $ne: 'Unsubscribed' } });
    } else if (audience === 'Job Seekers') {
      recipientCount = await Registration.countDocuments({ category: /Job Seeker/i });
    } else if (audience === 'Volunteers') {
      recipientCount = await Registration.countDocuments({ category: /Volunteer/i });
    } else {
      recipientCount = await Registration.countDocuments();
    }

    const broadcast = await UpdateBroadcast.create({
      subjectEn,
      subjectHi: String(req.body.subjectHi || '').trim(),
      messageEn,
      messageHi: String(req.body.messageHi || '').trim(),
      audience,
      recipientCount,
      sentBy: req.admin.name,
      status: 'Sent',
    });

    res.status(201).json({ success: true, item: broadcast });
  } catch (err) {
    if (err.name === 'ValidationError') err.statusCode = 400;
    next(err);
  }
});

router.delete('/newsletter/:id', requireAdmin(WRITE_ROLES), async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid newsletter subscriber ID.' });
    }
    const deleted = await Newsletter.findByIdAndDelete(req.params.id).lean();
    if (!deleted) return res.status(404).json({ success: false, message: 'Subscriber not found.' });
    res.json({ success: true, deletedId: req.params.id });
  } catch (err) {
    next(err);
  }
});

// Reports & CSV/Excel Export
router.get('/reports', async (req, res, next) => {
  try {
    const [
      registrations,
      surveys,
      jobsCount,
      blogsCount,
      blogCommentsCount,
      eventsCount,
      subscribersCount,
      inquiriesCount,
      pledgesCount,
      vacanciesCount,
      blogSubmissionsCount,
      broadcasts,
    ] = await Promise.all([
      fetchCombinedRegistrations(),
      FamilySurvey.find({}, { villageName: 1 }).lean(),
      JobListing.countDocuments(),
      BlogPost.countDocuments(),
      BlogComment.countDocuments(),
      EventItem.countDocuments(),
      Newsletter.countDocuments(),
      ContactInquiry.countDocuments(),
      SupportPledge.countDocuments(),
      JobVacancy.countDocuments(),
      GuestBlogSubmission.countDocuments(),
      UpdateBroadcast.find().sort({ createdAt: -1 }).limit(10).lean(),
    ]);

    const byCategory = {};
    const byState = {};
    const byDistrict = {};
    const byBlock = {};
    const byVillage = {};
    const byStatus = {};

    for (const item of registrations) {
      byCategory[item.category] = (byCategory[item.category] || 0) + 1;
      const stateKey = item.state || 'Unspecified';
      const districtKey = item.district || 'Unspecified';
      const blockKey = item.cityBlock || 'Unspecified';
      const villageKey = item.village || item.cityBlock || '';
      byState[stateKey] = (byState[stateKey] || 0) + 1;
      byDistrict[districtKey] = (byDistrict[districtKey] || 0) + 1;
      byBlock[blockKey] = (byBlock[blockKey] || 0) + 1;
      if (villageKey) {
        byVillage[villageKey] = (byVillage[villageKey] || 0) + 1;
      }
      byStatus[item.status] = (byStatus[item.status] || 0) + 1;
    }

    for (const s of surveys) {
      if (s.villageName) {
        byVillage[s.villageName] = (byVillage[s.villageName] || 0) + 1;
      }
    }

    const toSortedList = (map, limit = 50) =>
      Object.entries(map)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, limit);

    res.json({
      success: true,
      totals: {
        registrations: registrations.length,
        surveys: surveys.length,
        jobs: jobsCount,
        blogs: blogsCount,
        blogComments: blogCommentsCount,
        events: eventsCount,
        subscribers: subscribersCount,
        inquiries: inquiriesCount,
        pledges: pledgesCount,
        vacancies: vacanciesCount,
        blogSubmissions: blogSubmissionsCount,
      },
      byCategory: toSortedList(byCategory),
      byState: toSortedList(byState),
      byDistrict: toSortedList(byDistrict, 25),
      byBlock: toSortedList(byBlock, 25),
      byVillage: toSortedList(byVillage, 30),
      byStatus: toSortedList(byStatus),
      recentBroadcasts: broadcasts,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/export', async (req, res, next) => {
  try {
    const type = String(req.query.type || 'registrations').toLowerCase();
    const format = String(req.query.format || 'csv').toLowerCase() === 'xlsx' ? 'xlsx' : 'csv';
    let headers = [];
    let rows = [];

    if (type === 'volunteers') {
      headers = [
        'Volunteer ID',
        'Full Name',
        'Gender',
        'Mobile',
        'Email',
        'State',
        'District',
        'City / Block',
        'Qualification',
        'Areas of Interest',
        'Assigned Role',
        'Status',
        'Login Approval',
        'Approved By',
        'Created At',
      ];
      const volunteers = await Volunteer.find().sort({ createdAt: -1 }).lean();
      rows = volunteers.map((v) => [
        v.volunteerId,
        v.fullName,
        v.gender,
        v.mobile,
        v.email,
        v.state,
        v.district,
        v.cityBlock,
        v.qualification,
        Array.isArray(v.areasOfInterest) ? v.areasOfInterest.join('; ') : '',
        v.assignedRole,
        v.status,
        v.loginApprovalStatus || (v.loginApproved ? 'Approved' : 'Pending'),
        v.approvedBy || '',
        v.createdAt ? new Date(v.createdAt).toISOString() : '',
      ]);
    } else if (type === 'newsletter') {
      headers = ['Name', 'Email', 'WhatsApp', 'Area of Interest', 'Status', 'Subscribed At'];
      const subs = await Newsletter.find().sort({ createdAt: -1 }).lean();
      rows = subs.map((s) => [
        s.fullName || '',
        s.email,
        s.whatsappNumber || '',
        s.areaOfInterest || '',
        s.status || 'Active',
        s.createdAt?.toISOString() || '',
      ]);
    } else if (type === 'jobs') {
      headers = ['Title', 'Company', 'Category', 'Location', 'Salary', 'Status', 'Created At'];
      const jobs = await JobListing.find().sort({ createdAt: -1 }).lean();
      rows = jobs.map((j) => [j.titleEn, j.companyEn, j.category, j.location, j.salaryEn, j.status, j.createdAt?.toISOString() || '']);
    } else if (type === 'events') {
      headers = ['Title', 'Category', 'Location', 'Event Date', 'Expected Attendees', 'Status'];
      const events = await EventItem.find().sort({ eventDate: -1 }).lean();
      rows = events.map((e) => [
        e.titleEn,
        e.category,
        e.locationEn,
        e.eventDate?.toISOString() || '',
        e.attendeesExpected,
        e.status,
      ]);
    } else if (type === 'contact-inquiries') {
      headers = ['Inquiry ID', 'Full Name', 'Mobile', 'Email', 'State', 'District', 'City/Village', 'Category', 'Subject', 'Message', 'Status', 'Created At'];
      const inqs = await ContactInquiry.find().sort({ createdAt: -1 }).lean();
      rows = inqs.map((i) => [
        i.inquiryId,
        i.fullName,
        i.mobile,
        i.email,
        i.state,
        i.district,
        i.cityVillage,
        i.enquiryCategory,
        i.subject,
        i.message,
        i.status,
        i.createdAt?.toISOString() || '',
      ]);
    } else if (type === 'support-pledges') {
      headers = ['Pledge ID', 'Name / Organization', 'Mobile', 'Email', 'City', 'State', 'Type', 'Initiative', 'Mode', 'Category', 'Amount (INR)', 'Status', 'Created At'];
      const plgs = await SupportPledge.find().sort({ createdAt: -1 }).lean();
      rows = plgs.map((p) => [
        p.pledgeId,
        p.organizationOrName,
        p.mobile,
        p.email,
        p.city,
        p.state,
        p.supporterType,
        p.preferredInitiative,
        p.supportMode,
        p.supportCategory,
        p.amountInr,
        p.status,
        p.createdAt?.toISOString() || '',
      ]);
    } else if (type === 'job-vacancies') {
      headers = ['Vacancy ID', 'Employer', 'Job Title', 'Category', 'Vacancies', 'Type', 'Location', 'Salary', 'Contact', 'Status', 'Created At'];
      const vacs = await JobVacancy.find().sort({ createdAt: -1 }).lean();
      rows = vacs.map((v) => [
        v.vacancyId,
        v.employerName,
        v.jobTitle,
        v.jobCategory,
        v.numberOfVacancies,
        v.employmentType,
        v.jobLocation,
        v.salaryRange,
        v.contactNumber,
        v.status,
        v.createdAt?.toISOString() || '',
      ]);
    } else if (type === 'blog-submissions') {
      headers = ['Submission ID', 'Author', 'Email', 'Title', 'Category', 'Language', 'State', 'Status', 'Created At'];
      const subs = await GuestBlogSubmission.find().sort({ createdAt: -1 }).lean();
      rows = subs.map((b) => [
        b.submissionId,
        b.authorName,
        b.email,
        b.title,
        b.category,
        b.language,
        b.state,
        b.status,
        b.createdAt?.toISOString() || '',
      ]);
    } else if (type === 'blog' || type === 'blogs') {
      headers = ['Slug', 'Title (EN)', 'Title (HI)', 'Category', 'Author', 'Views', 'Status', 'Published At'];
      const posts = await BlogPost.find().sort({ publishedAt: -1, createdAt: -1 }).lean();
      rows = posts.map((p) => [
        p.slug,
        p.titleEn,
        p.titleHi,
        p.category,
        p.author,
        p.views || 0,
        p.status,
        p.publishedAt?.toISOString() || p.createdAt?.toISOString() || '',
      ]);
    } else if (type === 'blog-comments') {
      headers = ['Article Slug', 'Reader Name', 'Email', 'Location', 'Comment', 'Status', 'Created At'];
      const cmts = await BlogComment.find().sort({ createdAt: -1 }).lean();
      rows = cmts.map((c) => [
        c.postSlug,
        c.authorName,
        c.email,
        c.cityOrDistrict,
        c.comment,
        c.status,
        c.createdAt?.toISOString() || '',
      ]);
    } else {
      headers = ['Registration ID', 'Form Code', 'Source', 'Category', 'Full Name', 'Mobile', 'Email', 'State', 'District', 'City/Block', 'Details', 'Status', 'Created At'];
      const regs = await fetchCombinedRegistrations();
      const filtered = type === 'quick' ? regs.filter((r) => r.source === 'quick') : regs;
      rows = filtered.map((r) => [
        r.registrationId,
        r.formCode || '',
        r.source,
        r.category,
        r.fullName,
        r.mobile,
        r.email,
        r.state,
        r.district,
        r.cityBlock || '',
        r.details && Object.keys(r.details).length ? JSON.stringify(r.details) : '',
        r.status,
        r.createdAt ? new Date(r.createdAt).toISOString() : '',
      ]);
    }

    if (format === 'xlsx') {
      const buffer = await buildDatasetWorkbookBuffer(`Future Forge - ${type}`, headers, rows);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="future-forge-${type}.xlsx"`);
      return res.send(Buffer.from(buffer));
    }

    const csvContent = [headers, ...rows].map((row) => row.map(sanitizeCsvCell).join(',')).join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="future-forge-${type}.csv"`);
    res.send(csvContent);
  } catch (err) {
    next(err);
  }
});

// Full Database JSON Snapshot Backup (Super Admin Only)
router.get('/backup', requireAdmin(SUPER_ROLES), async (req, res, next) => {
  try {
    const [
      registrations,
      quickRegistrations,
      volunteers,
      surveys,
      contactInquiries,
      supportPledges,
      jobs,
      jobVacancies,
      blogs,
      blogSubmissions,
      blogComments,
      initiatives,
      events,
      media,
      schemes,
      newsletterSubscribers,
      updateBroadcasts,
      uploadedFileManifest,
      siteSettings,
    ] = await Promise.all([
      Registration.find().select('-passwordHash').lean(),
      QuickRegistration.find().lean(),
      Volunteer.find().select('-passwordHash').lean(),
      FamilySurvey.find().lean(),
      ContactInquiry.find().lean(),
      SupportPledge.find().lean(),
      JobListing.find().lean(),
      JobVacancy.find().lean(),
      BlogPost.find().lean(),
      GuestBlogSubmission.find().lean(),
      BlogComment.find().lean(),
      Initiative.find().lean(),
      EventItem.find().lean(),
      MediaItem.find().lean(),
      Scheme.find().lean(),
      Newsletter.find().lean(),
      UpdateBroadcast.find().lean(),
      UploadedFile.find().select('-data').lean(),
      SiteSetting.findOne({ key: 'global' }).lean(),
    ]);

    const snapshot = {
      exportedAt: new Date().toISOString(),
      exportedBy: req.admin.email,
      counts: {
        registrations: registrations.length,
        quickRegistrations: quickRegistrations.length,
        volunteers: volunteers.length,
        surveys: surveys.length,
        contactInquiries: contactInquiries.length,
        supportPledges: supportPledges.length,
        jobs: jobs.length,
        jobVacancies: jobVacancies.length,
        blogs: blogs.length,
        blogSubmissions: blogSubmissions.length,
        blogComments: blogComments.length,
        initiatives: initiatives.length,
        events: events.length,
        media: media.length,
        schemes: schemes.length,
        newsletterSubscribers: newsletterSubscribers.length,
        uploadedFiles: uploadedFileManifest.length,
      },
      data: {
        siteSettings,
        registrations,
        quickRegistrations,
        volunteers,
        surveys,
        contactInquiries,
        supportPledges,
        jobs,
        jobVacancies,
        blogs,
        blogSubmissions,
        blogComments,
        initiatives,
        events,
        media,
        schemes,
        newsletterSubscribers,
        updateBroadcasts,
        uploadedFileManifest,
      },
    };

    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="future-forge-backup-${stamp}.json"`);
    res.send(JSON.stringify(snapshot, null, 2));
  } catch (err) {
    next(err);
  }
});

// Admin Users & Roles (Super Admin writes)
router.get('/users', async (req, res, next) => {
  try {
    const users = await AdminUser.find().select('-passwordHash').sort({ createdAt: -1 }).lean();
    res.json({ success: true, count: users.length, items: users });
  } catch (err) {
    next(err);
  }
});

router.post('/users', requireAdmin(['Super Admin']), async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const role = req.body.role || 'Coordinator';

    if (!name || !email || password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Name, valid email, and password (min 6 chars) are required.',
      });
    }

    const exists = await AdminUser.findOne({ email }).lean();
    if (exists) {
      return res.status(409).json({ success: false, message: 'An admin user with this email already exists.' });
    }

    const user = await AdminUser.create({
      name,
      email,
      passwordHash: hashPassword(password),
      role,
      status: req.body.status || 'Active',
    });

    res.status(201).json({
      success: true,
      item: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    if (err.name === 'ValidationError') err.statusCode = 400;
    next(err);
  }
});

router.patch('/users/:id', requireAdmin(['Super Admin']), async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid user ID.' });
    }
    const target = await AdminUser.findById(req.params.id);
    if (!target) return res.status(404).json({ success: false, message: 'Admin user not found.' });

    if (String(target._id) === String(req.admin._id) && req.body.status === 'Inactive') {
      return res.status(400).json({ success: false, message: 'You cannot deactivate your own active session.' });
    }

    if (req.body.name) target.name = String(req.body.name).trim();
    if (req.body.role) target.role = req.body.role;
    if (req.body.status) target.status = req.body.status;
    if (req.body.password && String(req.body.password).length >= 6) {
      target.passwordHash = hashPassword(String(req.body.password));
    }

    await target.save();
    res.json({
      success: true,
      item: {
        _id: target._id,
        name: target.name,
        email: target.email,
        role: target.role,
        status: target.status,
        lastLoginAt: target.lastLoginAt,
      },
    });
  } catch (err) {
    if (err.name === 'ValidationError') err.statusCode = 400;
    next(err);
  }
});

router.delete('/users/:id', requireAdmin(['Super Admin']), async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid user ID.' });
    }
    if (String(req.params.id) === String(req.admin._id)) {
      return res.status(400).json({ success: false, message: 'You cannot delete your own active account.' });
    }
    const deleted = await AdminUser.findByIdAndDelete(req.params.id).lean();
    if (!deleted) return res.status(404).json({ success: false, message: 'Admin user not found.' });
    res.json({ success: true, deletedId: req.params.id });
  } catch (err) {
    next(err);
  }
});

// Site Settings
router.get('/settings', async (req, res, next) => {
  try {
    await ensureAdminSeedData(mongoose.connection);
    const settings = await SiteSetting.findOne({ key: 'global' }).lean();
    res.json({ success: true, settings });
  } catch (err) {
    next(err);
  }
});

router.patch('/settings', requireAdmin(SUPER_ROLES), async (req, res, next) => {
  try {
    const allowedFields = [
      'organizationNameEn',
      'organizationNameHi',
      'contactEmail',
      'contactPhone',
      'addressEn',
      'addressHi',
      'officeHours',
      'registrationsOpen',
      'maintenanceMode',
      'heroAnnouncementEn',
      'heroAnnouncementHi',
      'founderDeskQuoteEn',
      'founderDeskQuoteHi',
      'seoTitle',
      'seoDescription',
      'seoKeywords',
      'siteUrl',
      'ogImage',
      'googleVerificationCode',
      'youtubeUrl',
      'facebookUrl',
      'instagramUrl',
      'linkedinUrl',
      'twitterUrl',
    ];
    const updates = { updatedBy: req.admin.name };
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }
    const settings = await SiteSetting.findOneAndUpdate(
      { key: 'global' },
      { $set: updates },
      { new: true, upsert: true }
    ).lean();
    res.json({ success: true, settings });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
