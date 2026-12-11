const mongoose = require('mongoose');
const { Schema } = mongoose;

const DEFAULT_TASKS = [
  { title: 'Confirm resignation or separation documentation', owner: 'hr_manager' },
  { title: 'Complete knowledge transfer and handover', owner: 'line_manager' },
  { title: 'Return company equipment, keys, and access cards', owner: 'asset_officer' },
  { title: 'Reconcile final pay and outstanding deductions', owner: 'payroll_officer' },
  { title: 'Revoke system and facility access on the final working day', owner: 'hr_manager' },
  { title: 'Complete exit interview and return company property', owner: 'employee' }
];

const offboardingSchema = new Schema(
  {
    employee:       { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
    lastWorkingDay: { type: Date, required: true },
    reason:         { type: String, required: true, trim: true, maxlength: 1000 },
    status:         { type: String, enum: ['in_progress', 'completed'], default: 'in_progress' },
    completedBy:    { type: Schema.Types.ObjectId, ref: 'User' },
    completedAt:    Date,
    tasks: [{
      title:  { type: String, required: true, trim: true },
      owner:  { type: String, enum: ['hr_manager', 'line_manager', 'asset_officer', 'payroll_officer', 'employee'], required: true },
      done:   { type: Boolean, default: false },
      doneBy: { type: Schema.Types.ObjectId, ref: 'User' },
      doneAt: Date
    }]
  },
  { timestamps: true }
);

offboardingSchema.index({ employee: 1 }, { unique: true, partialFilterExpression: { status: 'in_progress' } });

const Offboarding = mongoose.model('Offboarding', offboardingSchema);
Offboarding.DEFAULT_TASKS = DEFAULT_TASKS;
module.exports = Offboarding;
