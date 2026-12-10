const mongoose = require('mongoose');

const quickRegistrationSchema = new mongoose.Schema(
  {
    registrationId: { type: String, required: true, unique: true, index: true },
    category: { type: String, required: true, trim: true },
    fullName: { type: String, required: true, trim: true },
    mobile: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['Pending', 'Reviewed', 'Approved', 'Archived'],
      default: 'Pending',
      index: true,
    },
    adminNotes: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('QuickRegistration', quickRegistrationSchema);
