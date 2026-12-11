const express = require('express');
const mongoose = require('mongoose');
const FamilySurvey = require('../models/FamilySurvey');
const { requirePortalUser } = require('../utils/portalAuth');
const { normalizeMobileNumber } = require('../utils/volunteerValidation');
const { buildSurveyWorkbookBuffer } = require('../utils/surveyWorkbook');

const router = express.Router();

const cleanNested = (obj = {}, fields = []) => {
  const out = {};
  for (const key of fields) {
    out[key] = String(obj?.[key] ?? '').trim().slice(0, 200);
  }
  return out;
};

const validateSurveyBody = (body = {}) => {
  const villageName = String(body.villageName || '').trim().slice(0, 120);
  const headName = String(body.headName || '').trim().slice(0, 120);
  const headPhone = normalizeMobileNumber(body.headPhone);
  const totalMembers = Number(body.totalMembers);
  const members15To50 = Number(body.members15To50 || 0);
  const members50Plus = Number(body.members50Plus || 0);

  if (!villageName) {
    return { valid: false, message: 'Village / Ward name is required.' };
  }
  if (!headName) {
    return { valid: false, message: 'Head of family name (मुखिया का नाम) is required.' };
  }
  if (!/^\d{10}$/.test(headPhone)) {
    return { valid: false, message: 'Please enter a valid 10-digit phone number for head of family.' };
  }
  if (!Number.isFinite(totalMembers) || totalMembers < 1 || totalMembers > 100) {
    return { valid: false, message: 'Total family members must be between 1 and 100.' };
  }
  if (!Number.isFinite(members15To50) || members15To50 < 0 || !Number.isFinite(members50Plus) || members50Plus < 0) {
    return { valid: false, message: 'Age group counts must be 0 or greater.' };
  }

  return {
    valid: true,
    value: {
      villageName,
      block: String(body.block || '').trim().slice(0, 120),
      district: String(body.district || '').trim().slice(0, 120),
      headName,
      headPhone,
      totalMembers: Math.trunc(totalMembers),
      members15To50: Math.trunc(members15To50),
      members50Plus: Math.trunc(members50Plus),
      student: cleanNested(body.student, ['name', 'className', 'skill', 'interest', 'phone']),
      employed: cleanNested(body.employed, ['name', 'work', 'skill', 'interest', 'phone']),
      unemployed: cleanNested(body.unemployed, ['name', 'education', 'skill', 'interest', 'phone']),
      dropout: cleanNested(body.dropout, ['name', 'lastPassedClass', 'phone', 'reason']),
      skilledMember: cleanNested(body.skilledMember, ['name', 'skill', 'age', 'phone']),
      health: cleanNested(body.health, ['patientName', 'disease']),
      majorProblem: String(body.majorProblem || '').trim().slice(0, 500),
    },
  };
};

const computeSurveyStats = (items = []) => {
  let totalMembersCovered = 0;
  let studentsIdentified = 0;
  let unemployedCount = 0;
  let dropoutCount = 0;
  let healthCasesCount = 0;

  for (const r of items) {
    totalMembersCovered += Number(r.totalMembers || 0);
    if (r.student?.name) studentsIdentified += 1;
    if (r.unemployed?.name) unemployedCount += 1;
    if (r.dropout?.name) dropoutCount += 1;
    if (r.health?.patientName || r.health?.disease) healthCasesCount += 1;
  }

  return {
    familiesSurveyed: items.length,
    totalMembersCovered,
    studentsIdentified,
    unemployedCount,
    dropoutCount,
    healthCasesCount,
  };
};

// All routes require an approved active Volunteer session
router.use(requirePortalUser, (req, res, next) => {
  if (req.portalKind !== 'volunteer') {
    return res.status(403).json({
      success: false,
      message: 'Family survey portal is reserved for approved Volunteers only.',
    });
  }
  return next();
});

// List volunteer's own family survey records (sorted by serialNo ascending like Excel rows)
router.get('/', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    const village = String(req.query.village || '').trim();

    const allOwned = await FamilySurvey.find({ volunteer: req.portalDoc._id })
      .sort({ serialNo: 1, createdAt: 1 })
      .lean();

    const villages = [...new Set(allOwned.map((item) => item.villageName).filter(Boolean))];
    let items = allOwned;
    if (village && village !== 'All') {
      items = items.filter((item) => item.villageName === village);
    }
    if (q) {
      items = items.filter(
        (item) =>
          item.headName.toLowerCase().includes(q) ||
          item.headPhone.includes(q) ||
          item.villageName.toLowerCase().includes(q) ||
          item.student?.name?.toLowerCase().includes(q) ||
          item.unemployed?.name?.toLowerCase().includes(q) ||
          item.dropout?.name?.toLowerCase().includes(q) ||
          item.majorProblem?.toLowerCase().includes(q)
      );
    }

    res.json({
      success: true,
      count: items.length,
      stats: computeSurveyStats(allOwned),
      villages,
      items,
    });
  } catch (err) {
    next(err);
  }
});

// Download volunteer's family survey sheet directly in Excel (.xlsx) format
router.get('/export', async (req, res, next) => {
  try {
    const village = String(req.query.village || '').trim();
    const filter = { volunteer: req.portalDoc._id };
    if (village && village !== 'All') {
      filter.villageName = village;
    }

    const items = await FamilySurvey.find(filter).sort({ serialNo: 1, createdAt: 1 }).lean();
    const buffer = await buildSurveyWorkbookBuffer(items, {
      volunteerName: req.portalUser.fullName,
      volunteerId: req.portalUser.volunteerId || req.portalUser.registrationId,
      title: village && village !== 'All' ? `Gram Parivar Survey - ${village}` : 'Gram Parivar Survey',
    });

    const safeVolId = String(req.portalUser.volunteerId || 'volunteer').replace(/[^a-zA-Z0-9_-]/g, '');
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="gram-parivar-survey-${safeVolId}.xlsx"`
    );
    res.send(Buffer.from(buffer));
  } catch (err) {
    next(err);
  }
});

// Add a new family row to volunteer's survey sheet
router.post('/', async (req, res, next) => {
  try {
    const check = validateSurveyBody(req.body);
    if (!check.valid) {
      return res.status(400).json({ success: false, message: check.message });
    }

    const lastRow = await FamilySurvey.findOne({ volunteer: req.portalDoc._id })
      .sort({ serialNo: -1 })
      .select('serialNo')
      .lean();
    const nextSerial = (lastRow?.serialNo || 0) + 1;

    const item = await FamilySurvey.create({
      ...check.value,
      volunteer: req.portalDoc._id,
      volunteerId: req.portalDoc.volunteerId,
      volunteerName: req.portalDoc.fullName,
      block: check.value.block || req.portalDoc.cityBlock || '',
      district: check.value.district || req.portalDoc.district || '',
      serialNo: nextSerial,
    });

    res.status(201).json({
      success: true,
      message: `Family survey #${item.serialNo} added successfully.`,
      item,
    });
  } catch (err) {
    next(err);
  }
});

// Update an existing family survey row owned by this volunteer
router.patch('/:id', async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid survey record ID.' });
    }
    const check = validateSurveyBody(req.body);
    if (!check.valid) {
      return res.status(400).json({ success: false, message: check.message });
    }

    const updated = await FamilySurvey.findOneAndUpdate(
      { _id: req.params.id, volunteer: req.portalDoc._id },
      { $set: check.value },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return res.status(404).json({ success: false, message: 'Survey record not found.' });
    }
    res.json({ success: true, item: updated });
  } catch (err) {
    next(err);
  }
});

// Delete a family survey row owned by this volunteer
router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid survey record ID.' });
    }
    const deleted = await FamilySurvey.findOneAndDelete({
      _id: req.params.id,
      volunteer: req.portalDoc._id,
    }).lean();
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Survey record not found.' });
    }
    res.json({ success: true, deletedId: req.params.id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
module.exports.computeSurveyStats = computeSurveyStats;
