const mongoose = require('mongoose');
const { ObjectId } = mongoose.Schema.Types;

module.exports = mongoose.model(
  'Doubt',
  new mongoose.Schema(
    {
      trainee: { type: ObjectId, ref: 'User', required: true },
      trainer: { type: ObjectId, ref: 'User' },
      task: { type: ObjectId, ref: 'Task' },
      question: { type: String, required: true },
      answer: String,
      answeredBy: { type: ObjectId, ref: 'User' },
      status: { type: String, enum: ['open', 'answered'], default: 'open' },
    },
    { timestamps: true }
  )
);
