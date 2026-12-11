const express = require('express');
const mongoose = require('mongoose');
const Employee = require('../models/Employee');
const PerformanceReview = require('../models/PerformanceReview');
const audit = require('../utils/audit');
const { protect, allow } = require('../middleware/auth');

const router = express.Router();
router.use(protect, allow('line_manager'));

const wrap = (fn) => (req, res) => fn(req, res).catch((e) => {
  if (e.name === 'ValidationError' || e.name === 'CastError') {
    return res.status(400).json({ message: 'Please check the review details.' });
  }
  res.status(500).json({ message: 'Unable to process the performance review right now.' });
});

router.get('/', wrap(async (req, res) => {
  const manager = await Employee.findOne({ user: req.user._id, status: 'active' });
  if (!manager) return res.json({ team: [], reviews: [] });

  const team = await Employee.find({ manager: manager._id, status: 'active' })
    .select('legalName employeeNumber jobTitle department')
    .sort({ legalName: 1 });
  const reviews = await PerformanceReview.find({ employee: { $in: team.map((employee) => employee._id) } })
    .populate('employee', 'legalName employeeNumber jobTitle department')
    .sort({ createdAt: -1 });

  res.json({ team, reviews });
}));

router.post('/', wrap(async (req, res) => {
  const manager = await Employee.findOne({ user: req.user._id, status: 'active' });
  if (!manager) return res.status(403).json({ message: 'No active manager profile is linked to your account.' });

  const { employee: employeeId, rating: rawRating } = req.body;
  const period = String(req.body.period || '').trim();
  const feedback = String(req.body.feedback || '').trim();
  const rating = Number(rawRating);
  if (!mongoose.isValidObjectId(employeeId)) return res.status(400).json({ message: 'Choose a valid team member.' });
  if (!period || period.length > 40) return res.status(400).json({ message: 'Enter a review period of 40 characters or fewer.' });
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ message: 'Choose a rating from 1 to 5.' });
  if (!feedback || feedback.length > 2000) return res.status(400).json({ message: 'Feedback is required and must be 2,000 characters or fewer.' });

  const employee = await Employee.findOne({ _id: employeeId, manager: manager._id, status: 'active' });
  if (!employee) return res.status(403).json({ message: 'You can only review your active direct reports.' });

  const review = await PerformanceReview.create({
    employee: employee._id, manager: manager._id, period, rating, feedback
  });
  audit(req, 'Created performance review', employee.employeeNumber, period + ' (' + rating + '/5)');
  res.status(201).json({ message: 'Performance review saved.', review });
}));

module.exports = router;