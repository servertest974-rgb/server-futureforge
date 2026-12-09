const mongoose = require('mongoose');

const quickRegistrationSchema = new mongoose.Schema(
  {
    registrationId: { type: String, required: true, unique: true, index: true },
    category: { type: String, required: true, trim: true },
    fullName: { type: String, required: true, trim: true },
    mobile: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('QuickRegistration', quickRegistrationSchema);
