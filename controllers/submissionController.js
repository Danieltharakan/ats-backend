const Submission = require('../models/Submission');
const Task = require('../models/Task');
const User = require('../models/User');
const Notification = require('../models/Notification');
const ah = require('../utils/asyncHandler');
const { fileInfo } = require('../utils/files');
const { getSettings } = require('../utils/settings');
const { scopedTraineeIds } = require('../utils/scope');
const { cleanStr, sendErrors } = require('../utils/validators');

// Trainee: first submission or a resubmission after the trainer asked for corrections.
exports.submit = ah(async (req, res) => {
  const task = await Task.findById(req.params.taskId);
  if (!task || !task.assignedTo.some((i) => i.equals(req.user._id))) return res.status(404).json({ message: 'Task not found' });
  const files = (req.files || []).map(fileInfo);
  const note = cleanStr(req.body.note);
  if (!files.length && !note) return res.status(400).json({ message: 'Attach at least one file or write a note' });
  if (note.length > 1000) return res.status(400).json({ message: 'Note must be 1000 characters or fewer', errors: { note: 'Note must be 1000 characters or fewer' } });
  let sub = await Submission.findOne({ task: task._id, trainee: req.user._id });
  if (sub) {
    if (sub.status !== 'resubmission_requested') return res.status(400).json({ message: 'This task is already submitted' });
    const s = await getSettings();
    if (!s.allowResubmission) return res.status(403).json({ message: 'Resubmission is turned off' });
    sub.history.push({ status: sub.status, score: sub.score, feedback: sub.feedback, at: new Date() });
    if (files.length) sub.files = files;
    if (note) sub.note = note;
    sub.status = 'submitted';
    sub.score = undefined;
    sub.feedback = undefined;
    await sub.save();
  } else {
    sub = await Submission.create({ task: task._id, trainee: req.user._id, files, note });
  }
  res.status(201).json(sub);
});

exports.mine = ah(async (req, res) => {
  res.json(await Submission.find({ trainee: req.user._id }).populate('task', 'title maxScore dueDate').sort('-updatedAt'));
});

// Staff: submissions in scope, optional ?status=
exports.list = ah(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.user.role === 'trainer') {
    const [myTasks, myTrainees] = await Promise.all([Task.find({ assignedBy: req.user._id }).distinct('_id'), scopedTraineeIds(req.user)]);
    filter.$or = [{ task: { $in: myTasks } }, { trainee: { $in: myTrainees } }];
  }
  res.json(
    await Submission.find(filter)
      .populate('task', 'title maxScore')
      .populate('trainee', 'name email')
      .populate('reviewedBy', 'name')
      .sort('-updatedAt')
  );
});

// Score + feedback + approve, or ask for a correction.
exports.review = ah(async (req, res) => {
  const s = await getSettings();
  if (req.user.role === 'trainer' && !s.trainerCanReviewTasks) return res.status(403).json({ message: 'Reviewing is turned off for trainers' });
  const sub = await Submission.findById(req.params.id).populate('task');
  if (!sub) return res.status(404).json({ message: 'Submission not found' });
  if (req.user.role === 'trainer') {
    const own = sub.task.assignedBy.equals(req.user._id) || (await User.exists({ _id: sub.trainee, trainer: req.user._id }));
    if (!own) return res.status(403).json({ message: 'This submission is not assigned to you' });
  }
  const { score, action } = req.body;
  const feedback = cleanStr(req.body.feedback);
  const errors = {};
  if (action === 'request_resubmission') {
    if (!feedback || feedback.length < 5) errors.feedback = 'Write feedback explaining the correction needed (min 5 characters)';
  } else if (score === undefined || score === '' || score === null) {
    errors.score = `Enter a score between 0 and ${sub.task.maxScore} to approve`;
  }
  if (score !== undefined && score !== '' && score !== null) {
    const n = Number(score);
    if (Number.isNaN(n) || n < 0 || n > sub.task.maxScore) errors.score = `Score must be between 0 and ${sub.task.maxScore}`;
    else sub.score = n;
  }
  if (feedback.length > 1000) errors.feedback = 'Feedback must be 1000 characters or fewer';
  if (sendErrors(res, errors)) return;
  sub.feedback = feedback;
  sub.status = action === 'request_resubmission' ? 'resubmission_requested' : 'approved';
  sub.reviewedBy = req.user._id;
  sub.reviewedAt = new Date();
  await sub.save();
  await Notification.create({
    title: sub.status === 'approved' ? 'Submission approved' : 'Resubmission requested',
    message: `${sub.task.title}: ${feedback || (sub.status === 'approved' ? 'Your work was reviewed.' : 'Please correct and resubmit.')}`,
    sender: req.user._id,
    recipients: [sub.trainee],
  });
  res.json(sub);
});
