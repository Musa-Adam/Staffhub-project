const express = require('express');
const Employee = require('../models/Employee');
const Asset = require('../models/Asset');
const audit = require('../utils/audit');
const { protect, allow } = require('../middleware/auth');

const router = express.Router();
router.use(protect, allow('asset_officer', 'hr_manager', 'employee'));

const wrap = (fn) => (req, res) => fn(req, res).catch((e) => {
  if (e.code === 11000) return res.status(409).json({ message: 'That asset tag is already in use.' });
  if (e.name === 'ValidationError' || e.name === 'CastError') return res.status(400).json({ message: 'Please check the information you entered.' });
  res.status(500).json({ message: 'Unable to process the asset request.' });
});

router.get('/', wrap(async (req, res) => {
  let filter = {};
  if (req.user.role === 'employee') {
    const employee = await Employee.findOne({ user: req.user._id });
    if (!employee) return res.json([]);
    filter = { assignedTo: employee._id };
  }
  const assets = await Asset.find(filter).populate('assignedTo', 'legalName employeeNumber department').sort({ name: 1 });
  res.json(assets);
}));

router.get('/employees', allow('asset_officer'), wrap(async (req, res) => {
  res.json(await Employee.find({ status: 'active' }).select('legalName employeeNumber department').sort({ legalName: 1 }));
}));

router.post('/', allow('asset_officer'), wrap(async (req, res) => {
  const { assetTag, name, category, serialNumber, notes } = req.body;
  if (!String(assetTag || '').trim() || !String(name || '').trim() || !String(category || '').trim()) {
    return res.status(400).json({ message: 'Asset tag, name and category are required.' });
  }
  const asset = await Asset.create({ assetTag, name, category, serialNumber, notes });
  audit(req, 'Created asset record', asset.assetTag, asset.name);
  res.status(201).json(asset);
}));

router.put('/:id/assign', allow('asset_officer'), wrap(async (req, res) => {
  const asset = await Asset.findById(req.params.id);
  if (!asset) return res.status(404).json({ message: 'Asset not found.' });
  if (asset.status !== 'available') return res.status(409).json({ message: 'Only available assets can be assigned.' });
  const employee = await Employee.findOne({ _id: req.body.employee, status: 'active' });
  if (!employee) return res.status(400).json({ message: 'Choose an active employee.' });
  asset.status = 'assigned';
  asset.assignedTo = employee._id;
  asset.assignedAt = new Date();
  asset.returnedAt = undefined;
  await asset.save();
  audit(req, 'Assigned asset', asset.assetTag, employee.employeeNumber);
  res.json(asset);
}));

router.put('/:id/return', allow('asset_officer'), wrap(async (req, res) => {
  const asset = await Asset.findById(req.params.id);
  if (!asset) return res.status(404).json({ message: 'Asset not found.' });
  if (asset.status !== 'assigned') return res.status(409).json({ message: 'This asset is not assigned.' });
  const employeeNumber = await Employee.findById(asset.assignedTo).select('employeeNumber');
  asset.assignedTo = null;
  asset.status = 'available';
  asset.returnedAt = new Date();
  await asset.save();
  audit(req, 'Returned asset', asset.assetTag, employeeNumber ? employeeNumber.employeeNumber : '');
  res.json(asset);
}));

router.put('/:id/status', allow('asset_officer'), wrap(async (req, res) => {
  const asset = await Asset.findById(req.params.id);
  if (!asset) return res.status(404).json({ message: 'Asset not found.' });
  if (!['maintenance', 'retired'].includes(req.body.status)) {
    return res.status(400).json({ message: 'Choose maintenance or retired.' });
  }
  if (asset.status === 'assigned') return res.status(409).json({ message: 'Return the asset before changing its status.' });
  asset.status = req.body.status;
  await asset.save();
  audit(req, 'Updated asset status', asset.assetTag, asset.status);
  res.json(asset);
}));

module.exports = router;
