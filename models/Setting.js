const mongoose = require('mongoose');

module.exports = mongoose.model(
  'Setting',
  new mongoose.Schema({
    key: { type: String, default: 'platform', unique: true },
    platformName: { type: String, default: 'ATS' },
    attendanceStartTime: { type: String, default: '09:00' },
    lateAfter: { type: String, default: '09:30' },
    maxFileSizeMB: { type: Number, default: 10 },
    allowResubmission: { type: Boolean, default: true },
    trainerCanAssignTasks: { type: Boolean, default: true },
    trainerCanReviewTasks: { type: Boolean, default: true },
  })
);
