const express = require('express');
const Employee = require('../models/Employee');
const LeaveRequest = require('../models/LeaveRequest');
const audit = require('../utils/audit');
const { protect, allow } = require('../middleware/auth');

const router = express.Router();
router.use(protect, allow('hr_manager', 'line_manager', 'employee'));

const wrap = (fn) => (req, res) => fn(req, res).catch((e) => {
  if (e.name === 'ValidationError' || e.name === 'CastError') {
    return res.status(400).json({ message: 'Please check the information you entered.' });
  }
  res.status(500).json({ message: 'Unable to process the leave request right now.' });
});

function parseDay(value) {
  const text = String(value || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const date = new Date(text + 'T00:00:00.000Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text ? date : null;
}

function dayCount(start, end) {
  return Math.round((end - start) / 86400000) + 1;
}

router.get('/', wrap(async (req, res) => {
  const myProfile = await Employee.findOne({ user: req.user._id });
  let filter = {};
  if (req.user.role === 'employee') {
    if (!myProfile) return res.status(404).json({ message: 'No employee profile is linked to your account.' });
    filter.employee = myProfile._id;
  } else if (req.user.role === 'line_manager') {
    if (!myProfile) return res.json([]);
    const team = await Employee.find({ manager: myProfile._id }).distinct('_id');
    filter = { $or: [{ employee: myProfile._id }, { employee: { $in: team } }] };
  }

  const requests = await LeaveRequest.find(filter)
    .populate('employee', 'legalName employeeNumber department jobTitle manager user')
    .populate('reviewedBy', 'name')
    .sort({ createdAt: -1 });
  res.json(requests.filter((request) => request.employee).map((request) => {
    const employee = request.employee;
    const isMine = employee.user && String(employee.user) === String(req.user._id);
    const isDirectReport = req.user.role === 'line_manager' && myProfile &&
      String(employee.manager || '') === String(myProfile._id);
    const result = request.toObject();
    result.employee = {
      _id: employee._id, legalName: employee.legalName, employeeNumber: employee.employeeNumber,
      department: employee.department, jobTitle: employee.jobTitle
    };
    result.isMine = !!isMine;
    result.canReview = request.status === 'pending' && !isMine &&
      (req.user.role === 'hr_manager' || isDirectReport);
    return result;
  }));
}));

router.post('/', allow('hr_manager', 'line_manager', 'employee'), wrap(async (req, res) => {
  let employee = await Employee.findOne({ user: req.user._id, status: 'active' });
  if (!employee) {
    employee = await Employee.findOne({
      user: null,
      status: 'active',
      $or: [{ workEmail: req.user.email }, { personalEmail: req.user.email }]
    });
    if (employee) {
      employee.user = req.user._id;
      if (!employee.workEmail) employee.workEmail = req.user.email;
      await employee.save();
    }
  }
  if (!employee) {
    return res.status(404).json({
      message: 'No active employee profile is linked to your account. Ask HR to create or link your employee profile using the email on your account.'
    });
  }

  const { leaveType, startDate, endDate, reason } = req.body;
  const start = parseDay(startDate), end = parseDay(endDate);
  if (!['annual', 'sick', 'parental', 'compassionate', 'unpaid', 'other'].includes(leaveType)) {
    return res.status(400).json({ message: 'Please choose a valid leave type.' });
  }
  if (!start || !end || end < start) return res.status(400).json({ message: 'Please enter a valid leave date range.' });
  const cleanReason = String(reason || '').trim();
  if (!cleanReason || cleanReason.length > 1000) return res.status(400).json({ message: 'Please provide a reason of 1,000 characters or fewer.' });

  const overlap = await LeaveRequest.findOne({
    employee: employee._id,
    status: { $in: ['pending', 'approved'] },
    startDate: { $lte: end },
    endDate: { $gte: start }
  });
  if (overlap) return res.status(409).json({ message: 'These dates overlap another pending or approved leave request.' });

  const request = await LeaveRequest.create({
    employee: employee._id, leaveType, startDate: start, endDate: end,
    days: dayCount(start, end), reason: cleanReason
  });
  audit(req, 'Submitted a leave request', employee.employeeNumber, leaveType + ': ' + startDate + ' to ' + endDate);
  res.status(201).json(request);
}));

router.put('/:id/decision', allow('hr_manager', 'line_manager'), wrap(async (req, res) => {
  const { decision, note } = req.body;
  if (!['approved', 'rejected'].includes(decision)) return res.status(400).json({ message: 'Choose approve or reject.' });
  const reviewNote = String(note || '').trim();
  if (decision === 'rejected' && !reviewNote) return res.status(400).json({ message: 'A reason is required when rejecting leave.' });

  const request = await LeaveRequest.findById(req.params.id).populate('employee', 'legalName employeeNumber manager user');
  if (!request) return res.status(404).json({ message: 'Leave request not found.' });
  if (request.status !== 'pending') return res.status(409).json({ message: 'This leave request has already been decided.' });

  if (req.user.role === 'line_manager') {
    const manager = await Employee.findOne({ user: req.user._id });
    if (!manager || String(request.employee.manager) !== String(manager._id)) {
      return res.status(403).json({ message: 'You can only decide leave requests for your direct reports.' });
    }
  }
  if (req.user.role === 'hr_manager' && String(request.employee.user || '') === String(req.user._id)) {
    return res.status(403).json({ message: 'You cannot approve or reject your own leave request.' });
  }

  request.status = decision;
  request.reviewedBy = req.user._id;
  request.reviewNote = reviewNote;
  request.reviewedAt = new Date();
  await request.save();
  audit(req, decision === 'approved' ? 'Approved leave request' : 'Rejected leave request',
    request.employee.employeeNumber, request.leaveType + ': ' + (reviewNote || request.reason));
  res.json(request);
}));

router.put('/:id/withdraw', allow('hr_manager', 'line_manager', 'employee'), wrap(async (req, res) => {
  const employee = await Employee.findOne({ user: req.user._id });
  const request = await LeaveRequest.findById(req.params.id);
  if (!request || !employee || String(request.employee) !== String(employee._id)) {
    return res.status(404).json({ message: 'Leave request not found.' });
  }
  if (request.status !== 'pending') return res.status(409).json({ message: 'Only pending leave requests can be withdrawn.' });
  request.status = 'withdrawn';
  await request.save();
  audit(req, 'Withdrew a leave request', employee.employeeNumber, request.leaveType);
  res.json(request);
}));

module.exports = router;
