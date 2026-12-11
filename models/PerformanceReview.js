const mongoose = require('mongoose');
const { Schema } = mongoose;

module.exports = mongoose.model('PerformanceReview', new Schema(
  {
    employee: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
    manager: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
    period: { type: String, required: true, trim: true, maxlength: 40 },
    rating: { type: Number, required: true, min: 1, max: 5 },
    feedback: { type: String, required: true, trim: true, maxlength: 2000 }
  },
  { timestamps: true }
));