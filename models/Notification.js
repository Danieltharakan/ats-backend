const mongoose = require('mongoose');
const { ObjectId } = mongoose.Schema.Types;

module.exports = mongoose.model(
  'Notification',
  new mongoose.Schema(
    {
      title: { type: String, required: true },
      message: { type: String, required: true },
      sender: { type: ObjectId, ref: 'User' },
      recipients: [{ type: ObjectId, ref: 'User' }],
      readBy: [{ type: ObjectId, ref: 'User' }],
    },
    { timestamps: true }
  )
);
