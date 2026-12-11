// models/User.js - how a user is saved in MongoDB
const mongoose = require('mongoose');

const ROLES = [
  'admin', 'hr_manager', 'recruiter', 'line_manager',
  'payroll_officer', 'asset_officer', 'employee'
];

const userSchema = new mongoose.Schema(
  {
    name:     { type: String, required: true, trim: true },
    email:    { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },            // saved as a hash, never plain text
    role:     { type: String, enum: ROLES, default: 'employee' },
    active:   { type: Boolean, default: true }             // false = account deactivated
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;
