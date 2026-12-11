const express = require('express');
const mongoose = require('mongoose');
const Volunteer = require('../models/Volunteer');
const Registration = require('../models/Registration');
const QuickRegistration = require('../models/QuickRegistration');
const JobListing = require('../models/JobListing');
const EventItem = require('../models/EventItem');
const Initiative = require('../models/Initiative');
const { hashPassword, verifyPassword } = require('../utils/cryptoTokens');
const { normalizeMobileNumber } = require('../utils/volunteerValidation');
const {
  datesMatchUtc,
  serializePortalUser,
  authenticatePortalAccount,
  requirePortalUser,
} = require('../utils/portalAuth');
const { ensureAdminSeedData } = require('../utils/adminSeed');

const router = express.Router();

// Unified Portal Login across all 11 registration categories
router.post('/login', async (req, res, next) => {
  try {
    const result = await authenticatePortalAccount(req.body || {});
    if (!result.ok) {
      return res.status(result.status).json({
        success: false,
        ...(result.code ? { code: result.code } : {}),
        message: result.message,
      });
    }

    res.json({
      success: true,
      message: `Signed in as ${result.user.category}.`,
      token: result.token,
      user: result.user,
    });
  } catch (err) {
    next(err);
  }
});

// Forgot / Recover Registration ID using verified Mobile + Date of Birth
router.post('/lookup-id', async (req, res, next) => {
  try {
    const mobile = normalizeMobileNumber(req.body.mobile);
    const dateOfBirthRaw = req.body.dateOfBirth ? String(req.body.dateOfBirth).trim() : '';

    if (!/^\d{10}$/.test(mobile) || !dateOfBirthRaw) {
      return res.status(400).json({
        success: false,
        message: '10-digit mobile number and Date of Birth are required.',
      });
    }

    const [vols, regs] = await Promise.all([
      Volunteer.find({ mobile }).lean(),
      Registration.find({ mobile }).lean(),
    ]);

    const matches = [];
    for (const v of vols) {
      if (datesMatchUtc(v.dateOfBirth, dateOfBirthRaw)) {
        matches.push({
          registrationId: v.volunteerId,
          category: 'Volunteer Registration',
          fullName: v.fullName,
          status: v.status,
        });
      }
    }
    for (const r of regs) {
      if (datesMatchUtc(r.dateOfBirth, dateOfBirthRaw)) {
        matches.push({
          registrationId: r.registrationId,
          category: r.category,
          fullName: r.fullName,
          status: r.status || 'Pending',
        });
      }
    }

    if (matches.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No registration matched that mobile number and date of birth.',
      });
    }

    res.json({ success: true, matches });
  } catch (err) {
    next(err);
  }
});

// Protected routes below require Portal Bearer JWT
router.use(requirePortalUser);

router.get('/me', async (req, res, next) => {
  try {
    await ensureAdminSeedData(mongoose.connection);
    const user = req.portalUser;

    const [openJobs, upcomingEvents, activeInitiatives] = await Promise.all([
      JobListing.find({ status: 'Open' }).sort({ createdAt: -1 }).limit(6).lean(),
      EventItem.find({ status: { $in: ['Upcoming', 'Ongoing'] } }).sort({ eventDate: 1 }).limit(4).lean(),
      Initiative.find({ status: 'Active' }).sort({ createdAt: -1 }).limit(4).lean(),
    ]);

    let linkedApplications = [];
    if (user.mobile) {
      const [vols, fulls, quicks] = await Promise.all([
        Volunteer.find({ mobile: user.mobile }).sort({ createdAt: -1 }).lean(),
        Registration.find({ mobile: user.mobile }).sort({ createdAt: -1 }).lean(),
        QuickRegistration.find({ mobile: user.mobile }).sort({ createdAt: -1 }).lean(),
      ]);
      linkedApplications = [
        ...vols.map((d) => ({ registrationId: d.volunteerId, category: d.category, status: d.status, createdAt: d.createdAt })),
        ...fulls.map((d) => ({ registrationId: d.registrationId, category: d.category, status: d.status || 'Pending', createdAt: d.createdAt })),
        ...quicks.map((d) => ({ registrationId: d.registrationId, category: d.category, status: d.status || 'Pending', createdAt: d.createdAt })),
      ];
    }

    res.json({
      success: true,
      user,
      portalData: {
        linkedApplications,
        openJobs,
        upcomingEvents,
        activeInitiatives,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/profile', async (req, res, next) => {
  try {
    const doc = req.portalDoc;
    const kind = req.portalKind;

    if (kind === 'newsletter') {
      if (req.body.status === 'Active' || req.body.status === 'Unsubscribed') {
        doc.status = req.body.status;
        await doc.save();
      }
      return res.json({
        success: true,
        user: serializePortalUser(doc.toObject(), kind, false),
      });
    }

    if (req.body.fullName !== undefined) {
      const cleanName = String(req.body.fullName).trim().slice(0, 120);
      if (!cleanName) {
        return res.status(400).json({ success: false, message: 'Full name cannot be empty.' });
      }
      doc.fullName = cleanName;
    }

    if (kind === 'volunteer' || kind === 'registration') {
      if (req.body.email !== undefined) {
        const cleanEmail = String(req.body.email).trim().toLowerCase();
        if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
          return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
        }
        doc.email = cleanEmail;
      }
      if (req.body.state !== undefined) doc.state = String(req.body.state).trim().slice(0, 100);
      if (req.body.district !== undefined) doc.district = String(req.body.district).trim().slice(0, 100);
      if (req.body.cityBlock !== undefined) doc.cityBlock = String(req.body.cityBlock).trim().slice(0, 100);
      if (req.body.qualification !== undefined) doc.qualification = String(req.body.qualification).trim().slice(0, 120);
      if (Array.isArray(req.body.areasOfInterest) && req.body.areasOfInterest.length > 0) {
        doc.areasOfInterest = [...new Set(req.body.areasOfInterest.map((v) => String(v).trim()).filter(Boolean))];
      }
      if (kind === 'volunteer' && req.body.availability !== undefined) {
        doc.availability = String(req.body.availability).trim().slice(0, 80);
      }
    }

    await doc.save();
    return res.json({
      success: true,
      user: serializePortalUser(doc.toObject(), kind, Boolean(doc.passwordHash)),
    });
  } catch (err) {
    if (err.name === 'ValidationError') err.statusCode = 400;
    next(err);
  }
});

router.patch('/password', async (req, res, next) => {
  try {
    const doc = req.portalDoc;
    const kind = req.portalKind;

    if (kind !== 'volunteer' && kind !== 'registration') {
      return res.status(400).json({
        success: false,
        message: 'Portal passwords can only be set on full registration or volunteer accounts.',
      });
    }

    const newPassword = String(req.body.newPassword || '');
    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long.',
      });
    }

    if (doc.passwordHash) {
      const current = String(req.body.currentPassword || '');
      if (!verifyPassword(current, doc.passwordHash)) {
        return res.status(400).json({
          success: false,
          message: 'Current password is incorrect.',
        });
      }
    }

    doc.passwordHash = hashPassword(newPassword);
    await doc.save();

    res.json({
      success: true,
      message: 'Portal password updated successfully.',
      user: serializePortalUser(doc.toObject(), kind, true),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res) => {
  res.json({ success: true, message: 'Signed out successfully.' });
});

module.exports = router;
