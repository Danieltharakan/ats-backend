const r = require('express').Router();
const c = require('../controllers/attendanceController');
const { protect, authorize } = require('../middleware/auth');
r.use(protect);
r.post('/check-in', authorize('trainee', 'trainer'), c.checkIn);
r.get('/me', authorize('trainee', 'trainer'), c.mine);
r.get('/', authorize('admin', 'trainer'), c.byDate);
module.exports = r;
