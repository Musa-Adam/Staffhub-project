const express = require('express');
const Employee = require('../models/Employee');
const PayrollRun = require('../models/PayrollRun');
const audit = require('../utils/audit');
const { protect, allow } = require('../middleware/auth');

const router = express.Router();
router.use(protect, allow('payroll_officer', 'hr_manager', 'employee'));

const wrap = (fn) => (req, res) => fn(req, res).catch((e) => {
  if (e.code === 11000) return res.status(409).json({ message: 'A payroll run already exists for this period.' });
  if (e.name === 'ValidationError' || e.name === 'CastError') return res.status(400).json({ message: 'Please check the information you entered.' });
  res.status(500).json({ message: 'Unable to process payroll right now.' });
});

router.get('/', wrap(async (req, res) => {
  if (req.user.role === 'employee') {
    const employee = await Employee.findOne({ user: req.user._id });
    if (!employee) return res.status(404).json({ message: 'No employee profile is linked to your account.' });
    const runs = await PayrollRun.find({
      status: { $in: ['approved', 'paid'] },
      'entries.employee': employee._id
    }).sort({ period: -1 });
    return res.json(runs.map((run) => ({
      period: run.period, status: run.status,
      entry: run.entries.find((item) => String(item.employee) === String(employee._id))
    })));
  }
  const runs = await PayrollRun.find().populate('entries.employee', 'legalName employeeNumber department')
    .populate('preparedBy', 'name').populate('approvedBy', 'name').sort({ period: -1 });
  res.json(runs);
}));

router.post('/', allow('payroll_officer'), wrap(async (req, res) => {
  const period = String(req.body.period || '');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return res.status(400).json({ message: 'Choose a valid payroll month.' });
  if (await PayrollRun.findOne({ period })) return res.status(409).json({ message: 'A payroll run already exists for this period.' });
  const employees = await Employee.find({ status: 'active' }).select('_id salary');
  if (!employees.length) return res.status(400).json({ message: 'There are no active employees to include.' });
  const entries = employees.map((employee) => ({
    employee: employee._id, gross: employee.salary || 0, deductions: 0, net: employee.salary || 0
  }));
  const run = await PayrollRun.create({ period, entries, preparedBy: req.user._id });
  audit(req, 'Prepared payroll run', period, entries.length + ' employees');
  res.status(201).json(run);
}));

router.put('/:id/entries/:entryId', allow('payroll_officer'), wrap(async (req, res) => {
  const run = await PayrollRun.findById(req.params.id);
  if (!run) return res.status(404).json({ message: 'Payroll run not found.' });
  if (!['draft', 'rejected'].includes(run.status)) {
    return res.status(409).json({ message: 'Only draft or rejected payroll can be edited.' });
  }
  const entry = run.entries.id(req.params.entryId);
  if (!entry) return res.status(404).json({ message: 'Payroll entry not found.' });
  const gross = Number(req.body.gross), deductions = Number(req.body.deductions);
  if (!Number.isFinite(gross) || !Number.isFinite(deductions) || gross < 0 || deductions < 0 || deductions > gross) {
    return res.status(400).json({ message: 'Enter valid amounts; deductions cannot exceed gross pay.' });
  }
  entry.gross = gross;
  entry.deductions = deductions;
  entry.net = gross - deductions;
  entry.note = String(req.body.note || '').trim().slice(0, 300);
  const wasRejected = run.status === 'rejected';
  if (wasRejected) {
    run.status = 'draft';
    run.rejectedBy = undefined;
    run.rejectedAt = undefined;
    run.rejectionNote = undefined;
  }
  await run.save();
  audit(req, wasRejected ? 'Updated rejected payroll entry for review' : 'Updated payroll entry', run.period, String(entry.employee));
  res.json(run);
}));

router.put('/:id/approve', allow('hr_manager'), wrap(async (req, res) => {
  const run = await PayrollRun.findById(req.params.id);
  if (!run) return res.status(404).json({ message: 'Payroll run not found.' });
  if (run.status !== 'draft') return res.status(409).json({ message: 'Only draft payroll can be approved.' });
  if (!run.entries.length) return res.status(400).json({ message: 'Payroll run has no entries.' });
  run.status = 'approved';
  run.approvedBy = req.user._id;
  run.approvedAt = new Date();
  await run.save();
  audit(req, 'Approved payroll run', run.period);
  res.json(run);
}));

router.put('/:id/reject', allow('hr_manager'), wrap(async (req, res) => {
  const run = await PayrollRun.findById(req.params.id);
  if (!run) return res.status(404).json({ message: 'Payroll run not found.' });
  if (run.status !== 'draft') return res.status(409).json({ message: 'Only draft payroll can be rejected.' });
  const rejectionNote = String(req.body.note || '').trim();
  if (!rejectionNote || rejectionNote.length > 500) {
    return res.status(400).json({ message: 'Provide a rejection reason of 500 characters or fewer.' });
  }
  run.status = 'rejected';
  run.rejectedBy = req.user._id;
  run.rejectedAt = new Date();
  run.rejectionNote = rejectionNote;
  await run.save();
  audit(req, 'Rejected payroll run', run.period, rejectionNote);
  res.json(run);
}));

router.put('/:id/pay', allow('payroll_officer'), wrap(async (req, res) => {
  const run = await PayrollRun.findById(req.params.id);
  if (!run) return res.status(404).json({ message: 'Payroll run not found.' });
  if (run.status !== 'approved') return res.status(409).json({ message: 'Only HR-approved payroll can be marked paid.' });
  run.status = 'paid';
  run.paidBy = req.user._id;
  run.paidAt = new Date();
  await run.save();
  audit(req, 'Marked payroll run paid', run.period);
  res.json(run);
}));

module.exports = router;
