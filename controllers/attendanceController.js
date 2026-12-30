const Attendance = require('../models/Attendance');
const Leave = require('../models/Leave');
const User = require('../models/User');
const ah = require('../utils/asyncHandler');
const { localDate } = require('../utils/date');
const { getSettings } = require('../utils/settings');
const { traineeFilter } = require('../utils/scope');
const { computeStats } = require('../utils/stats');

exports.checkIn = ah(async (req, res) => {
  const s = await getSettings();
  const now = new Date();
  const date = localDate(now);
  if (await Attendance.exists({ trainee: req.user._id, date })) return res.status(400).json({ message: 'You already checked in today' });
  if (req.user.role === 'trainee' && (await Leave.exists({ trainee: req.user._id, status: 'approved', fromDate: { $lte: date }, toDate: { $gte: date } })))
    return res.status(400).json({ message: 'You are on approved leave today' });
  const hhmm = now.toTimeString().slice(0, 5);
  const rec = await Attendance.create({ trainee: req.user._id, date, checkIn: now, status: hhmm > s.lateAfter ? 'late' : 'present' });
  res.status(201).json(rec);
});

exports.mine = ah(async (req, res) => {
  const records = await Attendance.find({ trainee: req.user._id }).sort('-date').lean();
  const [stats] = await computeStats([req.user]);
  res.json({
    records,
    today: records.find((r) => r.date === localDate()) || null,
    present: stats.present,
    workingDays: stats.workingDays,
    percent: stats.attendancePct,
  });
});

// Staff view: every trainee in scope (or trainers for admins via ?role=trainer) for a date.
exports.byDate = ah(async (req, res) => {
  const date = req.query.date || localDate();
  const isTrainerList = req.query.role === 'trainer' && req.user.role === 'admin';
  const filter = isTrainerList ? { role: 'trainer', status: 'active' } : traineeFilter(req.user, { status: 'active' });
  const people = await User.find(filter).populate('domain', 'name').sort('name').lean();
  const ids = people.map((t) => t._id);
  const [records, leaves] = await Promise.all([
    Attendance.find({ date, trainee: { $in: ids } }).lean(),
    isTrainerList ? [] : Leave.find({ status: 'approved', fromDate: { $lte: date }, toDate: { $gte: date }, trainee: { $in: ids } }).lean(),
  ]);
  const rmap = Object.fromEntries(records.map((r) => [String(r.trainee), r]));
  const lset = new Set(leaves.map((l) => String(l.trainee)));
  res.json({
    date,
    role: isTrainerList ? 'trainer' : 'trainee',
    rows: people.map((t) => {
      const r = rmap[String(t._id)];
      return { trainee: { _id: t._id, name: t.name, email: t.email, domain: t.domain }, status: r ? r.status : lset.has(String(t._id)) ? 'on_leave' : 'absent', checkIn: r && r.checkIn };
    }),
  });
});
