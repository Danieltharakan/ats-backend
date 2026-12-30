const mongoose = require('mongoose');
const { ObjectId } = mongoose.Schema.Types;

module.exports = mongoose.model(
  'Leave',
  new mongoose.Schema(
    {
      trainee: { type: ObjectId, ref: 'User', required: true },
      fromDate: { type: String, required: true }, // YYYY-MM-DD
      toDate: { type: String, required: true },
      reason: { type: String, required: true },
      status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
      decidedBy: { type: ObjectId, ref: 'User' },
    },
    { timestamps: true }
  )
);
