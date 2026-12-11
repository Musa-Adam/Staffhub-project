const mongoose = require('mongoose');
const { Schema } = mongoose;

module.exports = mongoose.model('LeaveRequest', new Schema(
  {
    employee:    { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
    leaveType:   { type: String, enum: ['annual', 'sick', 'parental', 'compassionate', 'unpaid', 'other'], required: true },
    startDate:   { type: Date, required: true },
    endDate:     { type: Date, required: true },
    days:        { type: Number, required: true, min: 1 },
    reason:      { type: String, required: true, trim: true, maxlength: 1000 },
    status:      { type: String, enum: ['pending', 'approved', 'rejected', 'withdrawn'], default: 'pending' },
    reviewedBy:  { type: Schema.Types.ObjectId, ref: 'User' },
    reviewNote:  { type: String, trim: true, maxlength: 500 },
    reviewedAt:  Date
  },
  { timestamps: true }
));
