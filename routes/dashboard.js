const express = require('express');
const Employee = require('../models/Employee');
const Vacancy = require('../models/Vacancy');
const Requisition = require('../models/Requisition');
const ChangeRequest = require('../models/ChangeRequest');
const Offer = require('../models/Offer');
const Onboarding = require('../models/Onboarding');
const LeaveRequest = require('../models/LeaveRequest');
const Attendance = require('../models/Attendance');
const Asset = require('../models/Asset');
const PayrollRun = require('../models/PayrollRun');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.get('/', protect, async (req, res) => {
  try {
    const role = req.user.role;
    let cards;
    let summary;

    if (role === 'line_manager') {
      const me = await Employee.findOne({ user: req.user._id });
      const team = me ? await Employee.countDocuments({ manager: me._id, status: 'active' }) : 0;
      const pending = me ? await Requisition.countDocuments({ requestedBy: req.user._id, status: 'pending' }) : 0;
      const teamIds = me ? await Employee.find({ manager: me._id }).distinct('_id') : [];
      const leavePending = me ? await LeaveRequest.countDocuments({
        employee: { $in: [...teamIds, me._id] }, status: 'pending'
      }) : 0;
      cards = [
        { label: 'Team members', value: team },
        { label: 'Pending position requests', value: pending },
        { label: 'Pending leave requests', value: leavePending }
      ];
      summary = team ? 'You have ' + team + ' active team member' + (team === 1 ? '.' : 's.') : 'No direct team members are linked to your profile yet.';
    } else if (role === 'employee') {
      const me = await Employee.findOne({ user: req.user._id });
      const onboarding = me ? await Onboarding.findOne({ employee: me._id }) : null;
      const openTasks = onboarding ? onboarding.tasks.filter((task) => !task.done).length : 0;
      const leavePending = me ? await LeaveRequest.countDocuments({ employee: me._id, status: 'pending' }) : 0;
      const attendanceToday = me ? await Attendance.countDocuments({
        employee: me._id,
        workDate: (() => {
          const parts = new Intl.DateTimeFormat('en', {
            timeZone: 'Africa/Kampala', year: 'numeric', month: '2-digit', day: '2-digit'
          }).formatToParts(new Date());
          const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
          return values.year + '-' + values.month + '-' + values.day;
        })()
      }) : 0;
      cards = [
        { label: 'Open onboarding tasks', value: openTasks },
        { label: 'Pending leave requests', value: leavePending },
        { label: 'Clocked in today', value: attendanceToday }
      ];
      summary = openTasks ? 'You have ' + openTasks + ' onboarding task' + (openTasks === 1 ? ' to complete.' : 's to complete.') : 'Your personal profile and onboarding checklist are up to date.';
    } else if (role === 'recruiter') {
      const [openVacancies, pendingOffers] = await Promise.all([
        Vacancy.countDocuments({ status: 'open', closingDate: { $gte: new Date() } }),
        Offer.countDocuments({ status: { $in: ['pending_approval', 'approved', 'sent'] } })
      ]);
      cards = [
        { label: 'Open vacancies', value: openVacancies },
        { label: 'Active offers', value: pendingOffers }
      ];
      summary = 'Recruitment activity is current. Review your open vacancies and candidate pipeline regularly.';
    } else if (role === 'payroll_officer') {
      const active = await Employee.countDocuments({ status: 'active' });
      const drafts = await PayrollRun.countDocuments({ status: 'draft' });
      cards = [{ label: 'Active employees', value: active }, { label: 'Draft payroll runs', value: drafts }];
      summary = 'Prepare payroll runs from active employee salary records, then submit them for HR approval.';
    } else if (role === 'asset_officer') {
      const [availableAssets, assignedAssets] = await Promise.all([
        Asset.countDocuments({ status: 'available' }), Asset.countDocuments({ status: 'assigned' })
      ]);
      cards = [{ label: 'Available assets', value: availableAssets }, { label: 'Assigned assets', value: assignedAssets }];
      summary = 'Track inventory, issue assets to employees, and record returns.';
    } else if (role === 'hr_manager') {
      const [active, openVacancies, pendingRequisitions, pendingChanges, pendingOffers, pendingLeave, pendingPayroll] = await Promise.all([
        Employee.countDocuments({ status: 'active' }),
        Vacancy.countDocuments({ status: 'open', closingDate: { $gte: new Date() } }),
        Requisition.countDocuments({ status: 'pending' }),
        ChangeRequest.countDocuments({ status: 'pending' }),
        Offer.countDocuments({ status: 'pending_approval' }),
        LeaveRequest.countDocuments({ status: 'pending' }),
        PayrollRun.countDocuments({ status: 'draft' })
      ]);
      cards = [
        { label: 'Active employees', value: active },
        { label: 'Open vacancies', value: openVacancies },
        { label: 'Pending requisitions', value: pendingRequisitions },
        { label: 'Pending leave requests', value: pendingLeave },
        { label: 'Payroll awaiting approval', value: pendingPayroll },
        { label: 'Other pending approvals', value: pendingChanges + pendingOffers }
      ];
      summary = 'Review staffing, leave, payroll approvals, and employee record requests.';
    } else if (role === 'admin') {
      const [active, openVacancies] = await Promise.all([
        Employee.countDocuments({ status: 'active' }),
        Vacancy.countDocuments({ status: 'open', closingDate: { $gte: new Date() } })
      ]);
      cards = [{ label: 'Active employees', value: active }, { label: 'Open vacancies', value: openVacancies }];
      summary = 'Manage system accounts and review workforce activity.';
    } else {
      const [active, openVacancies, pendingRequisitions, pendingChanges, pendingOffers, pendingLeave, pendingPayroll] = await Promise.all([
        Employee.countDocuments({ status: 'active' }),
        Vacancy.countDocuments({ status: 'open', closingDate: { $gte: new Date() } }),
        Requisition.countDocuments({ status: 'pending' }),
        ChangeRequest.countDocuments({ status: 'pending' }),
        Offer.countDocuments({ status: 'pending_approval' }),
        LeaveRequest.countDocuments({ status: 'pending' }),
        PayrollRun.countDocuments({ status: 'draft' })
      ]);
      cards = [
        { label: 'Active employees', value: active },
        { label: 'Open vacancies', value: openVacancies },
        { label: 'Pending requisitions', value: pendingRequisitions },
        { label: 'Pending approvals', value: pendingChanges + pendingOffers },
        { label: 'Pending leave requests', value: pendingLeave },
        { label: 'Payroll awaiting approval', value: pendingPayroll }
      ];
      summary = 'Workforce operations are summarized across employees, recruitment, and approvals.';
    }

    res.json({ cards, summary });
  } catch (e) {
    res.status(500).json({ message: 'Unable to load dashboard data.' });
  }
});

module.exports = router;
