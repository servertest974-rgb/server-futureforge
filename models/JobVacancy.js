const mongoose = require('mongoose');

const jobVacancySchema = new mongoose.Schema(
  {
    vacancyId: { type: String, required: true, unique: true, index: true },
    employerName: { type: String, required: true, trim: true, maxlength: 160 },
    jobTitle: { type: String, required: true, trim: true, maxlength: 160 },
    jobCategory: { type: String, required: true, trim: true, index: true },
    numberOfVacancies: { type: Number, default: 1, min: 1, max: 5000 },
    employmentType: { type: String, trim: true, default: 'Full Time' },
    jobLocation: { type: String, required: true, trim: true, maxlength: 160 },
    requiredQualification: { type: String, trim: true, default: '' },
    requiredSkills: { type: String, trim: true, default: '' },
    experienceRequired: { type: String, trim: true, default: '0 - 2 Years' },
    salaryRange: { type: String, trim: true, default: 'Negotiable' },
    description: { type: String, required: true, trim: true, maxlength: 4000 },
    applicationDeadline: { type: Date, default: null },
    applicationProcess: { type: String, trim: true, default: '' },
    contactEmail: { type: String, trim: true, lowercase: true, default: '' },
    contactNumber: { type: String, required: true, trim: true },
    agreedToTerms: { type: Boolean, default: true },
    status: {
      type: String,
      enum: ['Pending Approval', 'Approved', 'Rejected', 'Closed'],
      default: 'Pending Approval',
      index: true,
    },
    approvedJobListingId: { type: mongoose.Schema.Types.ObjectId, ref: 'JobListing', default: null },
    adminNotes: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('JobVacancy', jobVacancySchema);
