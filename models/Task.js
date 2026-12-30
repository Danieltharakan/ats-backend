const mongoose = require('mongoose');
const { ObjectId } = mongoose.Schema.Types;

module.exports = mongoose.model(
  'Task',
  new mongoose.Schema(
    {
      title: { type: String, required: true, trim: true },
      description: String,
      domain: { type: ObjectId, ref: 'Domain' },
      assignedBy: { type: ObjectId, ref: 'User', required: true },
      assignedTo: [{ type: ObjectId, ref: 'User' }],
      mode: { type: String, enum: ['individual', 'batch'], default: 'individual' },
      dueDate: Date,
      maxScore: { type: Number, default: 100 },
      attachments: [{ name: String, path: String }],
    },
    { timestamps: true }
  )
);
