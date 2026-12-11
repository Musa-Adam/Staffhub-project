// models/Employee.js - the staff profile (separate from the login account)
const mongoose = require('mongoose');
const { Schema } = mongoose;

const employeeSchema = new Schema(
  {
    employeeNumber: { type: String, unique: true },                       // STF-0001, STF-0002 ...
    user:           { type: Schema.Types.ObjectId, ref: 'User', unique: true, sparse: true },
    legalName:      { type: String, required: true, trim: true },
    workEmail:      { type: String, lowercase: true, trim: true },
    personalEmail:  { type: String, lowercase: true, trim: true },          // copied from the job application
    application:    { type: Schema.Types.ObjectId, ref: 'Application', unique: true, sparse: true },  // one employee per hired candidate
    department:     { type: String, required: true, trim: true },
    jobTitle:       { type: String, required: true, trim: true },
    manager:        { type: Schema.Types.ObjectId, ref: 'Employee', default: null },
    employmentType: { type: String, enum: ['full_time', 'part_time', 'contract', 'intern'], default: 'full_time' },
    startDate:      { type: Date, required: true },
    status:         { type: String, enum: ['active', 'exited'], default: 'active' },
    exitDate:       Date,
    phone:          String,
    address:        String,
    emergencyContact: { name: String, phone: String },
    // Private: only HR, Payroll and the employee can see these
    salary:         { type: Number, default: 0, min: 0 },                 // UGX
    bank:           { name: String, accountNumber: String },
    nationalId:     String
  },
  { timestamps: true }
);

module.exports = mongoose.model('Employee', employeeSchema);
