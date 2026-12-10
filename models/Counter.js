const mongoose = require('mongoose');

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

const getNextSequenceId = async (Model, keyPrefix, idPrefix) => {
  const year = new Date().getFullYear();
  const key = `${keyPrefix}_${year}`;
  const doc = await Model.findByIdAndUpdate(key, { $inc: { seq: 1 } }, { new: true, upsert: true });
  return `${idPrefix}-${year}-${String(doc.seq).padStart(4, '0')}`;
};

/**
 * Generate atomic sequential Registration ID in format FFF-YYYY-XXXX.
 */
counterSchema.statics.getNextRegistrationId = function getNextRegistrationId() {
  return getNextSequenceId(this, 'quick_reg', 'FFF');
};

/**
 * Generate atomic sequential Volunteer ID in format FFF-VOL-YYYY-XXXX.
 */
counterSchema.statics.getNextVolunteerId = function getNextVolunteerId() {
  return getNextSequenceId(this, 'volunteer_reg', 'FFF-VOL');
};

module.exports = mongoose.model('Counter', counterSchema);
