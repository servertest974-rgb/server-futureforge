const mongoose = require('mongoose');

const familySurveySchema = new mongoose.Schema(
  {
    volunteer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Volunteer',
      required: true,
      index: true,
    },
    volunteerId: { type: String, required: true, trim: true, index: true },
    volunteerName: { type: String, trim: true, default: '' },
    serialNo: { type: Number, required: true, min: 1 },
    villageName: { type: String, required: true, trim: true, maxlength: 120, index: true },
    block: { type: String, trim: true, default: '', maxlength: 120 },
    district: { type: String, trim: true, default: '', maxlength: 120 },

    // Columns B - F: Family Head & Population Overview
    headName: { type: String, required: true, trim: true, maxlength: 120 },
    headPhone: { type: String, required: true, trim: true, maxlength: 20 },
    totalMembers: { type: Number, required: true, min: 1, max: 100 },
    members15To50: { type: Number, default: 0, min: 0, max: 100 },
    members50Plus: { type: Number, default: 0, min: 0, max: 100 },

    // Columns G - K: Student (विद्यार्थी)
    student: {
      name: { type: String, trim: true, default: '' },
      className: { type: String, trim: true, default: '' },
      skill: { type: String, trim: true, default: '' },
      interest: { type: String, trim: true, default: '' },
      phone: { type: String, trim: true, default: '' },
    },

    // Columns L - P: Employed / Earning (रोजगार / व्यवसाय / धनोपार्जन करने वाले)
    employed: {
      name: { type: String, trim: true, default: '' },
      work: { type: String, trim: true, default: '' },
      skill: { type: String, trim: true, default: '' },
      interest: { type: String, trim: true, default: '' },
      phone: { type: String, trim: true, default: '' },
    },

    // Columns Q - U: Unemployed Youth (बेरोजगार युवा)
    unemployed: {
      name: { type: String, trim: true, default: '' },
      education: { type: String, trim: true, default: '' },
      skill: { type: String, trim: true, default: '' },
      interest: { type: String, trim: true, default: '' },
      phone: { type: String, trim: true, default: '' },
    },

    // Columns V - Y: Dropouts (पढ़ाई छोड़ने वाले युवा / विद्यार्थी)
    dropout: {
      name: { type: String, trim: true, default: '' },
      lastPassedClass: { type: String, trim: true, default: '' },
      phone: { type: String, trim: true, default: '' },
      reason: { type: String, trim: true, default: '' },
    },

    // Columns Z - AC: Other Skilled Members (अन्य कौशल युक्त सदस्य)
    skilledMember: {
      name: { type: String, trim: true, default: '' },
      skill: { type: String, trim: true, default: '' },
      age: { type: String, trim: true, default: '' },
      phone: { type: String, trim: true, default: '' },
    },

    // Columns AD - AE: Health (स्वास्थ्य)
    health: {
      patientName: { type: String, trim: true, default: '' },
      disease: { type: String, trim: true, default: '' },
    },

    // Column AF: Major Family Problem (परिवार की प्रमुख समस्या)
    majorProblem: { type: String, trim: true, default: '', maxlength: 500 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('FamilySurvey', familySurveySchema);
