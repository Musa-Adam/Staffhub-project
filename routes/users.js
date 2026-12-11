// routes/users.js - Admin manages user accounts
const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Employee = require('../models/Employee');
const { ROLES } = User;
const { protect, allow } = require('../middleware/auth');
const audit = require('../utils/audit');

const router = express.Router();
router.use(protect, allow('admin'));   // every route below is for Admin only
const STAFF_PROFILE_ROLES = ['hr_manager', 'line_manager', 'employee'];

// Catches errors so the server never crashes
const wrap = (fn) => (req, res) =>
  fn(req, res).catch((e) => {
    if (e.code === 11000) return res.status(409).json({ message: 'This email is already used.' });
    res.status(e.status || 500).json({ message: e.message });
  });

const clean = (u) => { const { password, ...rest } = u.toObject(); return rest; };
const validStartDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(new Date(value + 'T00:00:00.000Z').getTime()) &&
  new Date(value + 'T00:00:00.000Z').toISOString().slice(0, 10) === value;

// GET /api/users - list all users
router.get('/', wrap(async (req, res) => {
  const [users, linkedUsers] = await Promise.all([
    User.find().select('-password').sort({ createdAt: -1 }),
    Employee.distinct('user', { user: { $ne: null } })
  ]);
  const linkedIds = new Set(linkedUsers.map(String));
  res.json(users.map((user) => ({ ...clean(user), hasEmployeeProfile: linkedIds.has(String(user._id)) })));
}));

async function ensureStaffProfile(user, { department, jobTitle, startDate }) {
  if (!STAFF_PROFILE_ROLES.includes(user.role)) return;

  const linked = await Employee.findOne({ user: user._id });
  if (linked) {
    if (linked.status !== 'active') {
      throw Object.assign(new Error('The linked employee profile is not active. Please ask HR to update the employee record.'), { status: 409 });
    }
    return;
  }

  const matching = await Employee.findOne({ $or: [{ workEmail: user.email }, { personalEmail: user.email }] });
  if (matching && matching.user) {
    throw Object.assign(new Error('A staff profile with this email is already linked to another account.'), { status: 409 });
  }
  if (matching && matching.status !== 'active') {
    throw Object.assign(new Error('The matching staff profile is not active. Please ask HR to update the employee record before creating this account.'), { status: 409 });
  }
  if (matching) {
    matching.user = user._id;
    if (!matching.workEmail) matching.workEmail = user.email;
    await matching.save();
    return;
  }

  if (!String(department || '').trim() || !String(jobTitle || '').trim() || !validStartDate(startDate)) {
    throw Object.assign(new Error('Department, job title and a valid start date are required to create a staff profile.'), { status: 400 });
  }

  const employeeNumber = 'STF-' + String((await Employee.countDocuments()) + 1).padStart(4, '0');
  await Employee.create({
    employeeNumber,
    user: user._id,
    legalName: user.name,
    workEmail: user.email,
    department: String(department).trim(),
    jobTitle: String(jobTitle).trim(),
    startDate
  });
}

// POST /api/users - create a user
router.post('/', wrap(async (req, res) => {
  const { name, email, role, password, department, jobTitle, startDate } = req.body;
  if (!name || !email || !password) return res.status(400).json({ message: 'Name, email and password are required.' });
  if (password.length < 8) return res.status(400).json({ message: 'Password must be at least 8 characters.' });
  if (!ROLES.includes(role)) return res.status(400).json({ message: 'Please choose a valid role.' });

  const normalizedEmail = String(email).toLowerCase().trim();
  const user = await User.create({
    name, email: normalizedEmail, role, password: await bcrypt.hash(password, 10)
  });
  try {
    await ensureStaffProfile(user, { department, jobTitle, startDate });
  } catch (e) {
    await User.findByIdAndDelete(user._id);
    throw e;
  }
  audit(req, 'Created user account', user.email, 'Role: ' + role + (STAFF_PROFILE_ROLES.includes(role) ? '; staff profile linked' : ''));
  res.status(201).json(clean(user));
}));

// PUT /api/users/:id - edit a user, change role, deactivate, or reset password
router.put('/:id', wrap(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ message: 'User not found.' });

  const { name, email, role, active, password, department, jobTitle, startDate } = req.body;
  const isMe = String(user._id) === String(req.user._id);
  if (isMe && ((role !== undefined && role !== user.role) || active === false)) {
    return res.status(400).json({ message: 'You cannot change your own role or deactivate yourself.' });
  }

  if (name !== undefined) { if (!name.trim()) return res.status(400).json({ message: 'Name is required.' }); user.name = name.trim(); }
  if (email !== undefined) user.email = email;
  if (role !== undefined) { if (!ROLES.includes(role)) return res.status(400).json({ message: 'Invalid role.' }); user.role = role; }
  if (active !== undefined) user.active = !!active;
  if (password) {
    if (password.length < 8) return res.status(400).json({ message: 'Password must be at least 8 characters.' });
    user.password = await bcrypt.hash(password, 10);
  }
  if (STAFF_PROFILE_ROLES.includes(user.role) && !(await Employee.exists({ user: user._id })) &&
      (!String(department || '').trim() || !String(jobTitle || '').trim() || !validStartDate(startDate))) {
    return res.status(400).json({ message: 'Department, job title and a valid start date are required to create a staff profile.' });
  }
  await user.save();
  await ensureStaffProfile(user, { department, jobTitle, startDate });
  audit(req, 'Updated user account', user.email, 'Fields: ' + Object.keys(req.body).filter((k) => k !== 'password').join(', ') + (password ? ' (password reset)' : ''));
  res.json(clean(user));
}));

// Note: there is no DELETE. Accounts are deactivated, never deleted (business rule).
module.exports = router;
