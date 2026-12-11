const express = require('express');
const Counter = require('../models/Counter');
const Volunteer = require('../models/Volunteer');
const {
  normalizeMobileNumber,
  validateVolunteerPayload,
} = require('../utils/volunteerValidation');
const { authenticatePortalAccount } = require('../utils/portalAuth');

const router = express.Router();

// Public aggregate statistics (PII-free)
router.get('/stats', async (req, res, next) => {
  try {
    const [totalVolunteers, activeVolunteers, states, districts] = await Promise.all([
      Volunteer.countDocuments(),
      Volunteer.countDocuments({ status: { $in: ['Verified', 'Active'] } }),
      Volunteer.distinct('state'),
      Volunteer.distinct('district'),
    ]);

    res.json({
      success: true,
      stats: {
        totalVolunteers,
        activeVolunteers,
        statesCovered: states.filter(Boolean).length,
        districtsCovered: districts.filter(Boolean).length,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Verified Volunteer application status lookup (requires matching Volunteer ID + 10-digit mobile)
router.get('/lookup', async (req, res, next) => {
  try {
    const volunteerId = String(req.query.volunteerId || req.query.registrationId || '')
      .trim()
      .toUpperCase();
    const mobile = normalizeMobileNumber(req.query.mobile);

    if (!volunteerId || !/^\d{10}$/.test(mobile)) {
      return res.status(400).json({
        success: false,
        message: 'Volunteer ID and 10-digit mobile number are both required to check status.',
      });
    }

    const volunteer = await Volunteer.findOne({ volunteerId, mobile })
      .select(
        'volunteerId registrationId fullName state district cityBlock areasOfInterest status loginApproved loginApprovalStatus rejectionReason assignedRole createdAt'
      )
      .lean();

    if (!volunteer) {
      return res.status(404).json({
        success: false,
        message: 'No volunteer registration matched those details.',
      });
    }

    res.json({ success: true, volunteer });
  } catch (err) {
    next(err);
  }
});

// Volunteer Portal Login (supports Volunteer ID + Mobile, Mobile + Date of Birth, or Password)
router.post('/login', async (req, res, next) => {
  try {
    const registrationId = String(req.body.volunteerId || req.body.registrationId || '').trim();
    const dateOfBirth = req.body.dateOfBirth ? String(req.body.dateOfBirth).trim() : '';
    const password = req.body.password ? String(req.body.password) : '';
    const authMethod = registrationId ? 'id' : dateOfBirth ? 'dob' : password ? 'password' : 'id';

    const result = await authenticatePortalAccount({
      category: 'Volunteer Registration',
      authMethod,
      registrationId,
      mobile: req.body.mobile,
      dateOfBirth,
      password,
    });

    if (!result.ok) {
      return res.status(result.status).json({
        success: false,
        ...(result.code ? { code: result.code } : {}),
        message: result.message,
      });
    }

    res.json({
      success: true,
      message: 'Signed in to Volunteer Portal successfully.',
      token: result.token,
      user: result.user,
      volunteer: result.user,
    });
  } catch (err) {
    next(err);
  }
});

// Public Volunteer Registration Submission
router.post('/', async (req, res, next) => {
  try {
    const check = validateVolunteerPayload(req.body, { requireTerms: true });
    if (!check.valid) {
      return res.status(400).json({ success: false, message: check.message });
    }

    const existing = await Volunteer.findOne({ mobile: check.value.mobile }).lean();
    if (existing) {
      return res.status(409).json({
        success: false,
        code: 'ALREADY_REGISTERED',
        volunteerId: existing.volunteerId,
        registrationId: existing.registrationId,
        status: existing.status,
        message: `Mobile number is already registered for Volunteer ID ${existing.volunteerId}.`,
      });
    }

    const volunteerId = await Counter.getNextVolunteerId();
    const created = await Volunteer.create({
      ...check.value,
      volunteerId,
      registrationId: volunteerId,
      assignedDistrict: check.value.district,
      loginApproved: false,
      loginApprovalStatus: 'Pending',
    });

    res.status(201).json({
      success: true,
      volunteerId: created.volunteerId,
      registrationId: created.registrationId,
      message: 'Volunteer registration submitted. Login access will activate after Admin approval.',
      volunteer: {
        volunteerId: created.volunteerId,
        fullName: created.fullName,
        category: created.category,
        state: created.state,
        district: created.district,
        cityBlock: created.cityBlock,
        areasOfInterest: created.areasOfInterest,
        status: created.status,
        loginApproved: created.loginApproved,
        loginApprovalStatus: created.loginApprovalStatus,
        assignedRole: created.assignedRole,
        createdAt: created.createdAt,
      },
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({
        success: false,
        code: 'ALREADY_REGISTERED',
        message: 'A volunteer registration with this mobile number already exists.',
      });
    }
    next(err);
  }
});

module.exports = router;
