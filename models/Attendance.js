const mongoose = require('mongoose');
const { Schema } = mongoose;

module.exports = mongoose.model('Attendance', new Schema(
  {
    employee:  { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
    workDate:  { type: String, required: true },
    clockIn:   { type: Date, required: true },
    clockOut:  Date,
    note:      { type: String, trim: true, maxlength: 300 }
  },
  { timestamps: true }
).index({ employee: 1, workDate: 1 }, { unique: true }));
