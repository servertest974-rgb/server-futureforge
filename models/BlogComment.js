const mongoose = require('mongoose');

const blogCommentSchema = new mongoose.Schema(
  {
    postId: { type: mongoose.Schema.Types.ObjectId, ref: 'BlogPost', required: true, index: true },
    postSlug: { type: String, required: true, lowercase: true, trim: true, index: true },
    authorName: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, trim: true, lowercase: true, default: '', maxlength: 120 },
    cityOrDistrict: { type: String, trim: true, default: '', maxlength: 100 },
    comment: { type: String, required: true, trim: true, maxlength: 2000 },
    status: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Pending',
      index: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('BlogComment', blogCommentSchema);
