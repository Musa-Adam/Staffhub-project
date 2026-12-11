const $ = (id) => document.getElementById(id);
const TYPES = { annual: 'Annual', sick: 'Sick', parental: 'Parental', compassionate: 'Compassionate', unpaid: 'Unpaid', other: 'Other' };
const BADGES = { pending: 'warn', approved: 'ok', rejected: 'bad', withdrawn: 'off' };
let me, requests = [];

(async function () {
  me = await initLayout(
    (u) => u.role === 'employee' ? 'My Leave' : u.role === 'line_manager' ? 'Leave approvals' : 'Leave management',
    (u) => u.role === 'employee' ? 'Submit and track your leave requests'
      : u.role === 'line_manager' ? 'Review requests from your direct reports or request leave for yourself'
        : 'Review requests across the organization'
  );
  if (!['hr_manager', 'line_manager', 'employee'].includes(me.role)) return (location.href = '/dashboard.html');
  $('addBtn').style.display = ['hr_manager', 'line_manager', 'employee'].includes(me.role) ? '' : 'none';
  $('helpText').textContent = me.role === 'hr_manager'
    ? 'HR can review all requests. A manager or HR reviewer cannot approve their own request.'
    : me.role === 'line_manager'
      ? 'Review requests from your direct reports, or submit your own leave request.'
      : 'Requests that have not yet been reviewed can be withdrawn.';
  $('statusFilter').addEventListener('change', render);
  $('addBtn').addEventListener('click', openForm);
  $('cancel').addEventListener('click', () => $('modal').classList.remove('open'));
  $('leaveForm').addEventListener('submit', submit);
  $('rows').addEventListener('click', rowAction);
  await load();
})();

async function load() {
  try {
    requests = await api('/api/leave');
    render();
  } catch (e) { toast(e.message, true); }
}

function render() {
  const status = $('statusFilter').value;
  const visible = requests.filter((r) => !status || r.status === status);
  $('count').textContent = visible.length + (visible.length === 1 ? ' request' : ' requests');
  $('rows').innerHTML = visible.length ? visible.map((r) => {
    const actions = r.canReview
      ? `<button class="mini" data-action="approved" data-id="${r._id}">Approve</button>
         <button class="mini danger" data-action="rejected" data-id="${r._id}">Reject</button>`
      : r.isMine && r.status === 'pending'
        ? `<button class="mini danger" data-action="withdraw" data-id="${r._id}">Withdraw</button>`
        : `<span class="muted">${esc(r.reviewNote || (r.reviewedBy ? 'Reviewed by ' + r.reviewedBy.name : '-'))}</span>`;
    return `<tr>
      <td><b>${esc(r.employee ? r.employee.legalName : 'Employee')}</b><small class="muted" style="display:block">${esc(r.employee ? r.employee.employeeNumber : '')}</small></td>
      <td>${esc(TYPES[r.leaveType] || r.leaveType)}<small class="muted" style="display:block">${esc(r.reason)}</small></td>
      <td>${fmtDate(r.startDate)} – ${fmtDate(r.endDate)}</td>
      <td>${Number(r.days)}</td>
      <td><span class="badge ${BADGES[r.status] || 'off'}">${esc(r.status)}</span></td>
      <td class="right">${actions}</td>
    </tr>`;
  }).join('') : '<tr><td colspan="6" class="empty">No leave requests found.</td></tr>';
}

function openForm() {
  $('leaveForm').reset();
  $('formError').style.display = 'none';
  $('modal').classList.add('open');
}

async function submit(ev) {
  ev.preventDefault();
  $('save').disabled = true;
  try {
    await api('/api/leave', { method: 'POST', body: {
      leaveType: $('fType').value, startDate: $('fStart').value, endDate: $('fEnd').value, reason: $('fReason').value
    } });
    $('modal').classList.remove('open');
    toast('Leave request submitted');
    await load();
  } catch (e) {
    $('formError').textContent = e.message;
    $('formError').style.display = 'block';
  } finally { $('save').disabled = false; }
}

async function rowAction(ev) {
  const button = ev.target.closest('button');
  if (!button) return;
  let note = '';
  if (button.dataset.action === 'rejected') {
    note = prompt('Reason for rejecting this leave request:') || '';
    if (!note.trim()) return;
  }
  try {
    if (button.dataset.action === 'withdraw') {
      await api('/api/leave/' + button.dataset.id + '/withdraw', { method: 'PUT' });
      toast('Leave request withdrawn');
    } else {
      await api('/api/leave/' + button.dataset.id + '/decision', {
        method: 'PUT', body: { decision: button.dataset.action, note }
      });
      toast('Leave request ' + button.dataset.action);
    }
    await load();
  } catch (e) { toast(e.message, true); }
}
