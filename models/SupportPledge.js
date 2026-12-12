const mongoose = require('mongoose');

const supportPledgeSchema = new mongoose.Schema(
  {
    pledgeId: { type: String, required: true, unique: true, index: true },
    organizationOrName: { type: String, required: true, trim: true, maxlength: 160 },
    mobile: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, default: '' },
    city: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: '' },
    supporterType: {
      type: String,
      enum: ['Individual', 'Corporate', 'Institution', 'Other'],
      default: 'Individual',
    },
    preferredInitiative: { type: String, trim: true, default: 'Education & Learning Support' },
    supportMode: {
      type: String,
      enum: ['Financial', 'Non-Financial', 'CSR / Institutional', 'Resource / In-Kind'],
      default: 'Financial',
    },
    supportCategory: { type: String, trim: true, default: 'Financial Contribution' },
    amountInr: { type: Number, default: 0, min: 0 },
    proposedContribution: { type: String, trim: true, default: '', maxlength: 1000 },
    message: { type: String, trim: true, default: '', maxlength: 2000 },
    agreedToTerms: { type: Boolean, default: true },
    status: {
      type: String,
      enum: ['Pending', 'Contacted', 'Confirmed', 'Completed', 'Archived'],
      default: 'Pending',
      index: true,
    },
    adminNotes: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SupportPledge', supportPledgeSchema);
