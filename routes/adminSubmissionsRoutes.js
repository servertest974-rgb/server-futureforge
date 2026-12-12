const express = require('express');
const mongoose = require('mongoose');
const UploadedFile = require('../models/UploadedFile');
const ContactInquiry = require('../models/ContactInquiry');
const SupportPledge = require('../models/SupportPledge');
const JobVacancy = require('../models/JobVacancy');
const JobListing = require('../models/JobListing');
const GuestBlogSubmission = require('../models/GuestBlogSubmission');
const BlogPost = require('../models/BlogPost');
const BlogComment = require('../models/BlogComment');
const { requireAdmin } = require('../utils/adminAuth');

const router = express.Router();

const escapeRegex = (val) => String(val || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const slugify = (val) =>
  String(val || 'post')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || `post-${Date.now()}`;

const mountSubmissionCrud = (basePath, Model, searchFields = [], allowedStatuses = [], writeRoles = ['Super Admin', 'Coordinator']) => {
  router.get(basePath, async (req, res, next) => {
    try {
      const filter = {};
      const status = String(req.query.status || '').trim();
      const q = String(req.query.q || '').trim();
      if (status && status !== 'All') filter.status = status;
      if (q && searchFields.length > 0) {
        const rx = { $regex: escapeRegex(q), $options: 'i' };
        filter.$or = searchFields.map((field) => ({ [field]: rx }));
      }
      const items = await Model.find(filter).sort({ createdAt: -1 }).lean();
      res.json({ success: true, count: items.length, items });
    } catch (err) {
      next(err);
    }
  });

  router.patch(`${basePath}/:id`, requireAdmin(writeRoles), async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ success: false, message: 'Invalid record identifier.' });
      }
      const updates = {};
      if (req.body.status !== undefined) {
        const nextStatus = String(req.body.status).trim();
        if (allowedStatuses.length > 0 && !allowedStatuses.includes(nextStatus)) {
          return res.status(400).json({ success: false, message: 'Invalid status value.' });
        }
        updates.status = nextStatus;
      }
      if (req.body.adminNotes !== undefined) {
        updates.adminNotes = String(req.body.adminNotes).trim().slice(0, 1000);
      }
      const item = await Model.findByIdAndUpdate(req.params.id, updates, {
        new: true,
        runValidators: true,
      }).lean();
      if (!item) return res.status(404).json({ success: false, message: 'Record not found.' });
      res.json({ success: true, item });
    } catch (err) {
      next(err);
    }
  });

  router.delete(`${basePath}/:id`, requireAdmin(writeRoles), async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ success: false, message: 'Invalid record identifier.' });
      }
      const deleted = await Model.findByIdAndDelete(req.params.id).lean();
      if (!deleted) return res.status(404).json({ success: false, message: 'Record not found.' });
      res.json({ success: true, deletedId: req.params.id });
    } catch (err) {
      next(err);
    }
  });
};

// Download / preview any uploaded attachment under Admin session
router.get('/uploads/:id', async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid file ID.' });
    }
    const file = await UploadedFile.findById(req.params.id).lean();
    if (!file) {
      return res.status(404).json({ success: false, message: 'Uploaded file not found.' });
    }
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', 'sandbox');
    res.setHeader('Content-Disposition', `attachment; filename="${file.originalName}"`);
    return res.send(Buffer.from(file.data.buffer || file.data));
  } catch (err) {
    return next(err);
  }
});

mountSubmissionCrud(
  '/contact-inquiries',
  ContactInquiry,
  ['inquiryId', 'fullName', 'mobile', 'email', 'district', 'subject', 'message'],
  ['New', 'In Review', 'Resolved', 'Archived'],
  ['Super Admin', 'Coordinator']
);

mountSubmissionCrud(
  '/support-pledges',
  SupportPledge,
  ['pledgeId', 'organizationOrName', 'mobile', 'email', 'city', 'state', 'preferredInitiative'],
  ['Pending', 'Contacted', 'Confirmed', 'Completed', 'Archived'],
  ['Super Admin', 'Coordinator']
);

mountSubmissionCrud(
  '/job-vacancies',
  JobVacancy,
  ['vacancyId', 'employerName', 'jobTitle', 'jobCategory', 'jobLocation'],
  ['Pending Approval', 'Approved', 'Rejected', 'Closed'],
  ['Super Admin', 'Coordinator']
);

// Approve Form 05 job vacancy and publish directly into live JobListing collection
router.post('/job-vacancies/:id/approve', requireAdmin(['Super Admin', 'Coordinator']), async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid job vacancy ID.' });
    }
    const vacancy = await JobVacancy.findById(req.params.id);
    if (!vacancy) return res.status(404).json({ success: false, message: 'Job vacancy not found.' });

    let listing = null;
    if (vacancy.approvedJobListingId) {
      listing = await JobListing.findById(vacancy.approvedJobListingId);
    }
    if (!listing) {
      listing = await JobListing.create({
        titleEn: vacancy.jobTitle,
        companyEn: vacancy.employerName,
        category: vacancy.jobCategory,
        location: vacancy.jobLocation,
        jobType: vacancy.employmentType || 'Full Time',
        qualification: vacancy.requiredQualification || '12th Pass / Graduate',
        experience: vacancy.experienceRequired || '0 - 2 Years',
        salaryEn: vacancy.salaryRange || 'Negotiable',
        badge: 'New',
        descriptionEn: vacancy.description,
        status: 'Open',
      });
    } else {
      listing.status = 'Open';
      await listing.save();
    }

    vacancy.status = 'Approved';
    vacancy.approvedJobListingId = listing._id;
    await vacancy.save();

    res.json({ success: true, item: vacancy.toObject(), jobListing: listing.toObject() });
  } catch (err) {
    next(err);
  }
});

mountSubmissionCrud(
  '/blog-submissions',
  GuestBlogSubmission,
  ['submissionId', 'authorName', 'email', 'title', 'category', 'district'],
  ['Pending Review', 'Approved', 'Published', 'Rejected'],
  ['Super Admin', 'Editor']
);

mountSubmissionCrud(
  '/blog-comments',
  BlogComment,
  ['postSlug', 'authorName', 'cityOrDistrict', 'comment'],
  ['Pending', 'Approved', 'Rejected'],
  ['Super Admin', 'Editor']
);

// Approve & publish a guest article submission directly into BlogPost
router.post('/blog-submissions/:id/publish', requireAdmin(['Super Admin', 'Editor']), async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid blog submission ID.' });
    }
    const submission = await GuestBlogSubmission.findById(req.params.id);
    if (!submission) return res.status(404).json({ success: false, message: 'Blog submission not found.' });

    let post = null;
    if (submission.publishedPostId) {
      post = await BlogPost.findById(submission.publishedPostId);
    }

    let coverImage = '/assets/blog-1.jpg';
    if (submission.featuredImage?.fileId) {
      await UploadedFile.findByIdAndUpdate(submission.featuredImage.fileId, { visibility: 'public' });
      coverImage = `/api/uploads/${submission.featuredImage.fileId}`;
    }

    if (!post) {
      const isHi = submission.language === 'Hindi';
      const baseSlug = slugify(submission.title);
      post = await BlogPost.create({
        titleEn: submission.title,
        titleHi: isHi ? submission.title : '',
        slug: `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`,
        category: submission.category || 'Education & Career',
        author: submission.authorName,
        excerptEn: submission.summary || submission.title,
        excerptHi: isHi ? submission.summary : '',
        contentEn: submission.content || submission.summary || submission.title,
        contentHi: isHi ? submission.content || submission.summary : '',
        coverImage,
        status: 'Published',
        publishedAt: new Date(),
      });
    } else {
      post.status = 'Published';
      post.publishedAt = post.publishedAt || new Date();
      await post.save();
    }

    submission.status = 'Published';
    submission.publishedPostId = post._id;
    await submission.save();

    res.json({ success: true, item: submission.toObject(), blogPost: post.toObject() });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
