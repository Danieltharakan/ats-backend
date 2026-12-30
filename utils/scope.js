const User = require('../models/User');

// Trainees visible to the current staff user.
exports.traineeFilter = (user, extra = {}) => {
  const f = { role: 'trainee', ...extra };
  if (user.role === 'trainer') f.trainer = user._id;
  return f;
};
exports.scopedTraineeIds = (user) => User.find(exports.traineeFilter(user)).distinct('_id');
