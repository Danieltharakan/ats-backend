const r = require('express').Router();
const c = require('../controllers/settingController');
const { protect, authorize } = require('../middleware/auth');
r.use(protect);
r.get('/', c.get);
r.put('/', authorize('admin'), c.update);
module.exports = r;
