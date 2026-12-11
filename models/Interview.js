// models/Interview.js - an interview arranged by the Recruiter
const mongoose = require('mongoose');
const { Schema } = mongoose;

module.exports = mongoose.model('Interview', new Schema(
  {
    application: { type: Schema.Types.ObjectId, ref: 'Application', required: true },
    scheduledAt: { type: Date, required: true },
    mode:        { type: String, enum: ['in_person', 'phone', 'video'], default: 'in_person' },
    location:    String,                      // room, phone number or meeting link
    interviewers: String,
    status:      { type: String, enum: ['scheduled', 'completed', 'cancelled'], default: 'scheduled' },
    result:      { type: String, enum: ['pending', 'recommended', 'not_recommended'], default: 'pending' },
    feedback:    String,
    createdBy:   { type: Schema.Types.ObjectId, ref: 'User' }
  },
  { timestamps: true }
));
