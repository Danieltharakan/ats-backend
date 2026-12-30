const Notification = require('../models/Notification');
const User = require('../models/User');
const ah = require('../utils/asyncHandler');
const { traineeFilter } = require('../utils/scope');
const { cleanStr, isValidObjectId, validateDescription, sendErrors } = require('../utils/validators');

// audience: 'trainees' (all in scope) | 'domain' (+domain) | 'trainers' (admin) | 'everyone' (admin) | 'users' (+userIds)
exports.send = ah(async (req, res) => {
  const title = cleanStr(req.body.title);
  const message = cleanStr(req.body.message);
  const audience = req.body.audience || 'trainees';
  const domain = cleanStr(req.body.domain);
  if (sendErrors(res, {
    title: !title ? 'Title is required' : title.length < 3 ? 'Title must be at least 3 characters' : title.length > 100 ? 'Title must be 100 characters or fewer' : null,
    message: validateDescription(message, { required: true, min: 5, max: 1000, label: 'Message' }),
    domain: audience === 'domain' && (!domain || !isValidObjectId(domain)) ? 'Choose a valid domain' : null,
  })) return;
  let filter;
  if (audience === 'users') filter = traineeFilter(req.user, { _id: { $in: [].concat(req.body.userIds || []) } });
  else if (audience === 'domain') filter = traineeFilter(req.user, { domain });
  else if (audience === 'trainers' && req.user.role === 'admin') filter = { role: 'trainer' };
  else if (audience === 'everyone' && req.user.role === 'admin') filter = { role: { $in: ['trainer', 'trainee'] } };
  else filter = traineeFilter(req.user);
  filter.status = 'active';
  const recipients = await User.find(filter).distinct('_id');
  if (!recipients.length) return res.status(400).json({ message: 'No recipients for this audience' });
  res.status(201).json(await Notification.create({ title, message, sender: req.user._id, recipients }));
});

exports.inbox = ah(async (req, res) => {
  const list = await Notification.find({ recipients: req.user._id }).populate('sender', 'name role').sort('-createdAt').limit(100).lean();
  res.json(list.map((n) => ({ ...n, read: n.readBy.some((i) => String(i) === String(req.user._id)), recipients: undefined, readBy: undefined })));
});

exports.sent = ah(async (req, res) => {
  const filter = req.user.role === 'admin' ? {} : { sender: req.user._id };
  const list = await Notification.find(filter).populate('sender', 'name').sort('-createdAt').limit(100).lean();
  res.json(list.map((n) => ({ ...n, recipientCount: n.recipients.length, recipients: undefined, readBy: undefined })));
});

exports.markRead = ah(async (req, res) => {
  await Notification.updateOne({ _id: req.params.id, recipients: req.user._id }, { $addToSet: { readBy: req.user._id } });
  res.json({ ok: true });
});

exports.remove = ah(async (req, res) => {
  const n = await Notification.findById(req.params.id);
  if (!n) return res.status(404).json({ message: 'Notification not found' });
  if (req.user.role !== 'admin' && !(n.sender && n.sender.equals(req.user._id))) return res.status(403).json({ message: 'You can only delete your own announcements' });
  await n.deleteOne();
  res.json({ message: 'Deleted' });
});
