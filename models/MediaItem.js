const mongoose = require('mongoose');

const mediaItemSchema = new mongoose.Schema(
  {
    titleEn: { type: String, required: true, trim: true },
    titleHi: { type: String, trim: true, default: '' },
    type: {
      type: String,
      enum: ['Photo', 'Video', 'Press', 'Banner'],
      default: 'Photo',
      index: true,
    },
    category: { type: String, trim: true, default: 'General' },
    url: { type: String, required: true, trim: true },
    captionEn: { type: String, trim: true, default: '' },
    captionHi: { type: String, trim: true, default: '' },
    featured: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('MediaItem', mediaItemSchema);
