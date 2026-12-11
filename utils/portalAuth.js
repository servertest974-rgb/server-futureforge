const Volunteer = require('../models/Volunteer');
const Registration = require('../models/Registration');
const QuickRegistration = require('../models/QuickRegistration');
const Newsletter = require('../models/Newsletter');
const { verifyPassword, signToken, verifyToken } = require('./cryptoTokens');
const { normalizeMobileNumber } = require('./volunteerValidation');

const ALL_LOGIN_CATEGORIES = [
  'Member Registration',
  'Student Registration',
  'Job Seeker Registration',
  'Employer Registration',
  'Skill Development Registration',
  'Women Empowerment Registration',
  'Volunteer Registration',
  'Village Representative Registration',
  'Mentor Registration',
  'Partnership Registration',
  'Newsletter Subscription',
];

const MODEL_BY_KIND = {
  volunteer: Volunteer,
  registration: Registration,
  quick: QuickRegistration,
  newsletter: Newsletter,
};

const categoryMatches = (recordCat = '', requestedCat = '') => {
  const r = String(recordCat).toLowerCase().trim();
  const q = String(requestedCat).toLowerCase().trim();
  if (!q) return true;
  if (r === q) return true;
  const keyword = q.replace(/\s*(registration|subscription)$/i, '').trim();
  return keyword ? r.includes(keyword) : false;
};

const serializePortalUser = (doc, kind, hasPasswordOverride = null) => {
  if (!doc) return null;
  if (kind === 'newsletter') {
    return {
      id: String(doc._id),
      kind: 'newsletter',
      registrationId: '',
      volunteerId: '',
      category: 'Newsletter Subscription',
      fullName: doc.email,
      gender: '',
      dateOfBirth: null,
      mobile: '',
      email: doc.email,
      state: '',
      district: '',
      cityBlock: '',
      qualification: '',
      areasOfInterest: [],
      status: doc.status || 'Active',
      assignedRole: 'Newsletter Subscriber',
      availability: '',
      adminNotes: '',
      hasPassword: false,
      lastLoginAt: doc.updatedAt || doc.createdAt || null,
      createdAt: doc.createdAt || null,
    };
  }

  return {
    id: String(doc._id),
    kind,
    registrationId: doc.volunteerId || doc.registrationId || '',
    volunteerId: doc.volunteerId || '',
    category: doc.category || (kind === 'volunteer' ? 'Volunteer Registration' : ''),
    fullName: doc.fullName || '',
    gender: doc.gender || '',
    dateOfBirth: doc.dateOfBirth || null,
    mobile: doc.mobile || '',
    email: doc.email || '',
    state: doc.state || '',
    district: doc.district || '',
    cityBlock: doc.cityBlock || '',
    qualification: doc.qualification || '',
    areasOfInterest: Array.isArray(doc.areasOfInterest) ? doc.areasOfInterest : [],
    status: doc.status || 'Pending',
    loginApproved: kind === 'volunteer' ? Boolean(doc.loginApproved) : true,
    loginApprovalStatus:
      kind === 'volunteer' ? doc.loginApprovalStatus || (doc.loginApproved ? 'Approved' : 'Pending') : 'Approved',
    approvedBy: doc.approvedBy || '',
    approvedAt: doc.approvedAt || null,
    rejectionReason: doc.rejectionReason || '',
    assignedRole: doc.assignedRole || '',
    availability: doc.availability || '',
    adminNotes: doc.adminNotes || '',
    hasPassword:
      hasPasswordOverride !== null ? Boolean(hasPasswordOverride) : Boolean(doc.passwordHash),
    lastLoginAt: doc.lastLoginAt || null,
    createdAt: doc.createdAt || null,
  };
};

const signPortalToken = (doc, kind) =>
  signToken({
    scope: 'portal',
    sub: String(doc._id),
    kind,
    category: kind === 'newsletter' ? 'Newsletter Subscription' : doc.category || 'Volunteer Registration',
    registrationId: doc.volunteerId || doc.registrationId || '',
  });

const datesMatchUtc = (a, b) => {
  const da = a ? new Date(a) : null;
  const db = b ? new Date(b) : null;
  if (!da || !db || Number.isNaN(da.getTime()) || Number.isNaN(db.getTime())) return false;
  return da.toISOString().slice(0, 10) === db.toISOString().slice(0, 10);
};

/**
 * Authenticate a registered citizen/volunteer/subscriber across all 11 categories.
 */
const authenticatePortalAccount = async ({
  category,
  authMethod = 'id',
  registrationId = '',
  mobile = '',
  dateOfBirth = '',
  email = '',
  password = '',
}) => {
  const cleanCategory = String(category || '').trim();
  if (!ALL_LOGIN_CATEGORIES.includes(cleanCategory)) {
    return { ok: false, status: 400, message: 'Please select a valid registration type.' };
  }

  // 1. Newsletter Subscriber Authentication
  if (cleanCategory === 'Newsletter Subscription') {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, status: 400, message: 'Please enter a valid subscribed email address.' };
    }
    const sub = await Newsletter.findOne({ email: cleanEmail });
    if (!sub) {
      return {
        ok: false,
        status: 401,
        message: 'No newsletter subscription found for this email address.',
      };
    }
    const token = signPortalToken(sub, 'newsletter');
    return {
      ok: true,
      token,
      kind: 'newsletter',
      doc: sub,
      user: serializePortalUser(sub.toObject(), 'newsletter', false),
    };
  }

  // 2. Volunteer / Registration / QuickRegistration Authentication
  const cleanMobile = normalizeMobileNumber(mobile);
  const cleanRegId = String(registrationId || '').trim().toUpperCase();
  const cleanDob = String(dateOfBirth || '').trim();
  const cleanPass = String(password || '');

  if (!/^\d{10}$/.test(cleanMobile)) {
    return { ok: false, status: 400, message: 'Please enter a valid 10-digit mobile number.' };
  }

  if (authMethod === 'id' && !cleanRegId) {
    return { ok: false, status: 400, message: 'Please enter your Registration / Volunteer ID.' };
  }
  if (authMethod === 'dob' && !cleanDob) {
    return { ok: false, status: 400, message: 'Please select your Date of Birth.' };
  }
  if (authMethod === 'password' && !cleanPass) {
    return { ok: false, status: 400, message: 'Please enter your portal password.' };
  }

  const candidates = [];

  if (cleanCategory === 'Volunteer Registration') {
    const volDocs = await Volunteer.find({ mobile: cleanMobile }).select('+passwordHash');
    volDocs.forEach((doc) => candidates.push({ doc, kind: 'volunteer' }));
  }

  const [fullDocs, quickDocs] = await Promise.all([
    Registration.find({ mobile: cleanMobile }).select('+passwordHash'),
    QuickRegistration.find({ mobile: cleanMobile }),
  ]);

  fullDocs
    .filter((d) => categoryMatches(d.category, cleanCategory))
    .forEach((doc) => candidates.push({ doc, kind: 'registration' }));

  quickDocs
    .filter((d) => categoryMatches(d.category, cleanCategory))
    .forEach((doc) => candidates.push({ doc, kind: 'quick' }));

  if (candidates.length === 0) {
    return {
      ok: false,
      status: 401,
      message: `No registered ${cleanCategory} account found for this mobile number.`,
    };
  }

  let matched = null;
  let quickWithoutDobFound = false;
  let noPasswordSetFound = false;

  for (const cand of candidates) {
    const { doc, kind } = cand;
    const storedId = String(doc.volunteerId || doc.registrationId || '').toUpperCase();

    if (authMethod === 'id') {
      if (storedId === cleanRegId) {
        matched = cand;
        break;
      }
    } else if (authMethod === 'dob') {
      if (kind === 'quick' || !doc.dateOfBirth) {
        quickWithoutDobFound = true;
        continue;
      }
      if (datesMatchUtc(doc.dateOfBirth, cleanDob)) {
        matched = cand;
        break;
      }
    } else if (authMethod === 'password') {
      if (!doc.passwordHash) {
        noPasswordSetFound = true;
        continue;
      }
      if (verifyPassword(cleanPass, doc.passwordHash)) {
        matched = cand;
        break;
      }
    }
  }

  if (!matched) {
    if (authMethod === 'dob' && quickWithoutDobFound) {
      return {
        ok: false,
        status: 400,
        message:
          'Your quick registration does not have a Date of Birth on file. Please sign in with Registration ID + Mobile.',
      };
    }
    if (authMethod === 'password' && noPasswordSetFound) {
      return {
        ok: false,
        status: 400,
        message:
          'No portal password has been set for this account yet. Sign in using ID + Mobile or Mobile + Date of Birth first.',
      };
    }
    return {
      ok: false,
      status: 401,
      message:
        authMethod === 'id'
          ? 'Registration ID does not match our records for this mobile number.'
          : authMethod === 'dob'
          ? 'Date of birth does not match our records for this mobile number.'
          : 'Incorrect portal password.',
    };
  }

  if (matched.kind === 'volunteer') {
    if (matched.doc.loginApprovalStatus === 'Rejected' || matched.doc.status === 'Rejected') {
      return {
        ok: false,
        status: 403,
        code: 'LOGIN_REJECTED',
        message:
          matched.doc.rejectionReason ||
          'Your Volunteer login request was rejected or suspended by Admin.',
      };
    }
    if (matched.doc.status === 'Inactive') {
      return {
        ok: false,
        status: 403,
        code: 'LOGIN_INACTIVE',
        message: 'Your Volunteer account is currently inactive. Please contact Admin.',
      };
    }
    if (!matched.doc.loginApproved) {
      return {
        ok: false,
        status: 403,
        code: 'LOGIN_PENDING_APPROVAL',
        message:
          'Your Volunteer account is pending Admin approval. Login access will work once approved by Admin.',
      };
    }
  } else if (matched.doc.status === 'Rejected') {
    return {
      ok: false,
      status: 403,
      code: 'LOGIN_REJECTED',
      message: 'This registration application has been marked Rejected. Please contact support.',
    };
  }

  const hasPassword = Boolean(matched.doc.passwordHash);
  matched.doc.lastLoginAt = new Date();
  await matched.doc.save();

  const token = signPortalToken(matched.doc, matched.kind);
  return {
    ok: true,
    token,
    kind: matched.kind,
    doc: matched.doc,
    user: serializePortalUser(matched.doc.toObject(), matched.kind, hasPassword),
  };
};

/**
 * Express middleware enforcing authenticated portal user session via Bearer JWT.
 */
const requirePortalUser = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ success: false, message: 'Portal authentication required.' });
    }

    const decoded = verifyToken(token);
    if (!decoded || decoded.scope !== 'portal' || !MODEL_BY_KIND[decoded.kind]) {
      return res.status(401).json({ success: false, message: 'Invalid or expired portal session.' });
    }

    const Model = MODEL_BY_KIND[decoded.kind];
    const query =
      decoded.kind === 'volunteer' || decoded.kind === 'registration'
        ? Model.findById(decoded.sub).select('+passwordHash')
        : Model.findById(decoded.sub);
    const doc = await query;

    if (!doc) {
      return res.status(401).json({ success: false, message: 'Account not found.' });
    }

    if (decoded.kind === 'volunteer' && (!doc.loginApproved || doc.loginApprovalStatus === 'Rejected' || doc.status === 'Rejected' || doc.status === 'Inactive')) {
      return res.status(403).json({
        success: false,
        code: 'LOGIN_APPROVAL_REVOKED',
        message: 'Volunteer login approval is required or has been revoked by Admin.',
      });
    }

    req.portalKind = decoded.kind;
    req.portalDoc = doc;
    req.portalUser = serializePortalUser(doc.toObject(), decoded.kind, Boolean(doc.passwordHash));
    return next();
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  ALL_LOGIN_CATEGORIES,
  MODEL_BY_KIND,
  categoryMatches,
  datesMatchUtc,
  serializePortalUser,
  signPortalToken,
  authenticatePortalAccount,
  requirePortalUser,
};
