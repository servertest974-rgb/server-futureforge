const mongoose = require('mongoose');

const jobListingSchema = new mongoose.Schema(
  {
    titleEn: { type: String, required: true, trim: true },
    titleHi: { type: String, trim: true, default: '' },
    companyEn: { type: String, required: true, trim: true },
    companyHi: { type: String, trim: true, default: '' },
    category: { type: String, required: true, trim: true, index: true },
    location: { type: String, required: true, trim: true },
    locationHi: { type: String, trim: true, default: '' },
    jobType: { type: String, default: 'Full Time', trim: true },
    qualification: { type: String, default: '12th Pass / Graduate', trim: true },
    experience: { type: String, default: '0 - 2 Years', trim: true },
    salaryEn: { type: String, default: 'Negotiable', trim: true },
    badge: { type: String, default: 'New', trim: true },
    descriptionEn: { type: String, trim: true, default: '' },
    descriptionHi: { type: String, trim: true, default: '' },
    status: {
      type: String,
      enum: ['Open', 'Paused', 'Closed'],
      default: 'Open',
      index: true,
    },
    applicantsCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('JobListing', jobListingSchema);
