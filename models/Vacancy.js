// models/Vacancy.js - the advertised job (only from an APPROVED requisition)
const mongoose = require('mongoose');
const { Schema } = mongoose;

module.exports = mongoose.model('Vacancy', new Schema(
  {
    requisition:    { type: Schema.Types.ObjectId, ref: 'Requisition', required: true, unique: true },  // one vacancy per requisition
    title:          { type: String, required: true },
    department:     { type: String, required: true },
    employmentType: String,
    positions:      Number,
    description:    { type: String, required: true },
    requirements:   String,
    location:       { type: String, default: 'Kampala' },
    closingDate:    { type: Date, required: true },
    status:         { type: String, enum: ['open', 'closed'], default: 'open' },
    publishedBy:    { type: Schema.Types.ObjectId, ref: 'User' }
  },
  { timestamps: true }
));
