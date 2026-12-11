// routes/hiring.js - interviews, offers, and converting a candidate into an employee
const express = require('express');
const crypto = require('crypto');
const Application = require('../models/Application');
const Interview = require('../models/Interview');
const Offer = require('../models/Offer');
const Vacancy = require('../models/Vacancy');
const Requisition = require('../models/Requisition');
const Employee = require('../models/Employee');
const Onboarding = require('../models/Onboarding');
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

const clip = (v, n) => String(v || '').trim().slice(0, n);
// "2026-12-05T14:30" typed in Kampala -> real Date (Kampala is UTC+3)
const parseKampala = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(s))) return null;
  const d = new Date(s + ':00+03:00');
  return isNaN(d) ? null : d;
};
const ACTIVE_OFFER = ['pending_approval', 'approved', 'sent', 'accepted', 'converted'];

// ================= INTERVIEWS =================

router.get('/shortlisted', allow('recruiter'), wrap(async (req, res) => {
  res.json(await Application.find({ status: 'shortlisted' }).populate('vacancy', 'title').sort({ updatedAt: -1 }));
}));

router.get('/interviews', allow('recruiter', 'hr_manager'), wrap(async (req, res) => {
  res.json(await Interview.find()
    .populate({ path: 'application', select: 'fullName email vacancy', populate: { path: 'vacancy', select: 'title' } })
    .sort({ scheduledAt: -1 }));
}));

router.post('/interviews', allow('recruiter'), wrap(async (req, res) => {
  const { application, scheduledAt, mode, location, interviewers } = req.body;
  const a = await Application.findById(application);
  if (!a || !['shortlisted', 'interview'].includes(a.status)) return res.status(400).json({ message: 'Only shortlisted candidates can be interviewed.' });

  const when = parseKampala(scheduledAt);
  if (!when) return res.status(400).json({ message: 'Please choose the interview date and time.' });
  if (when < new Date()) return res.status(400).json({ message: 'The interview time must be in the future.' });
  if (!['in_person', 'phone', 'video'].includes(mode)) return res.status(400).json({ message: 'Please choose the interview type.' });
  if (await Interview.findOne({ application: a._id, status: 'scheduled' })) return res.status(400).json({ message: 'This candidate already has a scheduled interview.' });

  const iv = await Interview.create({ application: a._id, scheduledAt: when, mode, location: clip(location, 200), interviewers: clip(interviewers, 200), createdBy: req.user._id });
  a.status = 'interview'; await a.save();
  audit(req, 'Scheduled an interview', a.fullName, scheduledAt);
  res.status(201).json(iv);
}));

router.put('/interviews/:id/result', allow('recruiter'), wrap(async (req, res) => {
  const { result, feedback } = req.body;
  if (!['recommended', 'not_recommended'].includes(result)) return res.status(400).json({ message: 'Please choose a result.' });
  if (!clip(feedback, 1000)) return res.status(400).json({ message: 'Please write short feedback (a reason is required).' });

  const iv = await Interview.findById(req.params.id).populate('application');
  if (!iv || iv.status !== 'scheduled') return res.status(400).json({ message: 'This interview is not scheduled.' });
  iv.status = 'completed'; iv.result = result; iv.feedback = clip(feedback, 1000);
  await iv.save();
  if (result === 'not_recommended') { iv.application.status = 'rejected'; await iv.application.save(); }
  audit(req, 'Recorded interview result: ' + result.replace('_', ' '), iv.application.fullName, iv.feedback);
  res.json(iv);
}));

router.put('/interviews/:id/cancel', allow('recruiter'), wrap(async (req, res) => {
  const iv = await Interview.findById(req.params.id).populate('application');
  if (!iv || iv.status !== 'scheduled') return res.status(400).json({ message: 'This interview is not scheduled.' });
  iv.status = 'cancelled'; await iv.save();
  if (iv.application.status === 'interview') { iv.application.status = 'shortlisted'; await iv.application.save(); }
  audit(req, 'Cancelled an interview', iv.application.fullName);
  res.json(iv);
}));

// ================= OFFERS =================

// Candidates recommended after interview, still waiting for an offer
router.get('/offer-ready', allow('recruiter'), wrap(async (req, res) => {
  const ids = await Interview.find({ result: 'recommended' }).distinct('application');
  res.json(await Application.find({ _id: { $in: ids }, status: 'interview' }).populate('vacancy', 'title department'));
}));

router.get('/offers', allow('recruiter', 'hr_manager'), wrap(async (req, res) => {
  const list = await Offer.find().populate('application', 'fullName email').sort({ createdAt: -1 });
  res.json(list.map((o) => { const x = o.toObject(); if (req.user.role !== 'recruiter') delete x.token; return x; }));
}));

// Recruiter prepares an offer (it then waits for HR approval)
router.post('/offers', allow('recruiter'), wrap(async (req, res) => {
  const { application, salary, startDate, expiresOn, notes } = req.body;
  const a = await Application.findById(application);
  if (!a || a.status !== 'interview') return res.status(400).json({ message: 'This candidate is not ready for an offer.' });
  if (!(await Interview.findOne({ application: a._id, result: 'recommended' }))) return res.status(400).json({ message: 'The candidate must be recommended after an interview.' });
  if (await Offer.findOne({ application: a._id, status: { $in: ACTIVE_OFFER } })) return res.status(400).json({ message: 'This candidate already has an offer.' });

  const pay = Number(salary);
  if (!(pay > 0 && pay < 1e9)) return res.status(400).json({ message: 'Please enter a valid monthly salary in UGX.' });
  const start = parseDay(startDate), exp = parseDay(expiresOn);
  if (!start || !exp) return res.status(400).json({ message: 'Please choose the start date and the answer-by date.' });
  if (deadlineOf(start) < new Date()) return res.status(400).json({ message: 'The start date cannot be in the past.' });
  if (deadlineOf(exp) < new Date()) return res.status(400).json({ message: 'The answer-by date cannot be in the past.' });

  const v = await Vacancy.findById(a.vacancy);
  const offer = await Offer.create({
    application: a._id, vacancy: v._id, jobTitle: v.title, department: v.department, employmentType: v.employmentType,
    salary: pay, startDate: start, expiresOn: exp, notes: clip(notes, 500), createdBy: req.user._id
  });
  a.status = 'offered'; await a.save();
  audit(req, 'Prepared a job offer', a.fullName, v.title);
  res.status(201).json(offer);
}));

// HR approves or rejects the offer
router.put('/offers/:id/decision', allow('hr_manager'), wrap(async (req, res) => {
  const { decision, note } = req.body;
  if (!['approved', 'rejected'].includes(decision)) return res.status(400).json({ message: 'Invalid decision.' });
  if (decision === 'rejected' && !clip(note, 300)) return res.status(400).json({ message: 'Please give a reason for rejecting.' });

  const o = await Offer.findById(req.params.id).populate('application', 'fullName');
  if (!o || o.status !== 'pending_approval') return res.status(400).json({ message: 'This offer is not waiting for approval.' });
  o.status = decision; o.reviewedBy = req.user._id; o.reviewNote = clip(note, 300); o.reviewedAt = new Date();
  await o.save();
  if (decision === 'rejected') await Application.findByIdAndUpdate(o.application._id, { status: 'interview' });
  audit(req, (decision === 'approved' ? 'Approved' : 'Rejected') + ' a job offer', o.application.fullName, o.reviewNote);
  res.json(o);
}));

// Recruiter sends an APPROVED offer: creates the secret link for the candidate
router.put('/offers/:id/send', allow('recruiter'), wrap(async (req, res) => {
  const o = await Offer.findById(req.params.id).populate('application', 'fullName');
  if (!o || o.status !== 'approved') return res.status(400).json({ message: 'An offer must be approved by HR before it is sent.' });
  if (deadlineOf(o.expiresOn) < new Date()) return res.status(400).json({ message: 'The answer-by date has passed. Prepare a new offer.' });
  o.token = crypto.randomBytes(24).toString('hex');
  o.status = 'sent'; o.sentAt = new Date();
  await o.save();
  audit(req, 'Sent a job offer', o.application.fullName, o.jobTitle);
  res.json(o);
}));

// ================= HIRING: convert accepted offer -> ONE employee =================
router.post('/offers/:id/convert', allow('hr_manager'), wrap(async (req, res) => {
  const o = await Offer.findById(req.params.id);
  if (!o || o.status !== 'accepted') return res.status(400).json({ message: 'Only an accepted offer can be converted.' });
  const a = await Application.findById(o.application);
  if (!a) return res.status(404).json({ message: 'Application not found.' });

  let emp = await Employee.findOne({ application: a._id });
  if (!emp) {
    // the manager = the Line Manager who asked for this position
    const vac = await Vacancy.findById(o.vacancy);
    const reqn = vac && (await Requisition.findById(vac.requisition));
    const boss = reqn && (await Employee.findOne({ user: reqn.requestedBy }));

    // Candidate details are copied. HR does not type them again.
    emp = await Employee.create({
      employeeNumber: 'STF-' + String((await Employee.countDocuments()) + 1).padStart(4, '0'),
      application: a._id, legalName: a.fullName, personalEmail: a.email, phone: a.phone,
      department: o.department, jobTitle: o.jobTitle, employmentType: o.employmentType,
      startDate: o.startDate, salary: o.salary, manager: boss ? boss._id : null
    });
  }
  await Onboarding.updateOne(
    { employee: emp._id },
    { $setOnInsert: { tasks: Onboarding.DEFAULT_TASKS } },
    { upsert: true }
  );

  o.status = 'converted'; o.employee = emp._id; await o.save();
  a.status = 'hired'; await a.save();

  // close the vacancy when all positions are filled
  if (vac && (await Application.countDocuments({ vacancy: vac._id, status: 'hired' })) >= vac.positions) {
    vac.status = 'closed'; await vac.save();
  }
  audit(req, 'Converted candidate to employee', emp.employeeNumber, emp.legalName);
  res.status(201).json({ message: emp.legalName + ' is now employee ' + emp.employeeNumber + '. Onboarding has started.', employee: emp._id });
}));

module.exports = router;
