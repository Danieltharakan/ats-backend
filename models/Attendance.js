const mongoose = require('mongoose');
const { ObjectId } = mongoose.Schema.Types;

const attendanceSchema = new mongoose.Schema(
  {
    trainee: { type: ObjectId, ref: 'User', required: true },
    date: { type: String, required: true }, // YYYY-MM-DD
    checkIn: Date,
    status: { type: String, enum: ['present', 'late'], default: 'present' },
  },
  { timestamps: true }
);
attendanceSchema.index({ trainee: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('Attendance', attendanceSchema);
