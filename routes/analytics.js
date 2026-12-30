const r = require('express').Router();
const c = require('../controllers/analyticsController');
const { protect, authorize } = require('../middleware/auth');
r.use(protect);
r.get('/overview', c.overview);
r.get('/trainees', authorize('admin', 'trainer'), c.trainees);
module.exports = r;
