const mongoose = require('mongoose');

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

/**
 * Generate atomic sequential Registration ID in format FFF-YYYY-XXXX.
 */
counterSchema.statics.getNextRegistrationId = async function getNextRegistrationId() {
  const year = new Date().getFullYear();
  const key = `quick_reg_${year}`;
  const doc = await this.findByIdAndUpdate(key, { $inc: { seq: 1 } }, { new: true, upsert: true });
  return `FFF-${year}-${String(doc.seq).padStart(4, '0')}`;
};

module.exports = mongoose.model('Counter', counterSchema);
