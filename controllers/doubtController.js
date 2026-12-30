const Doubt = require('../models/Doubt');
const ah = require('../utils/asyncHandler');
const { scopedTraineeIds } = require('../utils/scope');
const { cleanStr, isValidObjectId, validateDescription, sendErrors } = require('../utils/validators');

exports.ask = ah(async (req, res) => {
  const question = cleanStr(req.body.question);
  const task = cleanStr(req.body.task);
  if (sendErrors(res, {
    task: task && !isValidObjectId(task) ? 'Select a valid task' : null,
    question: validateDescription(question, { required: true, min: 5, max: 1000, label: 'Question' }),
  })) return;
  res.status(201).json(await Doubt.create({ trainee: req.user._id, trainer: req.user.trainer, task: task || undefined, question }));
});

exports.update = ah(async (req, res) => {
  const d = await Doubt.findOne({ _id: req.params.id, trainee: req.user._id });
  if (!d) return res.status(404).json({ message: 'Query not found' });
  if (d.status !== 'open') return res.status(400).json({ message: 'Answered questions cannot be edited' });
  const question = cleanStr(req.body.question);
  const task = cleanStr(req.body.task);
  if (sendErrors(res, {
    task: task && !isValidObjectId(task) ? 'Select a valid task' : null,
    question: validateDescription(question, { required: true, min: 5, max: 1000, label: 'Question' }),
  })) return;
  d.question = question;
  d.task = task || undefined;
  await d.save();
  res.json(d);
});

exports.list = ah(async (req, res) => {
  const filter = req.user.role === 'trainee' ? { trainee: req.user._id } : { trainee: { $in: await scopedTraineeIds(req.user) } };
  if (req.query.status) filter.status = req.query.status;
  res.json(await Doubt.find(filter).populate('trainee', 'name').populate('task', 'title').populate('answeredBy', 'name').sort('-createdAt'));
});

exports.answer = ah(async (req, res) => {
  const d = await Doubt.findById(req.params.id);
  if (!d) return res.status(404).json({ message: 'Query not found' });
  const ids = (await scopedTraineeIds(req.user)).map(String);
  if (!ids.includes(String(d.trainee))) return res.status(403).json({ message: 'This trainee is not assigned to you' });
  const answer = cleanStr(req.body.answer);
  if (sendErrors(res, { answer: validateDescription(answer, { required: true, min: 2, max: 2000, label: 'Answer' }) })) return;
  d.answer = answer;
  d.answeredBy = req.user._id;
  d.status = 'answered';
  await d.save();
  res.json(d);
});
