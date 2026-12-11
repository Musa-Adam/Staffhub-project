// models/Onboarding.js - the checklist for a new employee
const mongoose = require('mongoose');
const { Schema } = mongoose;

const OWNERS = ['hr_manager', 'line_manager', 'employee', 'asset_officer'];

// Tasks created automatically when HR converts a candidate
const DEFAULT_TASKS = [
  { title: 'Collect signed contract and copy of national ID', owner: 'hr_manager' },
  { title: 'Confirm bank details and payroll information', owner: 'hr_manager' },
  { title: 'Prepare the workstation and introduce the new person to the team', owner: 'line_manager' },
  { title: 'Agree on first-month goals', owner: 'line_manager' },
  { title: 'Check and complete my contact and emergency details', owner: 'employee' },
  { title: 'Read the company HR policies', owner: 'employee' },
  { title: 'Issue company assets (laptop, phone, access card)', owner: 'asset_officer' }
];

const onboardingSchema = new Schema(
  {
    employee: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, unique: true },
    tasks: [{
      title:  String,
      owner:  { type: String, enum: OWNERS },
      done:   { type: Boolean, default: false },
      doneBy: { type: Schema.Types.ObjectId, ref: 'User' },
      doneAt: Date
    }]
  },
  { timestamps: true }
);

module.exports = mongoose.model('Onboarding', onboardingSchema);
module.exports.DEFAULT_TASKS = DEFAULT_TASKS;
