const User = require('../models/User');
const Task = require('../models/Task');
const Submission = require('../models/Submission');
const ah = require('../utils/asyncHandler');
const { traineeFilter } = require('../utils/scope');
const {
  cleanStr,
  isValidObjectId,
  validatePersonName,
  validateEmail,
  validatePassword,
  parseAndValidatePhone,
  sendErrors,
} = require('../utils/validators');

// Admin: trainees or trainers. Trainer: only their own trainees.
exports.list = ah(async (req, res) => {
  const role = req.query.role === 'trainer' ? 'trainer' : 'trainee';
  if (role === 'trainer' && req.user.role !== 'admin') return res.status(403).json({ message: 'Admins only' });
  const filter = role === 'trainee' ? traineeFilter(req.user) : { role: 'trainer' };
  if (req.query.domain) filter.domain = req.query.domain;
  if (req.query.status) filter.status = req.query.status;
  const users = await User.find(filter).populate('domain', 'name').populate('trainer', 'name').sort('name').lean();
  if (role === 'trainee') {
    // pending review count per trainee
    const pending = await Submission.aggregate([
      { $match: { status: 'submitted', trainee: { $in: users.map((u) => u._id) } } },
      { $group: { _id: '$trainee', n: { $sum: 1 } } },
    ]);
    const map = Object.fromEntries(pending.map((p) => [String(p._id), p.n]));
    users.forEach((u) => (u.pendingReviews = map[String(u._id)] || 0));
  } else {
    const counts = await User.aggregate([
      { $match: { role: 'trainee', trainer: { $ne: null } } },
      { $group: { _id: '$trainer', n: { $sum: 1 } } },
    ]);
    const map = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
    users.forEach((u) => (u.traineeCount = map[String(u._id)] || 0));
  }
  res.json(users);
});

exports.create = ah(async (req, res) => {
  const role = req.body.role;
  const name = cleanStr(req.body.name);
  const email = cleanStr(req.body.email).toLowerCase();
  const password = req.body.password;
  const domain = cleanStr(req.body.domain);
  const trainer = cleanStr(req.body.trainer);
  const status = req.body.status || 'active';
  const phoneCheck = parseAndValidatePhone(req.body.phone, req.body.countryCode, { required: true });

  if (sendErrors(res, {
    role: !['trainer', 'trainee'].includes(role) ? 'Role must be trainer or trainee' : null,
    name: validatePersonName(name),
    email: validateEmail(email),
    password: validatePassword(password, { required: true }),
    phone: phoneCheck.error,
    domain: domain && !isValidObjectId(domain) ? 'Select a valid domain' : null,
    trainer: role === 'trainee' && trainer && !isValidObjectId(trainer) ? 'Select a valid trainer' : null,
    status: !['active', 'inactive'].includes(status) ? 'Status must be active or inactive' : null,
  })) return;

  if (await User.exists({ email })) {
    return res.status(400).json({ message: 'An account with this email already exists', errors: { email: 'An account with this email already exists' } });
  }
  const u = await User.create({
    name, email, password, role,
    domain: domain || undefined,
    trainer: role === 'trainee' ? trainer || undefined : undefined,
    phone: phoneCheck.value,
    status,
  });
  res.status(201).json({ _id: u._id });
});

exports.update = ah(async (req, res) => {
  const u = await User.findById(req.params.id);
  if (!u || u.role === 'admin') return res.status(404).json({ message: 'User not found' });

  const errors = {};
  if (req.body.name !== undefined) {
    errors.name = validatePersonName(req.body.name);
    if (!errors.name) u.name = cleanStr(req.body.name);
  }
  if (req.body.email !== undefined) {
    errors.email = validateEmail(req.body.email);
    if (!errors.email) {
      const email = cleanStr(req.body.email).toLowerCase();
      if (await User.exists({ _id: { $ne: u._id }, email })) errors.email = 'An account with this email already exists';
      else u.email = email;
    }
  }
  if (req.body.phone !== undefined || req.body.countryCode !== undefined) {
    const phoneCheck = parseAndValidatePhone(req.body.phone, req.body.countryCode, { required: true });
    errors.phone = phoneCheck.error;
    if (!errors.phone) u.phone = phoneCheck.value;
  }
  if (req.body.status !== undefined) {
    if (!['active', 'inactive'].includes(req.body.status)) errors.status = 'Status must be active or inactive';
    else u.status = req.body.status;
  }
  if (req.body.domain !== undefined) {
    const domain = cleanStr(req.body.domain);
    if (domain && !isValidObjectId(domain)) errors.domain = 'Select a valid domain';
    else u.domain = domain || undefined;
  }
  if (u.role === 'trainee' && req.body.trainer !== undefined) {
    const trainer = cleanStr(req.body.trainer);
    if (trainer && !isValidObjectId(trainer)) errors.trainer = 'Select a valid trainer';
    else u.trainer = trainer || undefined;
  }
  if (req.body.password) {
    errors.password = validatePassword(req.body.password, { required: false, label: 'New password' });
    if (!errors.password) u.password = req.body.password;
  }
  if (sendErrors(res, errors)) return;

  await u.save();
  res.json({ _id: u._id });
});

exports.remove = ah(async (req, res) => {
  const u = await User.findById(req.params.id);
  if (!u || u.role === 'admin') return res.status(404).json({ message: 'User not found' });
  if (u.role === 'trainer') await User.updateMany({ trainer: u._id }, { $unset: { trainer: 1 } });
  if (u.role === 'trainee') {
    await Submission.deleteMany({ trainee: u._id });
    await Task.updateMany({ assignedTo: u._id }, { $pull: { assignedTo: u._id } });
  }
  await u.deleteOne();
  res.json({ message: 'User deleted' });
});
