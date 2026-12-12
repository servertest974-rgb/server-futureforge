const mongoose = require('mongoose');

const attachmentSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, default: 'Document' },
    fileId: { type: mongoose.Schema.Types.ObjectId, ref: 'UploadedFile', required: true },
    fileName: { type: String, required: true, trim: true },
    mimeType: { type: String, trim: true, default: '' },
    size: { type: Number, default: 0 },
  },
  { _id: false }
);

const registrationSchema = new mongoose.Schema(
  {
    registrationId: { type: String, required: true, unique: true, index: true },
    formCode: { type: String, trim: true, default: '', index: true },
    category: { type: String, required: true, trim: true },
    fullName: { type: String, required: true, trim: true, maxlength: 160 },
    gender: { type: String, trim: true, default: '' },
    dateOfBirth: { type: Date, default: null },
    age: { type: Number, default: null, min: 0, max: 120 },
    mobile: { type: String, required: true, trim: true },
    whatsappNumber: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    state: { type: String, trim: true, default: '' },
    district: { type: String, trim: true, default: '' },
    cityBlock: { type: String, trim: true, default: '' },
    qualification: { type: String, trim: true, default: '' },
    areasOfInterest: { type: [String], default: [] },
    details: { type: mongoose.Schema.Types.Mixed, default: {} },
    attachments: { type: [attachmentSchema], default: [] },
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
