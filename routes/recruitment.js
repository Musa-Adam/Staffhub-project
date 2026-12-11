// routes/recruitment.js - requisitions, vacancies and applications (staff side)
const express = require('express');
const Requisition = require('../models/Requisition');
const Vacancy = require('../models/Vacancy');
const Application = require('../models/Application');
const audit = require('../utils/audit');
const { deadlineOf, parseDay } = require('../utils/deadline');
const { protect, allow } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

const wrap = (fn) => (req, res) =>
  fn(req, res).catch((e) => {
    if (e.code === 11000) return res.status(409).json({ message: 'This record already exists.' });
    if (e.name === 'ValidationError' || e.name === 'CastError') return res.status(400).json({ message: 'Please check the information you entered.' });
    res.status(500).json({ message: e.message });
  });

// ================= REQUISITIONS =================

// Line Manager asks for a new position
router.post('/requisitions', allow('line_manager'), wrap(async (req, res) => {
  const { title, department, positions, employmentType, justification } = req.body;
  if (!title || !department || !justification) return res.status(400).json({ message: 'Title, department and justification are required.' });
  const n = parseInt(positions, 10);
  if (!(n >= 1 && n <= 50)) return res.status(400).json({ message: 'Number of positions must be between 1 and 50.' });

  const r = await Requisition.create({
    title, department, positions: n, employmentType: employmentType || 'full_time',
    justification: String(justification).slice(0, 500), requestedBy: req.user._id
  });
  audit(req, 'Requested a new position', r.title, r.department);
  res.status(201).json(r);
}));

// Line Manager: own requests | HR: all | Recruiter: approved ones only
router.get('/requisitions', allow('line_manager', 'hr_manager', 'recruiter'), wrap(async (req, res) => {
  const filter = {};
  if (req.user.role === 'line_manager') filter.requestedBy = req.user._id;
  if (req.user.role === 'recruiter') filter.status = 'approved';

  const list = await Requisition.find(filter).populate('requestedBy', 'name').sort({ createdAt: -1 });
  const used = new Set((await Vacancy.find({ requisition: { $in: list.map((r) => r._id) } }).select('requisition'))
    .map((v) => String(v.requisition)));
  res.json(list.map((r) => ({ ...r.toObject(), hasVacancy: used.has(String(r._id)) })));
}));

// HR approves or rejects
router.put('/requisitions/:id/decision', allow('hr_manager'), wrap(async (req, res) => {
  const { decision, note } = req.body;
  if (!['approved', 'rejected'].includes(decision)) return res.status(400).json({ message: 'Invalid decision.' });
  if (decision === 'rejected' && !(note || '').trim()) return res.status(400).json({ message: 'Please give a reason for rejecting.' });

  const r = await Requisition.findById(req.params.id);
  if (!r || r.status !== 'pending') return res.status(400).json({ message: 'This request is not pending.' });
  r.status = decision; r.reviewedBy = req.user._id; r.reviewNote = (note || '').trim(); r.reviewedAt = new Date();
  await r.save();
  audit(req, (decision === 'approved' ? 'Approved' : 'Rejected') + ' position request', r.title, r.reviewNote);
  res.json(r);
}));

// ================= VACANCIES =================

// Recruiter publishes a vacancy from an APPROVED requisition
router.post('/vacancies', allow('recruiter'), wrap(async (req, res) => {
  const { requisition, description, requirements, location, closingDate } = req.body;
  const r = await Requisition.findById(requisition);
  if (!r || r.status !== 'approved') return res.status(400).json({ message: 'A vacancy can only be advertised after HR approves the request.' });
  if (await Vacancy.findOne({ requisition: r._id })) return res.status(400).json({ message: 'This position is already advertised.' });
  if (!description || !description.trim()) return res.status(400).json({ message: 'Please write the job description.' });

  const close = parseDay(closingDate);
  if (!close) return res.status(400).json({ message: 'Please choose a closing date.' });
  if (deadlineOf(close) < new Date()) return res.status(400).json({ message: 'The closing date cannot be in the past.' });

  const v = await Vacancy.create({
    requisition: r._id, title: r.title, department: r.department, employmentType: r.employmentType, positions: r.positions,
    description: description.trim(), requirements: (requirements || '').trim(), location: (location || '').trim() || 'Kampala',
    closingDate: close, publishedBy: req.user._id
  });
  audit(req, 'Published a vacancy', v.title, 'Closes ' + closingDate);
  res.status(201).json(v);
}));

// List vacancies with number of applicants
router.get('/vacancies', allow('recruiter', 'hr_manager'), wrap(async (req, res) => {
  const vacs = await Vacancy.find().sort({ createdAt: -1 });
  const stats = await Application.aggregate([{ $group: {
    _id: '$vacancy', total: { $sum: 1 }, shortlisted: { $sum: { $cond: [{ $eq: ['$status', 'shortlisted'] }, 1, 0] } } } }]);
  const map = new Map(stats.map((s) => [String(s._id), s]));
  const now = new Date();
  res.json(vacs.map((v) => {
    const s = map.get(String(v._id)) || { total: 0, shortlisted: 0 };
    return { ...v.toObject(), total: s.total, shortlisted: s.shortlisted, isOpen: v.status === 'open' && deadlineOf(v.closingDate) >= now };
  }));
}));

// Recruiter edits, closes or reopens
router.put('/vacancies/:id', allow('recruiter'), wrap(async (req, res) => {
  const v = await Vacancy.findById(req.params.id);
  if (!v) return res.status(404).json({ message: 'Vacancy not found.' });
  const { description, requirements, location, closingDate, status } = req.body;

  if (description !== undefined) { if (!description.trim()) return res.status(400).json({ message: 'Description is required.' }); v.description = description.trim(); }
  if (requirements !== undefined) v.requirements = requirements.trim();
  if (location !== undefined) v.location = location.trim() || 'Kampala';
  if (closingDate !== undefined) {
    const close = parseDay(closingDate);
    if (!close) return res.status(400).json({ message: 'Invalid closing date.' });
    v.closingDate = close;
  }
  if (status !== undefined) { if (!['open', 'closed'].includes(status)) return res.status(400).json({ message: 'Invalid status.' }); v.status = status; }
  if (v.status === 'open' && deadlineOf(v.closingDate) < new Date()) {
    return res.status(400).json({ message: 'To keep this vacancy open, choose a closing date in the future.' });
  }
  await v.save();
  audit(req, 'Updated a vacancy', v.title, 'Status: ' + v.status);
  res.json(v);
}));

// ================= APPLICATIONS =================

router.get('/applications', allow('recruiter', 'hr_manager'), wrap(async (req, res) => {
  if (!req.query.vacancy) return res.status(400).json({ message: 'Choose a vacancy.' });
  res.json(await Application.find({ vacancy: req.query.vacancy }).sort({ createdAt: -1 }));
}));

// Recruiter shortlists or rejects
router.put('/applications/:id', allow('recruiter'), wrap(async (req, res) => {
  const { status } = req.body;
  if (!['applied', 'shortlisted', 'rejected'].includes(status)) return res.status(400).json({ message: 'Invalid status.' });
  const a = await Application.findById(req.params.id).populate('vacancy', 'title');
  if (!a) return res.status(404).json({ message: 'Application not found.' });
  if (!['applied', 'shortlisted', 'rejected'].includes(a.status)) return res.status(400).json({ message: 'This candidate is already in the interview or offer stage.' });
  a.status = status;
  await a.save();
  audit(req, 'Marked application as ' + status, a.fullName, a.vacancy ? a.vacancy.title : '');
  res.json(a);
}));

module.exports = router;
