const mongoose = require('mongoose');
const { ObjectId } = mongoose.Schema.Types;

const submissionSchema = new mongoose.Schema(
  {
    task: { type: ObjectId, ref: 'Task', required: true },
    trainee: { type: ObjectId, ref: 'User', required: true },
    files: [{ name: String, path: String }],
    note: String,
    status: {
      type: String,
      enum: ['submitted', 'approved', 'resubmission_requested'],
      default: 'submitted',
    },
    score: Number,
    feedback: String,
    reviewedBy: { type: ObjectId, ref: 'User' },
    reviewedAt: Date,
    history: [{ status: String, score: Number, feedback: String, at: Date }],
  },
  { timestamps: true }
);
submissionSchema.index({ task: 1, trainee: 1 }, { unique: true });

module.exports = mongoose.model('Submission', submissionSchema);
