const jwt = require('jsonwebtoken');
const User = require('../models/User');
const ah = require('../utils/asyncHandler');
const { cleanStr, validateEmail, validatePassword, validatePersonName, parseAndValidatePhone, sendErrors } = require('../utils/validators');

const sign = (u) => jwt.sign({ id: u._id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES || '7d' });
const pub = (u) => ({ _id: u._id, name: u.name, email: u.email, phone: u.phone || '', role: u.role, domain: u.domain, trainer: u.trainer });

exports.login = ah(async (req, res) => {
  const email = cleanStr(req.body.email).toLowerCase();
  const password = req.body.password;
  if (sendErrors(res, { email: validateEmail(email), password: validatePassword(password) })) return;
  const u = await User.findOne({ email }).select('+password');
  if (!u || !(await u.matchPassword(password))) return res.status(401).json({ message: 'Email or password is incorrect' });
  if (u.status !== 'active') return res.status(403).json({ message: 'This account is inactive' });
  res.json({ token: sign(u), user: pub(u) });
});

exports.me = ah(async (req, res) => {
  const u = await User.findById(req.user._id).populate('domain', 'name').populate('trainer', 'name email');
  res.json(pub(u));
});

exports.updateProfile = ah(async (req, res) => {
  const name = cleanStr(req.body.name);
  const phoneCheck = parseAndValidatePhone(req.body.phone, req.body.countryCode, { required: true });
  if (sendErrors(res, {
    name: validatePersonName(name),
    phone: phoneCheck.error,
  })) return;
  const u = await User.findById(req.user._id);
  if (!u) return res.status(404).json({ message: 'User not found' });
  u.name = name;
  u.phone = phoneCheck.value;
  await u.save();
  const populated = await User.findById(u._id).populate('domain', 'name').populate('trainer', 'name email');
  res.json(pub(populated));
});

exports.changePassword = ah(async (req, res) => {
  const { currentPassword, newPassword, confirmPassword } = req.body;
  if (sendErrors(res, {
    currentPassword: !currentPassword ? 'Current password is required' : null,
    newPassword: validatePassword(newPassword, { label: 'New password' }),
    confirmPassword: confirmPassword !== undefined && confirmPassword !== newPassword ? 'Passwords do not match' : null,
  })) return;
  if (currentPassword === newPassword) return res.status(400).json({ message: 'New password must be different from your current password', errors: { newPassword: 'New password must be different from your current password' } });
  const u = await User.findById(req.user._id).select('+password');
  if (!(await u.matchPassword(currentPassword))) return res.status(400).json({ message: 'Current password is incorrect', errors: { currentPassword: 'Current password is incorrect' } });
  u.password = newPassword;
  await u.save();
  res.json({ message: 'Password updated' });
});
