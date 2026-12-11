// routes/auth.js - sign in and "who am I"
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { protect } = require('../middleware/auth');
const audit = require('../utils/audit');

const router = express.Router();

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select('+password');
    const ok = user && typeof user.password === 'string' && (await bcrypt.compare(password, user.password));
    if (!ok) return res.status(401).json({ message: 'Wrong email or password.' });
    if (!user.active) return res.status(403).json({ message: 'This account is deactivated.' });

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '8h' });
    res.json({ token, user: { name: user.name, email: user.email, role: user.role } });
  } catch (e) {
    res.status(500).json({ message: 'Unable to sign in right now. Please try again.' });
  }
});

// POST /api/auth/change-password
router.post('/change-password', protect, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || !currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Current and new passwords are required.' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ message: 'New password must be at least 8 characters.' });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user || !user.active) return res.status(401).json({ message: 'Account not active.' });
    if (!(await bcrypt.compare(currentPassword, user.password))) {
      return res.status(400).json({ message: 'Current password is incorrect.' });
    }
    if (await bcrypt.compare(newPassword, user.password)) {
      return res.status(400).json({ message: 'New password must be different from your current password.' });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();
    audit(req, 'Changed own password', user.email);
    res.json({ message: 'Password changed successfully.' });
  } catch (e) {
    res.status(500).json({ message: 'Unable to change your password right now. Please try again.' });
  }
});

// GET /api/auth/me
router.get('/me', protect, (req, res) => res.json(req.user));

// PUT /api/auth/me - update the signed-in user's display name
router.put('/me', protect, async (req, res) => {
  try {
    const name = req.body && typeof req.body.name === 'string' ? req.body.name.trim() : '';
    if (!name) return res.status(400).json({ message: 'Name is required.' });

    const user = await User.findById(req.user._id);
    if (!user || !user.active) return res.status(401).json({ message: 'Account not active.' });
    const previousName = user.name;
    user.name = name;
    await user.save();

    if (previousName !== user.name) audit(req, 'Updated own display name', user.email, 'Name changed');
    res.json({ name: user.name, email: user.email, role: user.role });
  } catch (e) {
    res.status(500).json({ message: 'Unable to update your name right now. Please try again.' });
  }
});

module.exports = router;
