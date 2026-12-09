const mongoose = require('mongoose');

const schemeSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    titleHi: { type: String, trim: true, default: '' },
    state: { type: String, default: 'All India', trim: true, index: true },
    category: { type: String, required: true, trim: true, index: true },
    ministry: { type: String, trim: true, default: '' },
    description: { type: String, required: true, trim: true },
    descriptionHi: { type: String, trim: true, default: '' },
    benefits: { type: String, trim: true, default: '' },
    officialLink: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Scheme', schemeSchema);
