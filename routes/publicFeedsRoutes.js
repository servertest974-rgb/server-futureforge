const express = require('express');
const mongoose = require('mongoose');
const BlogPost = require('../models/BlogPost');
const BlogComment = require('../models/BlogComment');
const MediaItem = require('../models/MediaItem');
const UpdateBroadcast = require('../models/UpdateBroadcast');
const Initiative = require('../models/Initiative');
const JobListing = require('../models/JobListing');
const Registration = require('../models/Registration');
const QuickRegistration = require('../models/QuickRegistration');
const Volunteer = require('../models/Volunteer');
const FamilySurvey = require('../models/FamilySurvey');
const EventItem = require('../models/EventItem');
const Scheme = require('../models/Scheme');
const SiteSetting = require('../models/SiteSetting');
const { ensureAdminSeedData } = require('../utils/adminSeed');
const { ALLOWED_EMAIL_RE } = require('../utils/formValidation');

const router = express.Router();

// 1. Single Blog Post Reader + View Counter + Related Posts + Approved Comments
router.get('/blog/:slug', async (req, res, next) => {
  try {
    await ensureAdminSeedData(mongoose.connection);
    const key = String(req.params.slug || '').trim().toLowerCase();
    if (!key) {
      return res.status(400).json({ success: false, message: 'Blog article slug is required.' });
    }

    const query = mongoose.Types.ObjectId.isValid(key)
      ? { $or: [{ slug: key }, { _id: key }], status: 'Published' }
      : { slug: key, status: 'Published' };

    const post = await BlogPost.findOneAndUpdate(
      query,
      { $inc: { views: 1 } },
      { new: true }
    ).lean();

    if (!post) {
      return res.status(404).json({ success: false, message: 'Blog article not found.' });
    }

    const [relatedPosts, comments] = await Promise.all([
      BlogPost.find({
        _id: { $ne: post._id },
        status: 'Published',
        category: post.category,
      })
        .sort({ publishedAt: -1, createdAt: -1 })
        .limit(3)
        .lean(),
      BlogComment.find({ postId: post._id, status: 'Approved' })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
    ]);

    res.json({ success: true, post, relatedPosts, comments });
  } catch (err) {
    next(err);
  }
});

// 2. Submit Moderated Reader Comment on /blog/[slug]
router.post('/blog/:slug/comments', async (req, res, next) => {
  try {
    await ensureAdminSeedData(mongoose.connection);
    const key = String(req.params.slug || '').trim().toLowerCase();
    const post = await BlogPost.findOne({ slug: key, status: 'Published' }).lean();
    if (!post) {
      return res.status(404).json({ success: false, message: 'Blog article not found.' });
    }

    const authorName = String(req.body.authorName || '').trim().slice(0, 100);
    const email = String(req.body.email || '').trim().toLowerCase().slice(0, 120);
    const cityOrDistrict = String(req.body.cityOrDistrict || '').trim().slice(0, 100);
    const comment = String(req.body.comment || '').trim().slice(0, 2000);

    if (!authorName || authorName.length < 2) {
      return res.status(400).json({ success: false, message: 'Please enter your name.' });
    }
    if (email && !ALLOWED_EMAIL_RE.test(email)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
    }
    if (!comment || comment.length < 4) {
      return res.status(400).json({ success: false, message: 'Please write a meaningful comment.' });
    }

    const record = await BlogComment.create({
      postId: post._id,
      postSlug: post.slug,
      authorName,
      email,
      cityOrDistrict,
      comment,
      status: 'Pending',
    });

    res.status(201).json({
      success: true,
      message: 'Your comment has been submitted and will appear once approved by Editorial Review.',
      comment: {
        _id: record._id,
        authorName: record.authorName,
        cityOrDistrict: record.cityOrDistrict,
        comment: record.comment,
        status: record.status,
        createdAt: record.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

// 3. Public Media Centre Feed (Photo, Video, Press, Banners)
router.get('/media', async (req, res, next) => {
  try {
    await ensureAdminSeedData(mongoose.connection);
    const filter = {};
    const type = String(req.query.type || '').trim();
    if (type && type !== 'All') filter.type = type;

    const items = await MediaItem.find(filter).sort({ featured: -1, createdAt: -1 }).lean();
    res.json({ success: true, count: items.length, items });
  } catch (err) {
    next(err);
  }
});

// 4. Public Announcements & Updates Feed
router.get('/updates', async (req, res, next) => {
  try {
    await ensureAdminSeedData(mongoose.connection);
    const updates = await UpdateBroadcast.find({ status: 'Sent' })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();
    res.json({ success: true, count: updates.length, updates });
  } catch (err) {
    next(err);
  }
});

// 5. Public Real-Time Impact Aggregation (Home & Initiatives)
router.get('/impact', async (req, res, next) => {
  try {
    await ensureAdminSeedData(mongoose.connection);
    const [
      fullRegs,
      quickRegs,
      volunteers,
      initiatives,
      openJobs,
      publishedBlogs,
      eventsCount,
      schemesCount,
      mediaCount,
      surveysCount,
      womenRegs,
      womenVols,
      districtList,
      surveyVillages,
    ] = await Promise.all([
      Registration.countDocuments(),
      QuickRegistration.countDocuments(),
      Volunteer.countDocuments(),
      Initiative.find().lean(),
      JobListing.countDocuments({ status: 'Open' }),
      BlogPost.countDocuments({ status: 'Published' }),
      EventItem.countDocuments(),
      Scheme.countDocuments(),
      MediaItem.countDocuments(),
      FamilySurvey.countDocuments(),
      Registration.countDocuments({ $or: [{ gender: 'Female' }, { category: /Women/i }] }),
      Volunteer.countDocuments({ gender: 'Female' }),
      Registration.distinct('district', { district: { $ne: '' } }),
      FamilySurvey.distinct('villageName', { villageName: { $ne: '' } }),
    ]);

    const initiativeBeneficiaries = initiatives.reduce(
      (sum, item) => sum + (Number(item.beneficiariesCount) || 0),
      0
    );
    const maxInitiativeDistricts = initiatives.reduce(
      (max, item) => Math.max(max, Number(item.districtsCovered) || 0),
      0
    );

    const byCategory = {};
    for (const item of initiatives) {
      byCategory[item.category] = (byCategory[item.category] || 0) + (Number(item.beneficiariesCount) || 0);
    }

    const totalRegistrations = fullRegs + quickRegs + volunteers;

    res.json({
      success: true,
      impact: {
        totalRegistrations,
        liveVolunteers: volunteers,
        liveOpenJobs: openJobs,
        publishedBlogs,
        activeInitiatives: initiatives.filter((i) => i.status === 'Active').length,
        totalInitiatives: initiatives.length,
        initiativeBeneficiaries,
        districtsCovered: Math.max(maxInitiativeDistricts, districtList.length),
        villagesSurveyed: surveyVillages.length,
        familiesSurveyed: surveysCount,
        eventsCount,
        schemesCount,
        mediaCount,
        womenConnectedLive: womenRegs + womenVols,
        educationAndCareerCount: byCategory.Education || 0,
        employmentBeneficiaries: byCategory.Employment || 0,
        skillsBeneficiaries: byCategory.Skills || 0,
        womenBeneficiaries: byCategory['Women Empowerment'] || 0,
        healthBeneficiaries: byCategory.Health || 0,
        ruralBeneficiaries: byCategory['Rural Development'] || 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

// 6. Public Site Settings & Contact Metadata
router.get('/site-settings', async (req, res, next) => {
  try {
    await ensureAdminSeedData(mongoose.connection);
    const settings = await SiteSetting.findOne({ key: 'global' }).lean();
    res.json({ success: true, settings });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
