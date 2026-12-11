const express = require('express');
const Employee = require('../models/Employee');
const User = require('../models/User');
const Offboarding = require('../models/Offboarding');
const audit = require('../utils/audit');
const { deadlineOf } = require('../utils/deadline');
const { protect, allow } = require('../middleware/auth');

const router = express.Router();
router.use(protect, allow('hr_manager', 'line_manager', 'asset_officer', 'payroll_officer', 'employee'));

const wrap = (fn) => (req, res) => fn(req, res).catch((e) => {
  if (e.code === 11000) return res.status(409).json({ message: 'This employee already has an active offboarding checklist.' });
  if (e.name === 'ValidationError' || e.name === 'CastError') {
    return res.status(400).json({ message: 'Please check the information you entered.' });
  }
  res.status(500).json({ message: 'Unable to process the offboarding checklist right now.' });
});

function parseDay(value) {
  const text = String(value || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const date = new Date(text + 'T00:00:00.000Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text ? date : null;
}

function canComplete(user, task, employee, myProfile) {
  if (user.role === 'hr_manager') return true;
  if (task.owner !== user.role) return false;
  if (task.owner === 'employee') return String(employee.user) === String(user._id);
  if (task.owner === 'line_manager') return !!myProfile && String(employee.manager) === String(myProfile._id);
  return ['asset_officer', 'payroll_officer'].includes(task.owner);
}

router.get('/', wrap(async (req, res) => {
  const myProfile = await Employee.findOne({ user: req.user._id });
  let filter = {};
  if (req.user.role === 'employee') {
    if (!myProfile) return res.json([]);
    filter.employee = myProfile._id;
  } else if (req.user.role === 'line_manager') {
    if (!myProfile) return res.json([]);
    filter.employee = { $in: await Employee.find({ manager: myProfile._id }).distinct('_id') };
  } else if (['asset_officer', 'payroll_officer'].includes(req.user.role)) {
    filter['tasks.owner'] = req.user.role;
  }

  const records = await Offboarding.find(filter)
    .populate('employee', 'legalName employeeNumber jobTitle department startDate status exitDate manager user')
    .sort({ createdAt: -1 });
  res.json(records.filter((record) => record.employee).map((record) => {
    const employee = record.employee;
    const tasks = record.tasks.filter((task) => req.user.role === 'hr_manager' || task.owner === req.user.role);
    const result = {
      _id: record._id,
      employee: {
        _id: employee._id, legalName: employee.legalName, employeeNumber: employee.employeeNumber,
        jobTitle: employee.jobTitle, department: employee.department, status: employee.status
      },
      lastWorkingDay: record.lastWorkingDay,
      status: record.status,
      createdAt: record.createdAt,
      tasks: tasks.map((task) => ({
        _id: task._id, title: task.title, owner: task.owner, done: task.done, doneAt: task.doneAt,
        canComplete: record.status === 'in_progress' && canComplete(req.user, task, employee, myProfile)
      }))
    };
    if (req.user.role === 'hr_manager') result.reason = record.reason;
    return result;
  }));
}));

router.post('/', allow('hr_manager'), wrap(async (req, res) => {
  const employee = await Employee.findById(req.body.employee);
  if (!employee || employee.status !== 'active') return res.status(400).json({ message: 'Choose an active employee.' });
  const lastWorkingDay = parseDay(req.body.lastWorkingDay);
  if (!lastWorkingDay || deadlineOf(lastWorkingDay) < new Date()) {
    return res.status(400).json({ message: 'The last working day must be today or a future date.' });
  }
  const reason = String(req.body.reason || '').trim();
  if (!reason || reason.length > 1000) return res.status(400).json({ message: 'Please provide a reason of 1,000 characters or fewer.' });
  if (await Offboarding.findOne({ employee: employee._id, status: 'in_progress' })) {
    return res.status(409).json({ message: 'This employee already has an active offboarding checklist.' });
  }

  const record = await Offboarding.create({
    employee: employee._id, lastWorkingDay, reason,
    tasks: Offboarding.DEFAULT_TASKS
  });
  audit(req, 'Started employee offboarding', employee.employeeNumber, reason);
  res.status(201).json(record);
}));

router.put('/:id/tasks/:taskId', wrap(async (req, res) => {
  const record = await Offboarding.findById(req.params.id).populate('employee', 'legalName employeeNumber manager user');
  const task = record && record.tasks.id(req.params.taskId);
  if (!record || !task || !record.employee) return res.status(404).json({ message: 'Offboarding task not found.' });
  if (record.status !== 'in_progress') return res.status(409).json({ message: 'This offboarding checklist is already complete.' });
  const myProfile = await Employee.findOne({ user: req.user._id });
  if (!canComplete(req.user, task, record.employee, myProfile)) {
    return res.status(403).json({ message: 'This task is not assigned to you.' });
  }

  task.done = req.body.done === true;
  task.doneBy = task.done ? req.user._id : undefined;
  task.doneAt = task.done ? new Date() : undefined;
  await record.save();
  audit(req, task.done ? 'Completed offboarding task' : 'Reopened offboarding task',
    record.employee.employeeNumber, task.title);
  res.json({ ok: true });
}));

router.put('/:id/complete', allow('hr_manager'), wrap(async (req, res) => {
  const record = await Offboarding.findById(req.params.id).populate('employee', 'legalName employeeNumber status exitDate user');
  if (!record || !record.employee) return res.status(404).json({ message: 'Offboarding record not found.' });
  if (record.status !== 'in_progress') return res.status(409).json({ message: 'This offboarding process is already complete.' });
  if (record.tasks.some((task) => !task.done)) return res.status(400).json({ message: 'Complete every checklist task before finalizing offboarding.' });
  if (deadlineOf(record.lastWorkingDay) >= new Date()) {
    return res.status(400).json({ message: 'Offboarding can only be finalized after the last working day.' });
  }

  record.status = 'completed';
  record.completedBy = req.user._id;
  record.completedAt = new Date();
  record.employee.status = 'exited';
  record.employee.exitDate = record.lastWorkingDay;
  await record.save();
  await record.employee.save();
  if (record.employee.user) await User.findByIdAndUpdate(record.employee.user, { active: false });
  audit(req, 'Finalized employee offboarding', record.employee.employeeNumber, record.employee.legalName);
  res.json({ ok: true });
}));

module.exports = router;
