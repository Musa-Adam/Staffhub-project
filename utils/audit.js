// utils/audit.js - record an action:  audit(req, 'Did something', 'who/what', 'details')
const AuditLog = require('../models/AuditLog');

module.exports = (req, action, target = '', details = '') =>
  AuditLog.create({ actor: req.user._id, actorName: req.user.name, action, target, details }).catch(() => {});

// For actions done by people WITHOUT an account (for example a candidate answering an offer)
module.exports.system = (who, action, target = '', details = '') =>
  AuditLog.create({ actorName: who, action, target, details }).catch(() => {});
