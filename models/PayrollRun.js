const mongoose = require('mongoose');
const { Schema } = mongoose;

const entrySchema = new Schema({
  employee:   { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
  gross:      { type: Number, required: true, min: 0 },
  deductions: { type: Number, default: 0, min: 0 },
  net:        { type: Number, required: true, min: 0 },
  note:       { type: String, trim: true, maxlength: 300 }
}, { _id: true });

module.exports = mongoose.model('PayrollRun', new Schema(
  {
    period:      { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/, unique: true },
    status:      { type: String, enum: ['draft', 'approved', 'rejected', 'paid'], default: 'draft' },
    entries:     [entrySchema],
    preparedBy:  { type: Schema.Types.ObjectId, ref: 'User', required: true },
    approvedBy:  { type: Schema.Types.ObjectId, ref: 'User' },
    approvedAt:  Date,
    rejectedBy:  { type: Schema.Types.ObjectId, ref: 'User' },
    rejectedAt:  Date,
    rejectionNote: { type: String, trim: true, maxlength: 500 },
    paidBy:      { type: Schema.Types.ObjectId, ref: 'User' },
    paidAt:      Date
  },
  { timestamps: true }
));
