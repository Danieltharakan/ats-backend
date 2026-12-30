const Leave = require('../models/Leave');
const ah = require('../utils/asyncHandler');
const { scopedTraineeIds } = require('../utils/scope');
const { cleanStr, validateDate, validateDescription, sendErrors } = require('../utils/validators');

exports.apply = ah(async (req, res) => {
  const fromDate = cleanStr(req.body.fromDate);
  const toDate = cleanStr(req.body.toDate);
  const reason = cleanStr(req.body.reason);
  const fromErr = validateDate(fromDate, { required: true, notPast: true, label: 'Start date' });
  const toErr = validateDate(toDate, { required: true, label: 'End date' }) || (!fromErr && toDate < fromDate ? 'End date must be on or after the start date' : null);
  if (sendErrors(res, {
    fromDate: fromErr,
    toDate: toErr,
    reason: validateDescription(reason, { required: true, min: 5, max: 500, label: 'Reason' }),
  })) return;
  res.status(201).json(await Leave.create({ trainee: req.user._id, fromDate, toDate, reason }));
});

exports.list = ah(async (req, res) => {
  if (req.user.role === 'trainee') return res.json(await Leave.find({ trainee: req.user._id }).sort('-createdAt'));
  const filter = { trainee: { $in: await scopedTraineeIds(req.user) } };
  if (req.query.status) filter.status = req.query.status;
  res.json(await Leave.find(filter).populate('trainee', 'name email').populate('decidedBy', 'name').sort('-createdAt'));
});

exports.decide = ah(async (req, res) => {
  const { status } = req.body;
  if (!['approved', 'rejected'].includes(status)) return res.status(400).json({ message: 'Status must be approved or rejected' });
  const l = await Leave.findById(req.params.id);
  if (!l) return res.status(404).json({ message: 'Leave request not found' });
  const ids = (await scopedTraineeIds(req.user)).map(String);
  if (!ids.includes(String(l.trainee))) return res.status(403).json({ message: 'This trainee is not assigned to you' });
  l.status = status;
  l.decidedBy = req.user._id;
  await l.save();
  res.json(l);
});

exports.cancel = ah(async (req, res) => {
  const l = await Leave.findOne({ _id: req.params.id, trainee: req.user._id });
  if (!l) return res.status(404).json({ message: 'Leave request not found' });
  if (l.status !== 'pending') return res.status(400).json({ message: 'Only pending requests can be cancelled' });
  await l.deleteOne();
  res.json({ message: 'Leave request cancelled' });
});
