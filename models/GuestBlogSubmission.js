const mongoose = require('mongoose');

const imageRefSchema = new mongoose.Schema(
  {
    fileId: { type: mongoose.Schema.Types.ObjectId, ref: 'UploadedFile', required: true },
    fileName: { type: String, required: true, trim: true },
    mimeType: { type: String, trim: true, default: '' },
    size: { type: Number, default: 0 },
  },
  { _id: false }
);

const guestBlogSubmissionSchema = new mongoose.Schema(
  {
    submissionId: { type: String, required: true, unique: true, index: true },
    authorName: { type: String, required: true, trim: true, maxlength: 120 },
    profilePhoto: { type: imageRefSchema, default: null },
    profession: { type: String, trim: true, default: '' },
    organisationName: { type: String, trim: true, default: '' },
    mobile: { type: String, trim: true, default: '' },
    email: { type: String, required: true, trim: true, lowercase: true },
    district: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: '' },
    authorBio: { type: String, trim: true, default: '', maxlength: 1000 },
    title: { type: String, required: true, trim: true, maxlength: 220 },
    category: { type: String, trim: true, default: 'Education & Career' },
    language: { type: String, enum: ['Hindi', 'English'], default: 'Hindi' },
    summary: { type: String, trim: true, default: '', maxlength: 1000 },
    content: { type: String, trim: true, default: '', maxlength: 25000 },
    featuredImage: { type: imageRefSchema, default: null },
    supportingImages: { type: [imageRefSchema], default: [] },
    referenceLinks: { type: String, trim: true, default: '' },
    socialProfile: { type: String, trim: true, default: '' },
    originalContentDeclaration: { type: Boolean, default: true },
    publicationConsent: { type: Boolean, default: true },
    status: {
      type: String,
      enum: ['Pending Review', 'Approved', 'Published', 'Rejected'],
      default: 'Pending Review',
      index: true,
    },
    publishedPostId: { type: mongoose.Schema.Types.ObjectId, ref: 'BlogPost', default: null },
    adminNotes: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('GuestBlogSubmission', guestBlogSubmissionSchema);
