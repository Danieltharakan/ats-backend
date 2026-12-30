const Task = require('../models/Task');
const Submission = require('../models/Submission');
const Attendance = require('../models/Attendance');
const { localDate } = require('./date');

// Progress, score and attendance numbers for a list of trainee documents.
exports.computeStats = async (trainees) => {
  const ids = trainees.map((t) => t._id);
  const [tasks, subs, att, dates] = await Promise.all([
    Task.find({ assignedTo: { $in: ids } }).select('assignedTo').lean(),
    Submission.find({ trainee: { $in: ids } }).populate('task', 'maxScore').lean(),
    Attendance.find({ trainee: { $in: ids } }).select('trainee date').lean(),
    Attendance.distinct('date'),
  ]);
  return trainees.map((t) => {
    const id = String(t._id);
    const assigned = tasks.filter((k) => k.assignedTo.some((a) => String(a) === id)).length;
    const mine = subs.filter((s) => String(s.trainee) === id);
    const approved = mine.filter((s) => s.status === 'approved').length;
    const scored = mine.filter((s) => typeof s.score === 'number' && s.task && s.task.maxScore);
    const avgScore = scored.length
      ? Math.round(scored.reduce((a, s) => a + (s.score / s.task.maxScore) * 100, 0) / scored.length)
      : 0;
    const start = localDate(new Date(t.createdAt));
    const workingDays = dates.filter((d) => d >= start).length;
    const present = att.filter((a) => String(a.trainee) === id).length;
    return {
      trainee: { _id: t._id, name: t.name, email: t.email, domain: t.domain },
      assigned,
      submitted: mine.length,
      approved,
      avgScore,
      progress: assigned ? Math.round((approved / assigned) * 100) : 0,
      present,
      workingDays,
      attendancePct: workingDays ? Math.min(100, Math.round((present / workingDays) * 100)) : 0,
    };
  });
};
