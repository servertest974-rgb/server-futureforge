const mongoose = require('mongoose');

const updateBroadcastSchema = new mongoose.Schema(
  {
    subjectEn: { type: String, required: true, trim: true },
    subjectHi: { type: String, trim: true, default: '' },
    messageEn: { type: String, required: true, trim: true },
    messageHi: { type: String, trim: true, default: '' },
    audience: {
      type: String,
      enum: ['All Subscribers', 'Registered Members', 'Job Seekers', 'Volunteers'],
      default: 'All Subscribers',
    },
    recipientCount: { type: Number, default: 0, min: 0 },
    sentBy: { type: String, default: 'Admin' },
    status: { type: String, enum: ['Sent', 'Draft'], default: 'Sent' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('UpdateBroadcast', updateBroadcastSchema);
