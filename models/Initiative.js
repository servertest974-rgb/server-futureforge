const mongoose = require('mongoose');

const initiativeSchema = new mongoose.Schema(
  {
    titleEn: { type: String, required: true, trim: true },
    titleHi: { type: String, trim: true, default: '' },
    category: { type: String, required: true, trim: true, index: true },
    beneficiariesCount: { type: Number, default: 0, min: 0 },
    districtsCovered: { type: Number, default: 1, min: 0 },
    leadName: { type: String, trim: true, default: 'Shri Hariom Verma' },
    status: {
      type: String,
      enum: ['Active', 'Upcoming', 'Completed'],
      default: 'Active',
      index: true,
    },
    descriptionEn: { type: String, trim: true, default: '' },
    descriptionHi: { type: String, trim: true, default: '' },
    image: { type: String, trim: true, default: '/assets/init-education.jpg' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Initiative', initiativeSchema);
