const r = require('express').Router();
const c = require('../controllers/leaveController');
const { protect, authorize } = require('../middleware/auth');
r.use(protect);
r.get('/', c.list);
r.post('/', authorize('trainee'), c.apply);
r.put('/:id/decision', authorize('admin', 'trainer'), c.decide);
r.delete('/:id', authorize('trainee'), c.cancel);
module.exports = r;
