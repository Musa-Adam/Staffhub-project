// routes/onboarding.js - checklists for new employees
const express = require('express');
const Employee = require('../models/Employee');
const Onboarding = require('../models/Onboarding');
const audit = require('../utils/audit');
const { protect, allow } = require('../middleware/auth');

const router = express.Router();
router.use(protect, allow('hr_manager', 'line_manager', 'asset_officer', 'employee'));

const wrap = (fn) => (req, res) => fn(req, res).catch((e) => res.status(500).json({ message: e.message }));
const same = (a, b) => a && b && String(a) === String(b);

// RULE: each task can only be completed by its owner
function canDo(user, task, emp, myProfile) {
  if (task.owner === 'hr_manager' || task.owner === 'asset_officer') return user.role === task.owner;
  if (task.owner === 'line_manager') return user.role === 'line_manager' && !!myProfile && same(emp.manager, myProfile._id);
  if (task.owner === 'employee') return same(emp.user, user._id);
  return false;
}

router.get('/', wrap(async (req, res) => {
  const me = await Employee.findOne({ user: req.user._id });
  let filter = {};
  if (req.user.role === 'employee') { if (!me) return res.json([]); filter = { employee: me._id }; }
  if (req.user.role === 'line_manager') {
    if (!me) return res.json([]);
    const team = await Employee.find({ manager: me._id }).select('_id');
    filter = { employee: { $in: team.map((t) => t._id) } };
  }
  const list = await Onboarding.find(filter).populate('employee', 'legalName employeeNumber jobTitle department startDate manager user').sort({ createdAt: -1 });
  res.json(list.map((o) => ({
    _id: o._id,
    employee: { legalName: o.employee.legalName, employeeNumber: o.employee.employeeNumber, jobTitle: o.employee.jobTitle, department: o.employee.department, startDate: o.employee.startDate },
    createdAt: o.createdAt,
    tasks: o.tasks.map((t) => ({ _id: t._id, title: t.title, owner: t.owner, done: t.done, doneAt: t.doneAt, canComplete: canDo(req.user, t, o.employee, me) }))
  })));
}));

router.put('/:id/tasks/:taskId', wrap(async (req, res) => {
  const o = await Onboarding.findById(req.params.id).populate('employee', 'legalName manager user');
  const task = o && o.tasks.id(req.params.taskId);
  if (!task) return res.status(404).json({ message: 'Task not found.' });

  const me = await Employee.findOne({ user: req.user._id });
  if (!canDo(req.user, task, o.employee, me)) return res.status(403).json({ message: 'This task belongs to someone else.' });

  task.done = !!req.body.done;
  task.doneBy = task.done ? req.user._id : undefined;
  task.doneAt = task.done ? new Date() : undefined;
  await o.save();
  audit(req, (task.done ? 'Completed' : 'Reopened') + ' onboarding task', o.employee.legalName, task.title);
  res.json({ ok: true });
}));

module.exports = router;
