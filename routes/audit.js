// routes/audit.js - read the history of actions
const express = require('express');
const AuditLog = require('../models/AuditLog');
const { protect, allow } = require('../middleware/auth');

const router = express.Router();
router.get('/', protect, allow('admin', 'hr_manager'), async (req, res) => {
  res.json(await AuditLog.find().sort({ createdAt: -1 }).limit(200));
});
module.exports = router;
