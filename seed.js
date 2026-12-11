// seed.js - creates test users AND staff profiles (safe to run again)
require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('./models/User');
const Employee = require('./models/Employee');

const people = [
  ['System Admin',   'admin@staffhub.ug',    'admin',           null],
  ['Musa HR',       'hr@staffhub.ug',       'hr_manager',      'Human Resources'],
  ['Ronald Recruit', 'recruiter@staffhub.ug','recruiter',       'Human Resources'],
  ['Mary Manager',   'manager@staffhub.ug',  'line_manager',    'Operations'],
  ['Peter Payroll',  'payroll@staffhub.ug',  'payroll_officer', 'Finance'],
  ['Alice Assets',   'assets@staffhub.ug',   'asset_officer',   'Administration'],
  ['Emma Employee',  'employee@staffhub.ug', 'employee',        'Operations']
];

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const hash = await bcrypt.hash('Password123', 10);
  const profiles = {};

  for (const [name, email, role, dept] of people) {
    await User.updateOne({ email }, { name, email, role, password: hash, active: true }, { upsert: true });
    console.log('User ready:', email, '(' + role + ')');
    if (!dept) continue;                                   // admin has no staff profile

    const user = await User.findOne({ email });
    let emp = await Employee.findOne({ user: user._id });
    if (!emp) {
      const n = (await Employee.countDocuments()) + 1;
      emp = await Employee.create({
        employeeNumber: 'STF-' + String(n).padStart(4, '0'), user: user._id, legalName: name, workEmail: email,
        department: dept, jobTitle: role.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        startDate: new Date('2024-01-15'), salary: 1500000, phone: '0700000000',
        bank: { name: 'Stanbic Bank', accountNumber: '0123456789' }, nationalId: 'CM900000000000'
      });
    }
    profiles[email] = emp;
  }
  // Emma reports to Mary
  await Employee.updateOne({ _id: profiles['employee@staffhub.ug']._id }, { manager: profiles['manager@staffhub.ug']._id });

  console.log('\nPassword for all: Password123');
  process.exit();
})();
