// requisitions.js - Line Manager requests, HR approves
const $ = (id) => document.getElementById(id);
const TYPES = { full_time: 'Full time', part_time: 'Part time', contract: 'Contract', intern: 'Intern' };
const BADGE = { pending: 'warn', approved: 'ok', rejected: 'bad' };
let isHR = false, list = [];

(async function () {
  const me = await initLayout(
    (u) => (u.role === 'hr_manager' ? 'Requisitions' : 'Position Requests'),
    (u) => (u.role === 'hr_manager' ? 'Approve or reject requests for new staff' : 'Ask HR for a new position in your team'));
  if (!['hr_manager', 'line_manager'].includes(me.role)) return (location.href = '/dashboard.html');
  isHR = me.role === 'hr_manager';

  $('addBtn').style.display = isHR ? 'none' : '';
  $('lastCol').textContent = isHR ? 'Action' : 'HR note';
  $('fType').innerHTML = Object.entries(TYPES).map(([v, l]) => `<option value="${v}">${l}</option>`).join('');

  $('statusFilter').addEventListener('change', render);
  $('addBtn').addEventListener('click', () => { $('reqForm').reset(); $('formError').style.display = 'none'; $('modal').classList.add('open'); });
  $('cancel').addEventListener('click', () => $('modal').classList.remove('open'));
  $('reqForm').addEventListener('submit', save);
  $('rows').addEventListener('click', decide);
  load();
})();

async function load() {
  try { list = await api('/api/recruitment/requisitions'); render(); }
  catch (e) { toast(e.message, true); }
}

function render() {
  const st = $('statusFilter').value;
  const rows = list.filter((r) => !st || r.status === st);
  $('count').textContent = rows.length + (rows.length === 1 ? ' request' : ' requests');
  $('rows').innerHTML = rows.length ? rows.map((r) => `
    <tr>
      <td><div class="who"><div><b>${esc(r.title)}</b><small>${esc(r.department)} &middot; ${TYPES[r.employmentType]}</small>
        <small>${esc(r.justification)}</small></div></div></td>
      <td>${esc(r.requestedBy ? r.requestedBy.name : '-')}<small class="muted" style="display:block">${fmtDate(r.createdAt)}</small></td>
      <td>${r.positions}</td>
      <td><span class="badge ${BADGE[r.status]}">${r.status}</span>${r.hasVacancy ? ' <span class="badge role">Advertised</span>' : ''}</td>
      <td class="right">${isHR && r.status === 'pending'
        ? `<button class="mini" data-act="approved" data-id="${r._id}">Approve</button>
           <button class="mini danger" data-act="rejected" data-id="${r._id}">Reject</button>`
        : `<span class="muted">${esc(r.reviewNote || '-')}</span>`}</td>
    </tr>`).join('') : '<tr><td colspan="5" class="empty">No requests yet.</td></tr>';
}

async function save(ev) {
  ev.preventDefault();
  $('save').disabled = true;
  try {
    await api('/api/recruitment/requisitions', { method: 'POST', body: {
      title: $('fTitle').value, department: $('fDept').value, positions: $('fPos').value,
      employmentType: $('fType').value, justification: $('fWhy').value } });
    $('modal').classList.remove('open');
    toast('Request sent to HR');
    load();
  } catch (e) { $('formError').textContent = e.message; $('formError').style.display = 'block'; }
  $('save').disabled = false;
}

async function decide(ev) {
  const btn = ev.target.closest('button');
  if (!btn) return;
  let note = '';
  if (btn.dataset.act === 'rejected') { note = prompt('Reason for rejecting this request:'); if (!note) return; }
  try {
    await api('/api/recruitment/requisitions/' + btn.dataset.id + '/decision', { method: 'PUT', body: { decision: btn.dataset.act, note } });
    toast('Request ' + btn.dataset.act);
    load();
  } catch (e) { toast(e.message, true); }
}
