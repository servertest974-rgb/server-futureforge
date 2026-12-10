const mongoose = require('mongoose');

const eventItemSchema = new mongoose.Schema(
  {
    titleEn: { type: String, required: true, trim: true },
    titleHi: { type: String, trim: true, default: '' },
    eventDate: { type: Date, required: true },
    locationEn: { type: String, required: true, trim: true },
    locationHi: { type: String, trim: true, default: '' },
    category: { type: String, required: true, trim: true },
    attendeesExpected: { type: Number, default: 100, min: 0 },
    status: {
      type: String,
      enum: ['Upcoming', 'Ongoing', 'Completed', 'Cancelled'],
      default: 'Upcoming',
      index: true,
    },
    descriptionEn: { type: String, trim: true, default: '' },
    descriptionHi: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('EventItem', eventItemSchema);
