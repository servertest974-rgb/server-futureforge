const mongoose = require('mongoose');

const attachmentRefSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, default: 'Attachment' },
    fileId: { type: mongoose.Schema.Types.ObjectId, ref: 'UploadedFile', required: true },
    fileName: { type: String, required: true, trim: true },
    mimeType: { type: String, trim: true, default: '' },
    size: { type: Number, default: 0 },
  },
  { _id: false }
);

const contactInquirySchema = new mongoose.Schema(
  {
    inquiryId: { type: String, required: true, unique: true, index: true },
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    mobile: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, default: '' },
    state: { type: String, trim: true, default: '' },
    district: { type: String, trim: true, default: '' },
    cityVillage: { type: String, trim: true, default: '' },
    enquiryCategory: { type: String, trim: true, default: 'General Inquiry' },
    subject: { type: String, trim: true, default: 'General Inquiry', maxlength: 200 },
    message: { type: String, required: true, trim: true, maxlength: 4000 },
    attachment: { type: attachmentRefSchema, default: null },
    agreedToTerms: { type: Boolean, default: true },
    status: {
      type: String,
      enum: ['New', 'In Review', 'Resolved', 'Archived'],
      default: 'New',
      index: true,
    },
    adminNotes: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ContactInquiry', contactInquirySchema);
