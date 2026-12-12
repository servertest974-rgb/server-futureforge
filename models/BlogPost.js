const mongoose = require('mongoose');

const blogPostSchema = new mongoose.Schema(
  {
    titleEn: { type: String, required: true, trim: true },
    titleHi: { type: String, trim: true, default: '' },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    category: { type: String, required: true, trim: true, index: true },
    tags: { type: [String], default: [] },
    author: { type: String, default: 'Future Forge Editorial Team', trim: true },
    authorRole: { type: String, default: 'Editorial Contributor', trim: true },
    authorBio: { type: String, default: '', trim: true },
    excerptEn: { type: String, trim: true, default: '' },
    excerptHi: { type: String, trim: true, default: '' },
    contentEn: { type: String, trim: true, default: '' },
    contentHi: { type: String, trim: true, default: '' },
    coverImage: { type: String, trim: true, default: '/assets/blog-1.jpg' },
    readingTimeMinutes: { type: Number, default: 5, min: 1 },
    featured: { type: Boolean, default: false, index: true },
    likes: { type: Number, default: 0, min: 0 },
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
