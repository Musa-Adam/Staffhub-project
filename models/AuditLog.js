// models/AuditLog.js - history of important actions
const mongoose = require('mongoose');

module.exports = mongoose.model('AuditLog', new mongoose.Schema(
  {
    actor:     { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    actorName: String,
    action:    String,
    target:    String,
    details:   String
  },
  { timestamps: true }
));
