const express = require('express');
const Counter = require('../models/Counter');
const ContactInquiry = require('../models/ContactInquiry');
const SupportPledge = require('../models/SupportPledge');
const JobVacancy = require('../models/JobVacancy');
const GuestBlogSubmission = require('../models/GuestBlogSubmission');
const {
  ALLOWED_EMAIL_RE,
  normalizeMobileNumber,
  verifyAttachmentRef,
  verifyAttachmentList,
} = require('../utils/formValidation');

const router = express.Router();

// FORM 20: Contact & General Enquiry (persists full message, location, subject, and optional attachment)
router.post('/contact-inquiries', async (req, res, next) => {
  try {
    const fullName = String(req.body.fullName || '').trim().slice(0, 120);
    const mobile = normalizeMobileNumber(req.body.mobile);
    const email = String(req.body.email || '').trim().toLowerCase().slice(0, 200);
    const state = String(req.body.state || '').trim().slice(0, 100);
    const district = String(req.body.district || '').trim().slice(0, 100);
    const cityVillage = String(req.body.cityVillage || req.body.city || '').trim().slice(0, 120);
    const enquiryCategory = String(req.body.enquiryCategory || req.body.subject || 'General Inquiry').trim().slice(0, 120);
    const subject = String(req.body.subject || enquiryCategory).trim().slice(0, 200);
    const message = String(req.body.message || '').trim().slice(0, 4000);
    const agreedToTerms = req.body.agreedToTerms !== false;

    if (!fullName) return res.status(400).json({ success: false, message: 'Full name is required.' });
    if (!/^\d{10}$/.test(mobile)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid 10-digit mobile number.' });
    }
    if (email && !ALLOWED_EMAIL_RE.test(email)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
    }
    if (!message) return res.status(400).json({ success: false, message: 'Message cannot be empty.' });
    if (!agreedToTerms) {
      return res.status(400).json({ success: false, message: 'Please accept the Terms & Privacy Policy.' });
    }

    const attachment = await verifyAttachmentRef(req.body.attachment, 'Contact Attachment');
    const inquiryId = await Counter.getNextContactId();

    const item = await ContactInquiry.create({
      inquiryId,
      fullName,
      mobile,
      email,
      state,
      district,
      cityVillage,
      enquiryCategory,
      subject,
      message,
      attachment,
      agreedToTerms: true,
    });

    res.status(201).json({
      success: true,
      inquiryId: item.inquiryId,
      registrationId: item.inquiryId,
      item,
    });
  } catch (err) {
    next(err);
  }
});

// FORM 17: Support & Donation Enquiry
router.post('/support-pledges', async (req, res, next) => {
  try {
    const organizationOrName = String(req.body.organizationOrName || req.body.fullName || '')
      .trim()
      .slice(0, 160);
    const mobile = normalizeMobileNumber(req.body.mobile);
    const email = String(req.body.email || '').trim().toLowerCase().slice(0, 200);
    const city = String(req.body.city || '').trim().slice(0, 120);
    const state = String(req.body.state || '').trim().slice(0, 100);
    const supporterType = ['Individual', 'Corporate', 'Institution', 'Other'].includes(req.body.supporterType)
      ? req.body.supporterType
      : 'Individual';
    const preferredInitiative = String(req.body.preferredInitiative || 'Education & Learning Support')
      .trim()
      .slice(0, 140);
    const supportMode = ['Financial', 'Non-Financial', 'CSR / Institutional', 'Resource / In-Kind'].includes(
      req.body.supportMode
    )
      ? req.body.supportMode
      : 'Financial';
    const supportCategory = String(req.body.supportCategory || 'Financial Contribution').trim().slice(0, 120);
    const parsedAmount = Number(req.body.amountInr || 0);
    const amountInr = Number.isFinite(parsedAmount) && parsedAmount >= 0 ? Math.trunc(parsedAmount) : 0;
    const proposedContribution = String(req.body.proposedContribution || '').trim().slice(0, 1000);
    const message = String(req.body.message || '').trim().slice(0, 2000);
    const agreedToTerms = req.body.agreedToTerms !== false;

    if (!organizationOrName) {
      return res.status(400).json({ success: false, message: 'Name or organization name is required.' });
    }
    if (!/^\d{10}$/.test(mobile)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid 10-digit mobile number.' });
    }
    if (email && !ALLOWED_EMAIL_RE.test(email)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
    }
    if (!agreedToTerms) {
      return res.status(400).json({ success: false, message: 'Please agree to the Terms & Privacy Policy.' });
    }

    const pledgeId = await Counter.getNextSupportId();
    const item = await SupportPledge.create({
      pledgeId,
      organizationOrName,
      mobile,
      email,
      city,
      state,
      supporterType,
      preferredInitiative,
      supportMode,
      supportCategory,
      amountInr,
      proposedContribution,
      message,
      agreedToTerms: true,
    });

    res.status(201).json({
      success: true,
      pledgeId: item.pledgeId,
      registrationId: item.pledgeId,
      item,
    });
  } catch (err) {
    next(err);
  }
});

// FORM 05: Job Vacancy Posting (Submit Job for Admin Approval)
router.post('/job-vacancies', async (req, res, next) => {
  try {
    const employerName = String(req.body.employerName || '').trim().slice(0, 160);
    const jobTitle = String(req.body.jobTitle || '').trim().slice(0, 160);
    const jobCategory = String(req.body.jobCategory || 'Other Job Opportunities').trim().slice(0, 120);
    const parsedVacancies = Number(req.body.numberOfVacancies || 1);
    const numberOfVacancies =
      Number.isFinite(parsedVacancies) && parsedVacancies >= 1 ? Math.min(Math.trunc(parsedVacancies), 5000) : 1;
    const employmentType = String(req.body.employmentType || 'Full Time').trim().slice(0, 80);
    const jobLocation = String(req.body.jobLocation || '').trim().slice(0, 160);
    const requiredQualification = String(req.body.requiredQualification || '').trim().slice(0, 140);
    const requiredSkills = String(req.body.requiredSkills || '').trim().slice(0, 400);
    const experienceRequired = String(req.body.experienceRequired || '0 - 2 Years').trim().slice(0, 100);
    const salaryRange = String(req.body.salaryRange || 'Negotiable').trim().slice(0, 120);
    const description = String(req.body.description || '').trim().slice(0, 4000);
    const applicationProcess = String(req.body.applicationProcess || '').trim().slice(0, 500);
    const contactEmail = String(req.body.contactEmail || '').trim().toLowerCase().slice(0, 200);
    const contactNumber = normalizeMobileNumber(req.body.contactNumber);
    const agreedToTerms = req.body.agreedToTerms === true;

    let applicationDeadline = null;
    if (req.body.applicationDeadline) {
      const parsedDate = new Date(req.body.applicationDeadline);
      if (!Number.isNaN(parsedDate.getTime())) applicationDeadline = parsedDate;
    }

    if (!employerName || !jobTitle || !jobLocation || !description) {
      return res.status(400).json({
        success: false,
        message: 'Employer name, job title, location, and job description are required.',
      });
    }
    if (!/^\d{10}$/.test(contactNumber)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid 10-digit contact number.' });
    }
    if (contactEmail && !ALLOWED_EMAIL_RE.test(contactEmail)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid contact email.' });
    }
    if (!agreedToTerms) {
      return res.status(400).json({ success: false, message: 'Please agree to the Terms & Privacy Policy.' });
    }

    const vacancyId = await Counter.getNextVacancyId();
    const item = await JobVacancy.create({
      vacancyId,
      employerName,
      jobTitle,
      jobCategory,
      numberOfVacancies,
      employmentType,
      jobLocation,
      requiredQualification,
      requiredSkills,
      experienceRequired,
      salaryRange,
      description,
      applicationDeadline,
      applicationProcess,
      contactEmail,
      contactNumber,
      agreedToTerms: true,
    });

    res.status(201).json({
      success: true,
      vacancyId: item.vacancyId,
      registrationId: item.vacancyId,
      item,
    });
  } catch (err) {
    next(err);
  }
});

// Section 13: Guest Blog Article Submission ("Write for Future Forge")
router.post('/blog-submissions', async (req, res, next) => {
  try {
    const authorName = String(req.body.authorName || '').trim().slice(0, 120);
    const profession = String(req.body.profession || '').trim().slice(0, 120);
    const organisationName = String(req.body.organisationName || '').trim().slice(0, 160);
    const mobile = req.body.mobile ? normalizeMobileNumber(req.body.mobile) : '';
    const email = String(req.body.email || '').trim().toLowerCase().slice(0, 200);
    const district = String(req.body.district || '').trim().slice(0, 100);
    const state = String(req.body.state || '').trim().slice(0, 100);
    const authorBio = String(req.body.authorBio || '').trim().slice(0, 1000);
    const title = String(req.body.title || '').trim().slice(0, 220);
    const category = String(req.body.category || 'Education & Career').trim().slice(0, 100);
    const language = req.body.language === 'English' ? 'English' : 'Hindi';
    const summary = String(req.body.summary || '').trim().slice(0, 1000);
    const content = String(req.body.content || '').trim().slice(0, 25000);
    const referenceLinks = String(req.body.referenceLinks || '').trim().slice(0, 1000);
    const socialProfile = String(req.body.socialProfile || '').trim().slice(0, 240);
    const originalContentDeclaration = req.body.originalContentDeclaration === true;
    const publicationConsent = req.body.publicationConsent === true;

    if (!authorName || !email || !title) {
      return res.status(400).json({
        success: false,
        message: 'Author name, email address, and article title are required.',
      });
    }
    if (!ALLOWED_EMAIL_RE.test(email)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
    }
    if (mobile && !/^\d{10}$/.test(mobile)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid 10-digit mobile number.' });
    }
    if (!originalContentDeclaration || !publicationConsent) {
      return res.status(400).json({
        success: false,
        message: 'Please confirm original content declaration and publication consent.',
      });
    }

    const [profilePhoto, featuredImage, supportingImages] = await Promise.all([
      verifyAttachmentRef(req.body.profilePhoto, 'Author Profile Photo'),
      verifyAttachmentRef(req.body.featuredImage, 'Featured Image'),
      verifyAttachmentList(req.body.supportingImages),
    ]);

    const submissionId = await Counter.getNextBlogSubmissionId();
    const item = await GuestBlogSubmission.create({
      submissionId,
      authorName,
      profilePhoto,
      profession,
      organisationName,
      mobile,
      email,
      district,
      state,
      authorBio,
      title,
      category,
      language,
      summary,
      content,
      featuredImage,
      supportingImages,
      referenceLinks,
      socialProfile,
      originalContentDeclaration: true,
      publicationConsent: true,
    });

    res.status(201).json({
      success: true,
      submissionId: item.submissionId,
      registrationId: item.submissionId,
      item,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
