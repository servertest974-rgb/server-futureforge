const mongoose = require('mongoose');

const volunteerSchema = new mongoose.Schema(
  {
    volunteerId: { type: String, required: true, unique: true, index: true },
    registrationId: { type: String, required: true, unique: true, index: true },
    category: { type: String, default: 'Volunteer Registration', trim: true },
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    gender: {
      type: String,
      required: true,
      enum: ['Female', 'Male', 'Other', 'Prefer not to say'],
    },
    dateOfBirth: { type: Date, required: true },
    mobile: { type: String, required: true, unique: true, index: true, trim: true },
    email: { type: String, trim: true, lowercase: true, default: '' },
    state: { type: String, required: true, trim: true, maxlength: 100, index: true },
    district: { type: String, required: true, trim: true, maxlength: 100, index: true },
    cityBlock: { type: String, required: true, trim: true, maxlength: 100 },
    qualification: { type: String, trim: true, default: '' },
    areasOfInterest: {
      type: [String],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 1,
        message: 'At least one area of interest is required.',
      },
    },
    agreedToTerms: { type: Boolean, required: true },
    status: {
      type: String,
      enum: ['Pending', 'Verified', 'Active', 'Inactive', 'Rejected'],
      default: 'Pending',
      index: true,
    },
    assignedRole: { type: String, trim: true, default: 'Field Volunteer' },
    assignedDistrict: { type: String, trim: true, default: '' },
    availability: { type: String, trim: true, default: 'Flexible' },
    adminNotes: { type: String, trim: true, default: '' },
    verifiedAt: { type: Date, default: null },
    loginApproved: { type: Boolean, default: false, index: true },
    loginApprovalStatus: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Pending',
      index: true,
    },
    approvedBy: { type: String, trim: true, default: '' },
    approvedAt: { type: Date, default: null },
    rejectionReason: { type: String, trim: true, default: '' },
    passwordHash: { type: String, default: '', select: false },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Volunteer', volunteerSchema);
