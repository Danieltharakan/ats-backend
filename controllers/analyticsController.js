const User = require('../models/User');
const Domain = require('../models/Domain');
const Task = require('../models/Task');
const Submission = require('../models/Submission');
const Attendance = require('../models/Attendance');
const Leave = require('../models/Leave');
const Doubt = require('../models/Doubt');
const ah = require('../utils/asyncHandler');
const { localDate } = require('../utils/date');
const { traineeFilter, scopedTraineeIds } = require('../utils/scope');
const { computeStats } = require('../utils/stats');

exports.overview = ah(async (req, res) => {
  if (req.user.role === 'trainee') {
    const [stats] = await computeStats([req.user]);
    const [pendingLeaves, attRecords, mySubs] = await Promise.all([
      Leave.countDocuments({ trainee: req.user._id, status: 'pending' }),
      Attendance.find({ trainee: req.user._id }).select('status').lean(),
      Submission.find({ trainee: req.user._id }).select('status').lean(),
    ]);
    const attPresent = attRecords.filter((a) => a.status === 'present').length;
    const attLate = attRecords.filter((a) => a.status === 'late').length;
    const attMissed = Math.max(0, stats.workingDays - (attPresent + attLate));

    const subApproved = mySubs.filter((s) => s.status === 'approved').length;
    const subPending = mySubs.filter((s) => s.status === 'submitted').length;
    const subResubmit = mySubs.filter((s) => s.status === 'resubmission_requested').length;
    const subNotSubmitted = Math.max(0, stats.assigned - mySubs.length);

    return res.json({
      role: 'trainee',
      ...stats,
      trainee: undefined,
      pendingLeaves,
      charts: {
        attendance: { present: attPresent, late: attLate, absent: attMissed },
        tasks: { approved: subApproved, submitted: subPending, resubmit: subResubmit, notSubmitted: subNotSubmitted },
      },
    });
  }

  const today = localDate();
  const ids = await scopedTraineeIds(req.user);
  const taskFilter = req.user.role === 'trainer' ? { assignedBy: req.user._id } : {};

  const [
    activeTraineeDocs,
    pendingReviews,
    taskDocs,
    todayAttDocs,
    todayLeaveDocs,
    subDocs,
    leaveDocs,
    doubtDocs,
  ] = await Promise.all([
    User.find({ _id: { $in: ids }, status: 'active' }).populate('domain', 'name').select('_id domain').lean(),
    Submission.countDocuments({ status: 'submitted', trainee: { $in: ids } }),
    Task.find(taskFilter).select('assignedTo').lean(),
    Attendance.find({ date: today, trainee: { $in: ids } }).select('trainee status').lean(),
    Leave.find({ status: 'approved', fromDate: { $lte: today }, toDate: { $gte: today }, trainee: { $in: ids } }).select('trainee').lean(),
    Submission.find({ trainee: { $in: ids } }).select('status').lean(),
    Leave.find({ trainee: { $in: ids } }).select('status').lean(),
    Doubt.find({ trainee: { $in: ids } }).select('status').lean(),
  ]);

  const activeIds = new Set(activeTraineeDocs.map((u) => String(u._id)));
  const activeTrainees = activeTraineeDocs.length;
  const tasks = taskDocs.length;
  const presentToday = todayAttDocs.length;
  const pendingLeaves = leaveDocs.filter((l) => l.status === 'pending').length;
  const openDoubts = doubtDocs.filter((d) => d.status === 'open').length;

  // Today's attendance breakdown for active trainees in scope
  const attMap = new Map(todayAttDocs.map((a) => [String(a.trainee), a.status]));
  const leaveSet = new Set(todayLeaveDocs.map((l) => String(l.trainee)));
  let attPresent = 0;
  let attLate = 0;
  let attOnLeave = 0;
  let attAbsent = 0;
  activeTraineeDocs.forEach((u) => {
    const k = String(u._id);
    if (attMap.has(k)) {
      if (attMap.get(k) === 'late') attLate++;
      else attPresent++;
    } else if (leaveSet.has(k)) {
      attOnLeave++;
    } else {
      attAbsent++;
    }
  });

  // Submission status breakdown (across scoped tasks & trainees)
  const totalAssignments = taskDocs.reduce((sum, t) => sum + (t.assignedTo || []).filter((id) => activeIds.has(String(id))).length, 0);
  const subApproved = subDocs.filter((s) => s.status === 'approved').length;
  const subPending = subDocs.filter((s) => s.status === 'submitted').length;
  const subResubmit = subDocs.filter((s) => s.status === 'resubmission_requested').length;
  const subNotSubmitted = Math.max(0, totalAssignments - subDocs.length);

  // Leave status breakdown
  const leavesChart = {
    approved: leaveDocs.filter((l) => l.status === 'approved').length,
    pending: pendingLeaves,
    rejected: leaveDocs.filter((l) => l.status === 'rejected').length,
  };

  // Doubts status breakdown
  const doubtsChart = {
    open: openDoubts,
    answered: doubtDocs.filter((d) => d.status === 'answered').length,
  };

  // Trainees by domain
  const domainCounts = {};
  activeTraineeDocs.forEach((u) => {
    const name = u.domain?.name || 'Unassigned';
    domainCounts[name] = (domainCounts[name] || 0) + 1;
  });
  const byDomain = Object.entries(domainCounts)
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value);

  const out = {
    role: req.user.role,
    activeTrainees,
    pendingReviews,
    tasks,
    presentToday,
    pendingLeaves,
    openDoubts,
    charts: {
      attendance: { present: attPresent, late: attLate, onLeave: attOnLeave, absent: attAbsent },
      submissions: { approved: subApproved, submitted: subPending, resubmit: subResubmit, notSubmitted: subNotSubmitted },
      leaves: leavesChart,
      doubts: doubtsChart,
      byDomain,
    },
  };
  if (req.user.role === 'admin') {
    out.trainers = await User.countDocuments({ role: 'trainer' });
    out.domains = await Domain.countDocuments();
  }
  res.json(out);
});

// Per-trainee progress table (+ per-domain averages for admins)
exports.trainees = ah(async (req, res) => {
  const trainees = await User.find(traineeFilter(req.user, { status: 'active' })).populate('domain', 'name').lean();
  const rows = await computeStats(trainees);
  const byDomain = {};
  rows.forEach((r) => {
    const k = (r.trainee.domain && r.trainee.domain.name) || 'Unassigned';
    (byDomain[k] = byDomain[k] || []).push(r);
  });
  const avg = (a, k) => Math.round(a.reduce((x, r) => x + r[k], 0) / a.length);
  res.json({
    rows: rows.sort((a, b) => b.progress - a.progress),
    domains: Object.entries(byDomain).map(([name, a]) => ({ name, trainees: a.length, avgScore: avg(a, 'avgScore'), progress: avg(a, 'progress'), attendancePct: avg(a, 'attendancePct') })),
  });
});
