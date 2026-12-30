const mongoose = require('mongoose');

module.exports = mongoose.model(
  'Domain',
  new mongoose.Schema(
    {
      name: { type: String, required: true, unique: true, trim: true },
      description: { type: String, trim: true },
    },
    { timestamps: true }
  )
);
