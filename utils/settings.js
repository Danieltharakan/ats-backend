const Setting = require('../models/Setting');

exports.getSettings = async () => {
  let s = await Setting.findOne({ key: 'platform' });
  if (!s) s = await Setting.create({ key: 'platform' });
  return s;
};
