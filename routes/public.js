// routes/public.js - the job board for applicants (no login needed)
const express = require('express');
const mongoose = require('mongoose');
const Vacancy = require('../models/Vacancy');
const Application = require('../models/Application');
const { deadlineOf } = require('../utils/deadline');
const Offer = require('../models/Offer');
const audit = require('../utils/audit');

const router = express.Router();

// Only show jobs that are open AND not past the closing date
const isOpen = (v) => v && v.status === 'open' && deadlineOf(v.closingDate) >= new Date();
const text = (v, max) => String(v || '').trim().slice(0, max);   // always plain text (protects the database)

// Simple protection: max 10 applications per hour from one device
const hits = new Map();
function limiter(req, res, next) {
  const now = Date.now();
  const recent = (hits.get(req.ip) || []).filter((t) => now - t < 3600000);
  if (recent.length >= 10) return res.status(429).json({ message: 'Too many applications. Please try again later.' });
  recent.push(now); hits.set(req.ip, recent);
  next();
}

router.get('/jobs', async (req, res) => {
  const list = await Vacancy.find({ status: 'open' }).select('title department employmentType location closingDate').sort({ closingDate: 1 });
  res.json(list.filter(isOpen));
});

router.get('/jobs/:id', async (req, res) => {
  const v = mongoose.isValidObjectId(req.params.id) ? await Vacancy.findById(req.params.id)
    .select('title department employmentType location closingDate description requirements status') : null;
  if (!isOpen(v)) return res.status(404).json({ message: 'This job is closed or does not exist.' });
  res.json(v);
});

router.post('/jobs/:id/apply', limiter, async (req, res) => {
  try {
    const v = mongoose.isValidObjectId(req.params.id) ? await Vacancy.findById(req.params.id) : null;
    if (!isOpen(v)) return res.status(400).json({ message: 'Applications for this job are closed.' });   // closing date rule

    const fullName = text(req.body.fullName, 100), email = text(req.body.email, 120).toLowerCase();
    const phone = text(req.body.phone, 30), coverLetter = text(req.body.coverLetter, 3000), cvLink = text(req.body.cvLink, 300);

    if (fullName.length < 2 || !phone || coverLetter.length < 20) return res.status(400).json({ message: 'Please fill in your name, phone and a short cover letter (at least 20 characters).' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ message: 'Please enter a valid email address.' });
    if (cvLink && !/^https?:\/\//i.test(cvLink)) return res.status(400).json({ message: 'The CV link must start with http:// or https://' });

    await Application.create({ vacancy: v._id, fullName, email, phone, coverLetter, cvLink });
    res.status(201).json({ message: 'Application sent. Good luck!' });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ message: 'You have already applied for this job with this email.' });   // one application per email
    console.error(e);
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

// ---------- Candidate answers a job offer (secret link) ----------
const TOKEN = /^[a-f0-9]{48}$/;
const findOffer = (token) => (TOKEN.test(String(token)) ? Offer.findOne({ token: String(token) }).populate('application', 'fullName') : null);

router.get('/offers/:token', async (req, res) => {
  const o = await findOffer(req.params.token);
  if (!o) return res.status(404).json({ message: 'This offer link is not valid.' });
  res.json({
    candidateName: o.application.fullName, jobTitle: o.jobTitle, department: o.department, employmentType: o.employmentType,
    salary: o.salary, startDate: o.startDate, expiresOn: o.expiresOn, notes: o.notes, status: o.status,
    expired: o.status === 'sent' && deadlineOf(o.expiresOn) < new Date()
  });
});

router.post('/offers/:token/respond', limiter, async (req, res) => {
  try {
    const o = await findOffer(req.params.token);
    if (!o) return res.status(404).json({ message: 'This offer link is not valid.' });
    if (o.status !== 'sent') return res.status(400).json({ message: 'This offer has already been answered or is no longer open.' });
    if (deadlineOf(o.expiresOn) < new Date()) return res.status(400).json({ message: 'The time to answer this offer has passed.' });

    const answer = req.body.response;
    if (!['accepted', 'declined'].includes(answer)) return res.status(400).json({ message: 'Please accept or decline.' });
    o.status = answer; o.respondedAt = new Date();
    if (answer === 'declined') {
      o.declineReason = text(req.body.reason, 300);
      await require('../models/Application').findByIdAndUpdate(o.application._id, { status: 'interview' });
    }
    await o.save();
    audit.system(o.application.fullName + ' (candidate)', 'Offer ' + answer, o.jobTitle, o.declineReason || '');
    res.json({ message: answer === 'accepted' ? 'Thank you! You accepted the offer. HR will contact you about the next steps.' : 'You declined the offer. Thank you for your time.' });
  } catch (e) { console.error(e); res.status(500).json({ message: 'Something went wrong. Please try again.' }); }
});

module.exports = router;
