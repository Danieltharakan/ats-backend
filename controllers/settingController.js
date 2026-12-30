const ah = require('../utils/asyncHandler');
const { getSettings } = require('../utils/settings');
const { cleanStr, TIME_RE, sendErrors } = require('../utils/validators');

exports.get = ah(async (req, res) => res.json(await getSettings()));
exports.update = ah(async (req, res) => {
  const s = await getSettings();
  const errors = {};
  if (req.body.platformName !== undefined) {
    const n = cleanStr(req.body.platformName);
    if (!n || n.length < 2) errors.platformName = 'Platform name must be at least 2 characters';
    else if (n.length > 50) errors.platformName = 'Platform name must be 50 characters or fewer';
  }
  const start = req.body.attendanceStartTime !== undefined ? cleanStr(req.body.attendanceStartTime) : s.attendanceStartTime;
  const late = req.body.lateAfter !== undefined ? cleanStr(req.body.lateAfter) : s.lateAfter;
  if (req.body.attendanceStartTime !== undefined && !TIME_RE.test(start)) errors.attendanceStartTime = 'Enter a valid start time (HH:MM)';
  if (req.body.lateAfter !== undefined && !TIME_RE.test(late)) errors.lateAfter = 'Enter a valid late cut-off time (HH:MM)';
  if (!errors.attendanceStartTime && !errors.lateAfter && late < start) errors.lateAfter = 'Late cut-off must be on or after the session start time';
  if (req.body.maxFileSizeMB !== undefined) {
    const mb = Number(req.body.maxFileSizeMB);
    if (Number.isNaN(mb) || mb < 1 || mb > 25) errors.maxFileSizeMB = 'Max file size must be between 1 and 25 MB';
  }
  if (sendErrors(res, errors)) return;

  ['platformName', 'attendanceStartTime', 'lateAfter', 'maxFileSizeMB', 'allowResubmission', 'trainerCanAssignTasks', 'trainerCanReviewTasks'].forEach((k) => {
    if (req.body[k] !== undefined) s[k] = typeof req.body[k] === 'string' ? req.body[k].trim() : req.body[k];
  });
  await s.save();
  res.json(s);
});
