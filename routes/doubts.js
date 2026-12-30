const r = require('express').Router();
const c = require('../controllers/doubtController');
const { protect, authorize } = require('../middleware/auth');
r.use(protect);
r.get('/', c.list);
r.post('/', authorize('trainee'), c.ask);
r.put('/:id', authorize('trainee'), c.update);
r.put('/:id/answer', authorize('admin', 'trainer'), c.answer);
module.exports = r;
