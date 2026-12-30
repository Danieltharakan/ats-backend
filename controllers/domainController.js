const Domain = require('../models/Domain');
const User = require('../models/User');
const ah = require('../utils/asyncHandler');
const { cleanStr, validateDomainName, validateDescription, sendErrors } = require('../utils/validators');

exports.list = ah(async (req, res) => res.json(await Domain.find().sort('name')));
exports.create = ah(async (req, res) => {
  const name = cleanStr(req.body.name);
  const description = cleanStr(req.body.description);
  if (sendErrors(res, {
    name: validateDomainName(name),
    description: validateDescription(description, { max: 300, label: 'Description' }),
  })) return;
  const dup = await Domain.exists({ name: { $regex: `^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } });
  if (dup) return res.status(400).json({ message: 'A domain with this name already exists', errors: { name: 'A domain with this name already exists' } });
  res.status(201).json(await Domain.create({ name, description }));
});
exports.update = ah(async (req, res) => {
  const name = cleanStr(req.body.name);
  const description = cleanStr(req.body.description);
  if (sendErrors(res, {
    name: validateDomainName(name),
    description: validateDescription(description, { max: 300, label: 'Description' }),
  })) return;
  const dup = await Domain.exists({ _id: { $ne: req.params.id }, name: { $regex: `^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } });
  if (dup) return res.status(400).json({ message: 'A domain with this name already exists', errors: { name: 'A domain with this name already exists' } });
  const d = await Domain.findByIdAndUpdate(req.params.id, { name, description }, { new: true, runValidators: true });
  if (!d) return res.status(404).json({ message: 'Domain not found' });
  res.json(d);
});
exports.remove = ah(async (req, res) => {
  if (await User.exists({ domain: req.params.id }))
    return res.status(400).json({ message: 'Domain is in use by trainees or trainers. Reassign them first.' });
  await Domain.findByIdAndDelete(req.params.id);
  res.json({ message: 'Domain deleted' });
});
