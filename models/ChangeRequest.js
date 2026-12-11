// models/ChangeRequest.js - an employee asks HR to change an important detail
const mongoose = require('mongoose');
const { Schema } = mongoose;

module.exports = mongoose.model('ChangeRequest', new Schema(
  {
    employee:   { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
    field:      { type: String, enum: ['legalName', 'bank'], required: true },
    newValue:   Schema.Types.Mixed,
    reason:     String,
    status:     { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewNote: String,
    reviewedAt: Date
  },
  { timestamps: true }
));
