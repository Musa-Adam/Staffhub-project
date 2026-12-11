// models/Offer.js - a job offer. It must be APPROVED by HR before it is sent.
const mongoose = require('mongoose');
const { Schema } = mongoose;

module.exports = mongoose.model('Offer', new Schema(
  {
    application:    { type: Schema.Types.ObjectId, ref: 'Application', required: true },
    vacancy:        { type: Schema.Types.ObjectId, ref: 'Vacancy' },
    jobTitle:       String,
    department:     String,
    employmentType: String,
    salary:         { type: Number, required: true, min: 1 },     // UGX per month
    startDate:      { type: Date, required: true },
    expiresOn:      { type: Date, required: true },               // last day the candidate may answer
    notes:          String,
    status:         { type: String, default: 'pending_approval',
                      enum: ['pending_approval', 'approved', 'rejected', 'sent', 'accepted', 'declined', 'converted'] },
    reviewedBy:     { type: Schema.Types.ObjectId, ref: 'User' },
    reviewNote:     String,
    reviewedAt:     Date,
    token:          { type: String, unique: true, sparse: true }, // secret link for the candidate
    sentAt:         Date,
    respondedAt:    Date,
    declineReason:  String,
    employee:       { type: Schema.Types.ObjectId, ref: 'Employee' },
    createdBy:      { type: Schema.Types.ObjectId, ref: 'User' }
  },
  { timestamps: true }
));
