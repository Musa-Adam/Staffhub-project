// models/Application.js - a person applying (no StaffHub account needed)
const mongoose = require('mongoose');
const { Schema } = mongoose;

const applicationSchema = new Schema(
  {
    vacancy:     { type: Schema.Types.ObjectId, ref: 'Vacancy', required: true },
    fullName:    { type: String, required: true, trim: true },
    email:       { type: String, required: true, lowercase: true, trim: true },
    phone:       { type: String, required: true, trim: true },
    coverLetter: { type: String, required: true },
    cvLink:      String,
    // Step 5 will use: interview, offered, hired
    status:      { type: String, enum: ['applied', 'shortlisted', 'interview', 'offered', 'hired', 'rejected'], default: 'applied' }
  },
  { timestamps: true }
);

// BUSINESS RULE: the same email cannot apply twice to the same vacancy
applicationSchema.index({ vacancy: 1, email: 1 }, { unique: true });

module.exports = mongoose.model('Application', applicationSchema);
