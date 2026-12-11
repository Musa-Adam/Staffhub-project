const $ = (id) => document.getElementById(id);
let me, runs = [];

(async function () {
  me = await initLayout('Payroll', (u) => u.role === 'employee' ? 'Your approved and paid payslips' : 'Payroll preparation, approval and payment tracking');
  if (!['payroll_officer', 'hr_manager', 'employee'].includes(me.role)) return (location.href = '/dashboard.html');
  const canPrepare = me.role === 'payroll_officer';
  $('preparePanel').style.display = canPrepare ? '' : 'none';
  const now = new Date();
  $('period').value = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  $('runForm').addEventListener('submit', prepare);
  $('runs').addEventListener('click', action);
  await load();
})();

async function load() {
  try {
    runs = await api('/api/payroll');
    $('runs').innerHTML = runs.length ? runs.map(me.role === 'employee' ? payslip : payrollCard).join('')
      : '<section class="panel"><p class="muted">No payroll records are available.</p></section>';
  } catch (e) { toast(e.message, true); }
}

function payslip(run) {
  const entry = run.entry || {};
  const statusClass = run.status === 'paid' ? 'ok' : 'role';
  return `<section class="panel">
    <div class="card-head"><h3>${esc(run.period)} payslip</h3><span class="badge ${statusClass}">${esc(run.status)}</span></div>
    <div class="kvgrid">
      <div class="kv"><span>Gross pay</span><b>${ugx(entry.gross)}</b></div>
      <div class="kv"><span>Deductions</span><b>${ugx(entry.deductions)}</b></div>
      <div class="kv"><span>Net pay</span><b>${ugx(entry.net)}</b></div>
      <div class="kv"><span>Payroll note</span><b>${esc(entry.note || '-')}</b></div>
    </div>
  </section>`;
}

function payrollCard(run) {
  const totalGross = run.entries.reduce((sum, entry) => sum + Number(entry.gross || 0), 0);
  const totalNet = run.entries.reduce((sum, entry) => sum + Number(entry.net || 0), 0);
  const statusClass = { draft: 'warn', approved: 'role', rejected: 'bad', paid: 'ok' }[run.status] || 'off';
  const canEdit = me.role === 'payroll_officer' && ['draft', 'rejected'].includes(run.status);
  return `<section class="panel" data-run="${run._id}">
    <div class="card-head">
      <div><h3>${esc(run.period)} payroll</h3><span class="muted">${run.entries.length} employees &middot; Gross ${ugx(totalGross)} &middot; Net ${ugx(totalNet)}</span></div>
      <span class="badge ${statusClass}">${esc(run.status)}</span>
    </div>
    <div class="table-wrap"><table>
      <thead><tr><th>Employee</th><th>Gross</th><th>Deductions</th><th>Net</th><th>Note</th>${canEdit ? '<th>Action</th>' : ''}</tr></thead>
      <tbody>${run.entries.map((entry) => {
        const employee = entry.employee || {};
        return `<tr data-entry="${entry._id}">
          <td>${esc(employee.legalName || 'Employee')}<small class="muted" style="display:block">${esc(employee.employeeNumber || '')}</small></td>
          <td>${canEdit ? `<input type="number" min="0" step="1" data-field="gross" value="${Number(entry.gross)}">` : ugx(entry.gross)}</td>
          <td>${canEdit ? `<input type="number" min="0" step="1" data-field="deductions" value="${Number(entry.deductions)}">` : ugx(entry.deductions)}</td>
          <td>${ugx(entry.net)}</td><td>${esc(entry.note || '-')}</td>
          ${canEdit ? `<td><button class="mini" data-action="save-entry" data-run="${run._id}" data-entry="${entry._id}">Save</button></td>` : ''}
        </tr>`;
      }).join('')}</tbody>
    </table></div>
    ${run.status === 'rejected' && run.rejectionNote ? `<p class="muted" style="margin-top:12px">HR rejection reason: ${esc(run.rejectionNote)}</p>` : ''}
    ${run.status === 'draft' && me.role === 'hr_manager' ? `<div class="actions">
      <button class="mini" data-action="approve" data-id="${run._id}">Approve</button>
      <button class="mini danger" data-action="reject" data-id="${run._id}">Reject</button>
    </div>` : ''}
    ${run.status === 'rejected' && me.role === 'payroll_officer' ? '<p class="muted" style="margin-top:12px">Update and save an entry to return this run to draft for HR review.</p>' : ''}
    ${run.status === 'approved' && me.role === 'payroll_officer' ? `<div class="actions"><button class="mini" data-action="pay" data-id="${run._id}">Mark paid</button></div>` : ''}
  </section>`;
}

async function prepare(ev) {
  ev.preventDefault();
  $('createRun').disabled = true;
  try {
    await api('/api/payroll', { method: 'POST', body: { period: $('period').value } });
    toast('Draft payroll prepared');
    await load();
  } catch (e) { toast(e.message, true); }
  finally { $('createRun').disabled = false; }
}

async function updateEntry(button) {
  const row = button.closest('tr');
  const values = {};
  row.querySelectorAll('input[data-field]').forEach((input) => { values[input.dataset.field] = input.value; });
  const note = prompt('Optional payroll note:') || '';
  try {
    await api('/api/payroll/' + button.dataset.run + '/entries/' + button.dataset.entry, {
      method: 'PUT', body: { ...values, note }
    });
    toast('Payroll entry saved');
    await load();
  } catch (e) { toast(e.message, true); }
}

async function action(ev) {
  const button = ev.target.closest('button[data-action]');
  if (!button) return;
  if (button.dataset.action === 'save-entry') return updateEntry(button);
  let url, message;
  if (button.dataset.action === 'approve') {
    url = '/api/payroll/' + button.dataset.id + '/approve'; message = 'Payroll approved';
  } else if (button.dataset.action === 'reject') {
    const note = prompt('Reason for rejecting this payroll:') || '';
    if (!note.trim()) return;
    url = '/api/payroll/' + button.dataset.id + '/reject';
    try {
      await api(url, { method: 'PUT', body: { note } });
      toast('Payroll rejected');
      await load();
    } catch (e) { toast(e.message, true); }
    return;
  } else if (button.dataset.action === 'pay') {
    if (!confirm('Confirm that this payroll has been paid?')) return;
    url = '/api/payroll/' + button.dataset.id + '/pay'; message = 'Payroll marked paid';
  } else return;
  try {
    await api(url, { method: 'PUT' });
    toast(message);
    await load();
  } catch (e) { toast(e.message, true); }
}
