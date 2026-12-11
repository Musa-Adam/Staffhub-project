// employees.js - HR manages staff; Payroll and Line Managers view
const $ = (id) => document.getElementById(id);
const TYPES = { full_time: 'Full time', part_time: 'Part time', contract: 'Contract', intern: 'Intern' };
let me, list = [], editingId = null, isHR = false;

(async function () {
  me = await initLayout(
    (u) => (u.role === 'line_manager' ? 'My Team' : 'Employees'),
    (u) => (u.role === 'line_manager' ? 'People who report to you' : 'Staff records and job information'));
  if (!['hr_manager', 'payroll_officer', 'line_manager'].includes(me.role)) return (location.href = '/dashboard.html');

  isHR = me.role === 'hr_manager';
  $('addBtn').style.display = isHR ? '' : 'none';
  $('fType').innerHTML = Object.entries(TYPES).map(([v, l]) => `<option value="${v}">${l}</option>`).join('');

  $('search').addEventListener('input', render);
  $('deptFilter').addEventListener('change', render);
  $('addBtn').addEventListener('click', () => openForm());
  $('cancel').addEventListener('click', () => $('modal').classList.remove('open'));
  $('closeView').addEventListener('click', () => $('viewModal').classList.remove('open'));
  $('empForm').addEventListener('submit', save);
  $('rows').addEventListener('click', rowClick);
  $('requests').addEventListener('click', requestClick);

  await load();
  if (isHR) loadRequests();
})();

async function load() {
  try {
    list = await api('/api/employees');
    const depts = [...new Set(list.map((e) => e.department))].sort();
    const keep = $('deptFilter').value;
    $('deptFilter').innerHTML = '<option value="">All departments</option>' + depts.map((d) => `<option>${esc(d)}</option>`).join('');
    $('deptFilter').value = keep;
    $('deptList').innerHTML = depts.map((d) => `<option value="${esc(d)}">`).join('');
    render();
  } catch (e) { toast(e.message, true); }
}

function render() {
  const q = $('search').value.toLowerCase(), dept = $('deptFilter').value;
  const rows = list.filter((e) => (!dept || e.department === dept) &&
    (e.legalName.toLowerCase().includes(q) || e.employeeNumber.toLowerCase().includes(q)));

  $('count').textContent = rows.length + (rows.length === 1 ? ' employee' : ' employees');
  $('rows').innerHTML = rows.length ? rows.map((e) => `
    <tr>
      <td><div class="who"><div class="avatar sm">${esc(e.legalName[0].toUpperCase())}</div>
        <div><b>${esc(e.legalName)}</b><small>${esc(e.employeeNumber)}</small></div></div></td>
      <td><div class="who"><div><b>${esc(e.department)}</b><small>${esc(e.jobTitle)}</small></div></div></td>
      <td>${e.manager ? esc(e.manager.legalName) : '-'}</td>
      <td>${fmtDate(e.startDate)}</td>
      <td><span class="badge ${e.status === 'active' ? 'ok' : 'off'}">${e.status === 'active' ? 'Active' : 'Exited'}</span></td>
      <td class="right"><button class="mini" data-id="${e._id}">${isHR ? 'Edit' : 'View'}</button></td>
    </tr>`).join('') : '<tr><td colspan="6" class="empty">No employees found.</td></tr>';
}

function rowClick(ev) {
  const btn = ev.target.closest('button');
  if (!btn) return;
  const emp = list.find((x) => x._id === btn.dataset.id);
  isHR ? openForm(emp) : openView(emp);
}

// ---------- read-only view ----------
function openView(e) {
  const rows = [['Employee no.', e.employeeNumber], ['Department', e.department], ['Job title', e.jobTitle],
    ['Manager', e.manager ? e.manager.legalName : '-'], ['Type', TYPES[e.employmentType]],
    ['Start date', fmtDate(e.startDate)], ['Work email', e.workEmail || '-'], ['Phone', e.phone || '-']];
  if (e.address !== undefined) rows.push(['Address', e.address || '-']);
  if (e.salary !== undefined) rows.push(['Salary', ugx(e.salary)]);
  if (e.bank) rows.push(['Bank', (e.bank.name || '-') + ' / ' + (e.bank.accountNumber || '-')]);
  if (e.nationalId !== undefined) rows.push(['National ID', e.nationalId || '-']);

  $('viewTitle').textContent = e.legalName;
  $('viewBody').innerHTML = rows.map(([k, v]) => `<div class="kv"><span>${k}</span><b>${esc(v)}</b></div>`).join('');
  $('viewModal').classList.add('open');
}

// ---------- HR form ----------
async function openForm(e) {
  editingId = e ? e._id : null;
  $('formTitle').textContent = e ? 'Edit employee' : 'Add employee';
  $('userField').style.display = e && e.user ? 'none' : '';
  $('formError').style.display = 'none';

  if (!e || !e.user) {
    try {
      const users = await api('/api/employees/unlinked-users');
      $('fUser').innerHTML = '<option value="">No account yet</option>' +
        users.map((u) => `<option value="${u._id}">${esc(u.name)} (${esc(u.email)})</option>`).join('');
    } catch (err) { toast(err.message, true); }
  }
  $('fManager').innerHTML = '<option value="">No manager</option>' +
    list.filter((x) => !e || x._id !== e._id).map((x) => `<option value="${x._id}">${esc(x.legalName)}</option>`).join('');

  const x = e || { employmentType: 'full_time' }, b = x.bank || {}, c = x.emergencyContact || {};
  $('fName').value = x.legalName || '';      $('fDept').value = x.department || '';
  $('fTitle').value = x.jobTitle || '';      $('fManager').value = x.manager ? x.manager._id : '';
  $('fType').value = x.employmentType;       $('fStart').value = x.startDate ? x.startDate.slice(0, 10) : '';
  $('fStatus').value = x.status || 'active';
  $('fPhone').value = x.phone || '';         $('fSalary').value = x.salary ?? '';
  $('fAddress').value = x.address || '';     $('fNid').value = x.nationalId || '';
  $('fBank').value = b.name || '';           $('fAcc').value = b.accountNumber || '';
  $('fEcName').value = c.name || '';         $('fEcPhone').value = c.phone || '';
  $('modal').classList.add('open');
}

async function save(ev) {
  ev.preventDefault();
  const body = {
    legalName: $('fName').value, department: $('fDept').value, jobTitle: $('fTitle').value,
    manager: $('fManager').value || null, employmentType: $('fType').value, startDate: $('fStart').value,
    status: $('fStatus').value,
    phone: $('fPhone').value, address: $('fAddress').value, salary: $('fSalary').value, nationalId: $('fNid').value,
    bank: { name: $('fBank').value, accountNumber: $('fAcc').value },
    emergencyContact: { name: $('fEcName').value, phone: $('fEcPhone').value }
  };
  if ($('fUser').value) body.user = $('fUser').value;

  $('save').disabled = true;
  try {
    await api(editingId ? '/api/employees/' + editingId : '/api/employees', { method: editingId ? 'PUT' : 'POST', body });
    $('modal').classList.remove('open');
    toast(editingId ? 'Employee updated' : 'Employee added');
    load();
  } catch (err) {
    $('formError').textContent = err.message;
    $('formError').style.display = 'block';
  }
  $('save').disabled = false;
}

// ---------- change requests (HR) ----------
async function loadRequests() {
  try {
    const reqs = await api('/api/employees/change-requests');
    $('requestsPanel').style.display = reqs.length ? '' : 'none';
    $('requests').innerHTML = reqs.map((r) => {
      const isName = r.field === 'legalName';
      const bank = (b) => (b ? (b.name || '-') + ' / ' + (b.accountNumber || '-') : '-');
      const from = isName ? r.employee.legalName : bank(r.employee.bank);
      const to = isName ? r.newValue : bank(r.newValue);
      return `<div class="req">
        <div><b>${esc(r.employee.legalName)}</b> (${esc(r.employee.employeeNumber)}) wants to change
          <b>${isName ? 'legal name' : 'bank details'}</b>
          <div class="muted">From: ${esc(from)} &rarr; To: ${esc(to)}</div>
          <div class="muted">Reason: ${esc(r.reason || '-')}</div></div>
        <div><button class="mini" data-act="approved" data-id="${r._id}">Approve</button>
             <button class="mini danger" data-act="rejected" data-id="${r._id}">Reject</button></div>
      </div>`;
    }).join('');
  } catch (e) { toast(e.message, true); }
}

async function requestClick(ev) {
  const btn = ev.target.closest('button');
  if (!btn) return;
  let note = '';
  if (btn.dataset.act === 'rejected') {
    note = prompt('Reason for rejecting this request:');
    if (!note) return;
  }
  try {
    await api('/api/employees/change-requests/' + btn.dataset.id, { method: 'PUT', body: { decision: btn.dataset.act, note } });
    toast('Request ' + btn.dataset.act);
    loadRequests(); load();
  } catch (e) { toast(e.message, true); }
}
