const express = require('express');
const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');
const audit = require('../utils/audit');
const { protect, allow } = require('../middleware/auth');

const router = express.Router();
router.use(protect, allow('hr_manager', 'line_manager', 'employee'));

function localDay(date) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Africa/Kampala', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return values.year + '-' + values.month + '-' + values.day;
}

function validDay(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value;
}

router.get('/', async (req, res) => {
  try {
    const me = await Employee.findOne({ user: req.user._id });
    let filter = {};
    if (req.user.role === 'employee') {
      if (!me) return res.status(404).json({ message: 'No employee profile is linked to your account.' });
      filter.employee = me._id;
    } else if (req.user.role === 'line_manager') {
      if (!me) return res.json([]);
      filter.employee = { $in: await Employee.find({ manager: me._id }).distinct('_id') };
    }
    if ((req.query.from && !validDay(req.query.from)) || (req.query.to && !validDay(req.query.to))) {
      return res.status(400).json({ message: 'Date filters must use YYYY-MM-DD.' });
    }
    if (req.query.from || req.query.to) {
      filter.workDate = {};
      if (req.query.from) filter.workDate.$gte = req.query.from;
      if (req.query.to) filter.workDate.$lte = req.query.to;
    }
    const rows = await Attendance.find(filter)
      .populate('employee', 'legalName employeeNumber department')
      .sort({ workDate: -1 }).limit(500);
    res.json(rows);
  } catch (e) {
    res.status(500).json({ message: 'Unable to load attendance records.' });
  }
});

router.get('/today', async (req, res) => {
  try {
    const employee = await Employee.findOne({ user: req.user._id, status: 'active' });
    if (!employee) return res.status(404).json({ message: 'No active employee profile is linked to your account.' });
    const record = await Attendance.findOne({ employee: employee._id, workDate: localDay(new Date()) });
    res.json({ record, workDate: localDay(new Date()) });
  } catch (e) {
    res.status(500).json({ message: 'Unable to load today’s attendance.' });
  }
});

router.post('/clock-in', allow('employee'), async (req, res) => {
  try {
    const employee = await Employee.findOne({ user: req.user._id, status: 'active' });
    if (!employee) return res.status(404).json({ message: 'No active employee profile is linked to your account.' });
    const workDate = localDay(new Date());
    const record = await Attendance.create({ employee: employee._id, workDate, clockIn: new Date() });
    audit(req, 'Clocked in', employee.employeeNumber, workDate);
    res.status(201).json(record);
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ message: 'You already clocked in today.' });
    res.status(500).json({ message: 'Unable to clock in.' });
  }
});

router.post('/clock-out', allow('employee'), async (req, res) => {
  try {
    const employee = await Employee.findOne({ user: req.user._id, status: 'active' });
    if (!employee) return res.status(404).json({ message: 'No active employee profile is linked to your account.' });
    const workDate = localDay(new Date());
    const record = await Attendance.findOne({ employee: employee._id, workDate });
    if (!record) return res.status(400).json({ message: 'Clock in before clocking out.' });
    if (record.clockOut) return res.status(409).json({ message: 'You already clocked out today.' });
    record.clockOut = new Date();
    record.note = String(req.body.note || '').trim().slice(0, 300);
    await record.save();
    audit(req, 'Clocked out', employee.employeeNumber, workDate);
    res.json(record);
  } catch (e) {
    res.status(500).json({ message: 'Unable to clock out.' });
  }
});

module.exports = router;
