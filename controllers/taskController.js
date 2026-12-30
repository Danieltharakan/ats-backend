const Task = require('../models/Task');
const Submission = require('../models/Submission');
const User = require('../models/User');
const Notification = require('../models/Notification');
const ah = require('../utils/asyncHandler');
const { fileInfo } = require('../utils/files');
const { getSettings } = require('../utils/settings');
const { traineeFilter } = require('../utils/scope');
const { cleanStr, isValidObjectId, validateDescription, validateDate, sendErrors } = require('../utils/validators');

const toDateStr = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');

function parseTaskFields(body, { existingDueDate = null } = {}) {
  const title = cleanStr(body.title);
  const description = cleanStr(body.description);
  const dueDate = cleanStr(body.dueDate);
  const domain = cleanStr(body.domain);
  const mode = body.mode === 'batch' ? 'batch' : body.mode === 'individual' ? 'individual' : '';
  const maxScoreNum = body.maxScore === '' || body.maxScore === undefined ? NaN : Number(body.maxScore);
  const traineeIds = [].concat(body.traineeIds || []).filter(Boolean);
  const unchangedPast = existingDueDate && dueDate === toDateStr(existingDueDate);

  const errors = {
    title: !title ? 'Task title is required' : title.length < 3 ? 'Task title must be at least 3 characters' : title.length > 120 ? 'Task title must be 120 characters or fewer' : null,
    description: validateDescription(description, { max: 2000, label: 'Instructions' }),
    dueDate: validateDate(dueDate, { required: true, notPast: !unchangedPast, label: 'Due date' }),
    maxScore: !Number.isInteger(maxScoreNum) || maxScoreNum < 1 || maxScoreNum > 1000 ? 'Maximum score must be a whole number between 1 and 1000' : null,
    mode: !mode ? 'Choose batch or individual assignment' : null,
    domain: domain && !isValidObjectId(domain) ? 'Select a valid domain' : null,
    traineeIds: mode === 'individual' && !traineeIds.length ? 'Select at least one trainee' : mode === 'individual' && traineeIds.some((id) => !isValidObjectId(id)) ? 'Invalid trainee selection' : null,
  };

  return { title, description, dueDate, domain, mode, maxScoreNum, traineeIds, errors };
}

exports.create = ah(async (req, res) => {
  const s = await getSettings();
  if (req.user.role === 'trainer' && !s.trainerCanAssignTasks) return res.status(403).json({ message: 'Task assignment is turned off for trainers' });
  const { title, description, dueDate, domain, mode, maxScoreNum, traineeIds, errors } = parseTaskFields(req.body);
  if (sendErrors(res, errors)) return;

  const filter = traineeFilter(req.user, { status: 'active' });
  if (mode === 'batch') {
    if (domain) filter.domain = domain;
  } else {
    filter._id = { $in: traineeIds };
  }
  const trainees = await User.find(filter).select('_id');
  if (!trainees.length) return res.status(400).json({ message: 'No active trainees match this assignment' });
  const task = await Task.create({
    title, description, dueDate, maxScore: maxScoreNum,
    domain: domain || undefined, mode,
    assignedBy: req.user._id, assignedTo: trainees.map((t) => t._id),
    attachments: (req.files || []).map(fileInfo),
  });
  await Notification.create({ title: 'New task: ' + title, message: description || 'A new task was assigned to you.', sender: req.user._id, recipients: task.assignedTo });
  res.status(201).json(task);
});

exports.update = ah(async (req, res) => {
  const s = await getSettings();
  if (req.user.role === 'trainer' && !s.trainerCanAssignTasks) return res.status(403).json({ message: 'Task assignment is turned off for trainers' });
  const t = await Task.findById(req.params.id);
  if (!t) return res.status(404).json({ message: 'Task not found' });
  if (req.user.role === 'trainer' && !t.assignedBy.equals(req.user._id)) return res.status(403).json({ message: 'You can only edit your own tasks' });

  const { title, description, dueDate, domain, mode, maxScoreNum, traineeIds, errors } = parseTaskFields(req.body, { existingDueDate: t.dueDate });
  if (sendErrors(res, errors)) return;

  const filter = traineeFilter(req.user, { status: 'active' });
  if (mode === 'batch') {
    if (domain) filter.domain = domain;
  } else {
    filter._id = { $in: traineeIds };
  }
  const trainees = await User.find(filter).select('_id');
  if (!trainees.length) return res.status(400).json({ message: 'No active trainees match this assignment' });

  // Merge kept existing attachments + newly uploaded files (max 8 total)
  const keepPaths = req.body.keepAttachments !== undefined
    ? new Set([].concat(req.body.keepAttachments).filter(Boolean))
    : new Set((t.attachments || []).map((a) => a.path));
  const kept = (t.attachments || []).filter((a) => keepPaths.has(a.path));
  const added = (req.files || []).map(fileInfo);
  if (kept.length + added.length > 8) {
    return res.status(400).json({ message: 'A task can have up to 8 attached files', errors: { files: 'A task can have up to 8 attached files' } });
  }

  const prevIds = new Set(t.assignedTo.map(String));
  const nextIds = trainees.map((u) => u._id);
  const newlyAdded = nextIds.filter((id) => !prevIds.has(String(id)));

  t.title = title;
  t.description = description;
  t.dueDate = dueDate;
  t.maxScore = maxScoreNum;
  t.domain = domain || undefined;
  t.mode = mode;
  t.assignedTo = nextIds;
  t.attachments = [...kept, ...added];
  await t.save();

  if (newlyAdded.length) {
    await Notification.create({ title: 'New task: ' + title, message: description || 'A task was assigned to you.', sender: req.user._id, recipients: newlyAdded });
  }
  res.json(t);
});

exports.list = ah(async (req, res) => {
  if (req.user.role === 'trainee') {
    const [tasks, subs] = await Promise.all([
      Task.find({ assignedTo: req.user._id }).populate('domain', 'name').populate('assignedBy', 'name').sort('-createdAt').lean(),
      Submission.find({ trainee: req.user._id }).lean(),
    ]);
    const map = Object.fromEntries(subs.map((s) => [String(s.task), s]));
    return res.json(tasks.map((t) => ({ ...t, assignedTo: undefined, submission: map[String(t._id)] || null })));
  }
  const filter = req.user.role === 'trainer' ? { assignedBy: req.user._id } : {};
  const tasks = await Task.find(filter).populate('domain', 'name').populate('assignedBy', 'name').sort('-createdAt').lean();
  const counts = await Submission.aggregate([{ $group: { _id: '$task', n: { $sum: 1 } } }]);
  const cmap = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
  res.json(tasks.map((t) => ({
    ...t,
    assignedCount: t.assignedTo.length,
    submissionCount: cmap[String(t._id)] || 0,
    traineeIds: t.assignedTo.map(String),
    assignedTo: undefined,
  })));
});

exports.remove = ah(async (req, res) => {
  const t = await Task.findById(req.params.id);
  if (!t) return res.status(404).json({ message: 'Task not found' });
  if (req.user.role === 'trainer' && !t.assignedBy.equals(req.user._id)) return res.status(403).json({ message: 'You can only delete your own tasks' });
  await Submission.deleteMany({ task: t._id });
  await t.deleteOne();
  res.json({ message: 'Task deleted' });
});
