// middleware/auth.js - the "security guard" of the API
const jwt = require('jsonwebtoken');
const User = require('../models/User');

// 1) Is the person signed in?
exports.protect = async (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ message: 'Please sign in.' });

    const data = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(data.id).select('-password');
    if (!user || !user.active) return res.status(401).json({ message: 'Account not active.' });

    req.user = user;
    next();
  } catch {
    res.status(401).json({ message: 'Session expired. Please sign in again.' });
  }
};

// 2) Does the person have the right role?  Example: allow('admin', 'hr_manager')
exports.allow = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ message: 'You are not allowed to do this.' });
  }
  next();
};
