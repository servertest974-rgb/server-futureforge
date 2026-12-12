const mongoose = require('mongoose');

const uploadedFileSchema = new mongoose.Schema(
  {
    originalName: { type: String, required: true, trim: true, maxlength: 180 },
    mimeType: { type: String, required: true, trim: true },
    size: { type: Number, required: true, min: 1, max: 2 * 1024 * 1024 },
    category: { type: String, trim: true, default: 'general', index: true },
    visibility: {
      type: String,
      enum: ['private', 'public'],
      default: 'private',
    },
    data: { type: Buffer, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('UploadedFile', uploadedFileSchema);
