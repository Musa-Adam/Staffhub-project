// server.js - the starting point of StaffHub

// SETUP CHECK: server.js must sit in the SAME folder as routes, models, middleware, utils and public
const fs = require('fs');
const nodePath = require('path');
const missing = ['routes', 'models', 'middleware', 'utils', 'public'].filter((d) => !fs.existsSync(nodePath.join(__dirname, d)));
if (missing.length) {
  console.error('\nSETUP PROBLEM: these folders are NOT next to server.js: ' + missing.join(', '));
  console.error('This server.js is located in: ' + __dirname);
  console.error('Fix: put server.js, routes, models, middleware, utils and public together in ONE folder, then run "node server.js" there.\n');
  process.exit(1);
}

require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const path = require('path');

const app = express();

if (!process.env.JWT_SECRET) {
  console.error('SETUP PROBLEM: JWT_SECRET is missing. Add it to the .env file.');
  process.exit(1);
}
if (!process.env.MONGO_URI) {
  console.error('SETUP PROBLEM: MONGO_URI is missing. Add it to the .env file.');
  process.exit(1);
}

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));                   // read JSON sent from the browser
app.use(express.static(path.join(__dirname, 'public')));   // serve HTML, CSS, JS files
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/performance', require('./routes/performance'));
app.use('/api/leave', require('./routes/leave'));
app.use('/api/offboarding', require('./routes/offboarding'));
app.use('/api/attendance', require('./routes/attendance'));
app.use('/api/payroll', require('./routes/payroll'));
app.use('/api/assets', require('./routes/assets'));

app.use('/api/auth', require('./routes/auth'));            // login routes
app.use('/api/users', require('./routes/users'));          // admin: manage users
app.use('/api/employees', require('./routes/employees'));  // staff profiles
app.use('/api/audit', require('./routes/audit'));          // history log
app.use('/api/recruitment', require('./routes/recruitment')); // requisitions, vacancies, applications
app.use('/api/public', require('./routes/public'));        // job board (no login)
app.use('/api/hiring', require('./routes/hiring'));        // interviews, offers, hiring
app.use('/api/onboarding', require('./routes/onboarding')); // onboarding checklists

// Connect to MongoDB, then start the server
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log('MongoDB connected');
    app.listen(process.env.PORT || 3000, () =>
      console.log(`StaffHub running on http://localhost:${process.env.PORT || 3000}`)
    );
  })
  .catch((err) => console.error('MongoDB error:', err.message));
