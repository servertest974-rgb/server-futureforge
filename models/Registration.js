const mongoose = require('mongoose');

const registrationSchema = new mongoose.Schema(
  {
    registrationId: { type: String, required: true, unique: true, index: true },
    category: { type: String, required: true, trim: true },
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    gender: { type: String, trim: true, default: '' },
    dateOfBirth: { type: Date, default: null },
    mobile: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, default: '' },
    state: { type: String, trim: true, default: '' },
    district: { type: String, trim: true, default: '' },
    cityBlock: { type: String, trim: true, default: '' },
    qualification: { type: String, trim: true, default: '' },
    areasOfInterest: { type: [String], default: [] },
    agreedToTerms: { type: Boolean, required: true },
    status: {
      type: String,
      enum: ['Pending', 'Reviewed', 'Approved', 'Rejected'],
      default: 'Pending',
      index: true,
    },
    adminNotes: { type: String, trim: true, default: '' },
    passwordHash: { type: String, default: '', select: false },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Registration', registrationSchema);
