const mongoose = require('mongoose');

const blogPostSchema = new mongoose.Schema(
  {
    titleEn: { type: String, required: true, trim: true },
    titleHi: { type: String, trim: true, default: '' },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    category: { type: String, required: true, trim: true, index: true },
    author: { type: String, default: 'Future Forge Editorial Team', trim: true },
    excerptEn: { type: String, trim: true, default: '' },
    excerptHi: { type: String, trim: true, default: '' },
    contentEn: { type: String, trim: true, default: '' },
    contentHi: { type: String, trim: true, default: '' },
    coverImage: { type: String, trim: true, default: '/assets/blog-1.jpg' },
    status: {
      type: String,
      enum: ['Published', 'Draft'],
      default: 'Published',
      index: true,
    },
    views: { type: Number, default: 0, min: 0 },
    publishedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.model('BlogPost', blogPostSchema);
