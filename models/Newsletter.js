const mongoose = require('mongoose');

const newsletterSchema = new mongoose.Schema(
  {
    fullName: { type: String, trim: true, default: '', maxlength: 120 },
    email: {
      type: String,
      required: [true, 'Email address is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    whatsappNumber: { type: String, trim: true, default: '' },
    areaOfInterest: { type: String, trim: true, default: '' },
    consent: { type: Boolean, default: true },
    status: {
      type: String,
      enum: ['Active', 'Unsubscribed'],
      default: 'Active',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Newsletter', newsletterSchema);
