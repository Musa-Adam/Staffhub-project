// models/Requisition.js - a Line Manager asks for a new position
const mongoose = require('mongoose');
const { Schema } = mongoose;

module.exports = mongoose.model('Requisition', new Schema(
  {
    title:          { type: String, required: true, trim: true },
    department:     { type: String, required: true, trim: true },
    positions:      { type: Number, default: 1, min: 1 },
    employmentType: { type: String, enum: ['full_time', 'part_time', 'contract', 'intern'], default: 'full_time' },
    justification:  { type: String, required: true, trim: true },
    requestedBy:    { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status:         { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    reviewedBy:     { type: Schema.Types.ObjectId, ref: 'User' },
    reviewNote:     String,
    reviewedAt:     Date
  },
  { timestamps: true }
));
