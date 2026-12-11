// applications.js - review applicants, shortlist or reject (Recruiter). HR can only look.
const $ = (id) => document.getElementById(id);
const LABEL = { applied: 'New', shortlisted: 'Shortlisted', interview: 'Interview', offered: 'Offer stage', hired: 'Hired', rejected: 'Rejected' };
const early = ['applied', 'shortlisted', 'rejected'];
const BADGE = { applied: 'warn', shortlisted: 'ok', interview: 'role', offered: 'role', hired: 'ok', rejected: 'bad' };
let apps = [], canEdit = false;

(async function () {
  const me = await initLayout('Applications', 'Review people who applied and shortlist the best ones');
  if (!['recruiter', 'hr_manager'].includes(me.role)) return (location.href = '/dashboard.html');
  canEdit = me.role === 'recruiter';

  const vacs = await api('/api/recruitment/vacancies');
  if (!vacs.length) {
    $('rows').innerHTML = '<tr><td colspan="5" class="empty">No vacancies yet. Publish one first.</td></tr>';
    $('vacSelect').style.display = 'none';
    return;
  }
  $('vacSelect').innerHTML = vacs.map((v) => `<option value="${v._id}">${esc(v.title)} (${v.total})</option>`).join('');
  const wanted = new URLSearchParams(location.search).get('v');
  if (wanted && vacs.some((v) => v._id === wanted)) $('vacSelect').value = wanted;

  $('vacSelect').addEventListener('change', load);
  $('statusFilter').addEventListener('change', render);
  $('rows').addEventListener('click', rowClick);
  $('closeView').addEventListener('click', () => $('viewModal').classList.remove('open'));
  load();
})();

async function load() {
  try { apps = await api('/api/recruitment/applications?vacancy=' + $('vacSelect').value); render(); }
  catch (e) { toast(e.message, true); }
}

function render() {
  const st = $('statusFilter').value;
  const rows = apps.filter((a) => !st || a.status === st);
  $('count').textContent = rows.length + (rows.length === 1 ? ' applicant' : ' applicants');
  $('rows').innerHTML = rows.length ? rows.map((a) => `
    <tr>
      <td><div class="who"><div class="avatar sm">${esc(a.fullName[0].toUpperCase())}</div>
        <div><b>${esc(a.fullName)}</b><small>${esc(a.email)}</small></div></div></td>
      <td>${esc(a.phone)}</td>
      <td>${fmtDate(a.createdAt)}</td>
      <td><span class="badge ${BADGE[a.status] || 'off'}">${LABEL[a.status] || a.status}</span></td>
      <td class="right">
        <button class="mini" data-act="view" data-id="${a._id}">View</button>
        ${canEdit && early.includes(a.status) && a.status !== 'shortlisted' ? `<button class="mini" data-act="shortlisted" data-id="${a._id}">Shortlist</button>` : ''}
        ${canEdit && early.includes(a.status) && a.status !== 'rejected' ? `<button class="mini danger" data-act="rejected" data-id="${a._id}">Reject</button>` : ''}
      </td>
    </tr>`).join('') : '<tr><td colspan="5" class="empty">No applications found.</td></tr>';
}

async function rowClick(ev) {
  const btn = ev.target.closest('button');
  if (!btn) return;
  const a = apps.find((x) => x._id === btn.dataset.id);

  if (btn.dataset.act === 'view') {
    $('viewTitle').textContent = a.fullName;
    const cv = a.cvLink ? `<a class="link-btn" style="margin:0" href="${esc(a.cvLink)}" target="_blank" rel="noopener noreferrer">Open CV link</a>` : '-';
    $('viewBody').innerHTML = `
      <div class="kv"><span>Email</span><b>${esc(a.email)}</b></div>
      <div class="kv"><span>Phone</span><b>${esc(a.phone)}</b></div>
      <div class="kv"><span>Applied</span><b>${fmtDate(a.createdAt)}</b></div>
      <div class="kv"><span>CV</span><b>${cv}</b></div>`;
    $('viewLetter').textContent = a.coverLetter;
    return $('viewModal').classList.add('open');
  }
  try {
    await api('/api/recruitment/applications/' + a._id, { method: 'PUT', body: { status: btn.dataset.act } });
    toast(a.fullName + ' marked as ' + LABEL[btn.dataset.act].toLowerCase());
    load();
  } catch (e) { toast(e.message, true); }
}
