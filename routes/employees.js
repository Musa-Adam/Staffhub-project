// routes/employees.js - staff profiles, privacy rules, and change requests
const express = require('express');
const User = require('../models/User');
const Employee = require('../models/Employee');
const ChangeRequest = require('../models/ChangeRequest');
const audit = require('../utils/audit');
const { protect, allow } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

const wrap = (fn) => (req, res) =>
  fn(req, res).catch((e) => res.status(500).json({ message: e.message }));

// PRIVACY RULE: who may see salary, bank and national ID?
function shape(emp, role, isSelf) {
  const o = emp.toObject();
  if (!(isSelf || role === 'hr_manager' || role === 'payroll_officer')) {
    delete o.salary; delete o.bank; delete o.nationalId;
  }
  if (role === 'line_manager' && !isSelf) { delete o.address; delete o.emergencyContact; }
  return o;
}

// Pick only the fields we allow from the request
function fromBody(b) {
  const d = {};
  ['legalName', 'department', 'jobTitle', 'employmentType', 'startDate', 'phone', 'address', 'nationalId']
    .forEach((k) => { if (b[k] !== undefined) d[k] = b[k]; });
  if (b.salary !== undefined) d.salary = Number(b.salary) || 0;
  if (b.manager !== undefined) d.manager = b.manager || null;
  if (b.bank) d.bank = { name: b.bank.name || '', accountNumber: b.bank.accountNumber || '' };
  if (b.emergencyContact) d.emergencyContact = { name: b.emergencyContact.name || '', phone: b.emergencyContact.phone || '' };
  return d;
}

// ---------- MY OWN PROFILE (any signed-in user) ----------
router.get('/me', wrap(async (req, res) => {
  const emp = await Employee.findOne({ user: req.user._id }).populate('manager', 'legalName');
  if (!emp) return res.status(404).json({ message: 'No employee profile is linked to your account yet. Please ask HR.' });
  const requests = await ChangeRequest.find({ employee: emp._id }).sort({ createdAt: -1 }).limit(10);
  res.json({ employee: shape(emp, req.user.role, true), requests });
}));

// Employee may change contact details directly
router.put('/me', wrap(async (req, res) => {
  const emp = await Employee.findOne({ user: req.user._id });
  if (!emp) return res.status(404).json({ message: 'No employee profile found.' });
  const { phone, address, emergencyContact } = req.body;
  if (phone !== undefined) emp.phone = String(phone).trim();
  if (address !== undefined) emp.address = String(address).trim();
  if (emergencyContact) emp.emergencyContact = { name: emergencyContact.name || '', phone: emergencyContact.phone || '' };
  await emp.save();
  audit(req, 'Updated own contact details', emp.employeeNumber);
  res.json({ message: 'Saved' });
}));

// Employee asks HR to change legal name or bank details
router.post('/me/change-requests', wrap(async (req, res) => {
  const emp = await Employee.findOne({ user: req.user._id });
  if (!emp) return res.status(404).json({ message: 'No employee profile found.' });

  const { field, value, reason } = req.body;
  let newValue;
  if (field === 'legalName') {
    newValue = String(value || '').trim();
    if (!newValue) return res.status(400).json({ message: 'Please enter the new name.' });
  } else if (field === 'bank') {
    if (!value || !value.name || !value.accountNumber) return res.status(400).json({ message: 'Bank name and account number are required.' });
    newValue = { name: String(value.name).trim(), accountNumber: String(value.accountNumber).trim() };
  } else return res.status(400).json({ message: 'Invalid request.' });

  if (await ChangeRequest.findOne({ employee: emp._id, field, status: 'pending' })) {
    return res.status(400).json({ message: 'You already have a pending request for this.' });
  }
  const cr = await ChangeRequest.create({ employee: emp._id, field, newValue, reason, status: 'pending' });
  audit(req, 'Requested a change (' + field + ')', emp.employeeNumber, reason || '');
  res.status(201).json(cr);
}));

// ---------- HR: approve or reject change requests ----------
router.get('/change-requests', allow('hr_manager'), wrap(async (req, res) => {
  res.json(await ChangeRequest.find({ status: 'pending' })
    .populate('employee', 'legalName employeeNumber bank').sort({ createdAt: 1 }));
}));

router.put('/change-requests/:id', allow('hr_manager'), wrap(async (req, res) => {
  const { decision, note } = req.body;
  if (!['approved', 'rejected'].includes(decision)) return res.status(400).json({ message: 'Invalid decision.' });
  if (decision === 'rejected' && !(note || '').trim()) return res.status(400).json({ message: 'Please give a reason for rejecting.' });

  const cr = await ChangeRequest.findById(req.params.id);
  if (!cr || cr.status !== 'pending') return res.status(400).json({ message: 'This request is not pending.' });
  const emp = await Employee.findById(cr.employee);

  if (decision === 'approved') {                       // apply the change
    if (cr.field === 'legalName') emp.legalName = cr.newValue; else emp.bank = cr.newValue;
    await emp.save();
  }
  cr.status = decision; cr.reviewedBy = req.user._id; cr.reviewNote = note || ''; cr.reviewedAt = new Date();
  await cr.save();
  audit(req, (decision === 'approved' ? 'Approved' : 'Rejected') + ' change request (' + cr.field + ')', emp.employeeNumber, note || '');
  res.json(cr);
}));

// ---------- HR: users that have no employee profile yet ----------
router.get('/unlinked-users', allow('hr_manager'), wrap(async (req, res) => {
  const linked = await Employee.distinct('user', { user: { $ne: null } });
  res.json(await User.find({ active: true, role: { $ne: 'admin' }, _id: { $nin: linked } }).select('name email role'));
}));

// ---------- LIST: HR + Payroll see everyone, Line Manager sees own team ----------
router.get('/', allow('hr_manager', 'payroll_officer', 'line_manager'), wrap(async (req, res) => {
  let filter = {};
  if (req.user.role === 'line_manager') {
    const me = await Employee.findOne({ user: req.user._id });
    if (!me) return res.json([]);
    filter = { manager: me._id };
  }
  const list = await Employee.find(filter).populate('manager', 'legalName').sort({ employeeNumber: 1 });
  res.json(list.map((e) => shape(e, req.user.role, false)));
}));

// ---------- HR: create and edit ----------
router.post('/', allow('hr_manager'), wrap(async (req, res) => {
  const b = req.body;
  if (!b.legalName || !b.department || !b.jobTitle || !b.startDate) {
    return res.status(400).json({ message: 'Name, department, job title and start date are required.' });
  }
  const data = fromBody(b);
  data.employeeNumber = 'STF-' + String((await Employee.countDocuments()) + 1).padStart(4, '0');

  if (b.user) {
    const u = await User.findById(b.user);
    if (!u) return res.status(400).json({ message: 'User account not found.' });
    if (await Employee.findOne({ user: u._id })) return res.status(400).json({ message: 'That account already has a profile.' });
    data.user = u._id; data.workEmail = u.email;
  }
  const emp = await Employee.create(data);
  audit(req, 'Created employee', emp.employeeNumber, emp.legalName);
  res.status(201).json(emp);
}));

router.put('/:id', allow('hr_manager'), wrap(async (req, res) => {
  const emp = await Employee.findById(req.params.id);
  if (!emp) return res.status(404).json({ message: 'Employee not found.' });
  const d = fromBody(req.body);
  if (req.body.status !== undefined) {
    if (!['active', 'exited'].includes(req.body.status)) return res.status(400).json({ message: 'Invalid employee status.' });
    d.status = req.body.status;
  }
  if (d.manager && String(d.manager) === String(emp._id)) return res.status(400).json({ message: 'An employee cannot be their own manager.' });
  if (req.body.user && !emp.user) {                  // link a login account to a hired employee
    const u = await User.findById(req.body.user);
    if (!u) return res.status(400).json({ message: 'User account not found.' });
    if (await Employee.findOne({ user: u._id })) return res.status(400).json({ message: 'That account is already linked to another profile.' });
    emp.user = u._id; emp.workEmail = u.email;
  }
  Object.assign(emp, d);
  await emp.save();
  audit(req, 'Updated employee', emp.employeeNumber, 'Fields: ' + Object.keys(d).join(', '));
  res.json(emp);
}));

module.exports = router;
