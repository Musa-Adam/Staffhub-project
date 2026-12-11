// offers.js - Recruiter prepares and sends. HR approves and converts to employee.
const $ = (id) => document.getElementById(id);
const STATUS = {
  pending_approval: ['Waiting for HR', 'warn'], approved: ['Approved', 'role'], rejected: ['Rejected', 'bad'],
  sent: ['Sent to candidate', 'role'], accepted: ['Accepted', 'ok'], declined: ['Declined', 'off'], converted: ['Hired', 'ok']
};
let me, ready = [], offers = [], target = null;

(async function () {
  me = await initLayout('Offers', 'Prepare, approve and send job offers');
  if (!['recruiter', 'hr_manager'].includes(me.role)) return (location.href = '/dashboard.html');
  if (me.role !== 'recruiter') $('readyPanel').style.display = 'none';

  $('ready').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    target = ready.find((r) => r._id === b.dataset.id);
    $('formTitle').textContent = 'Offer for ' + target.fullName;
    $('offerForm').reset(); $('formError').style.display = 'none';
    $('modal').classList.add('open');
  });
  $('cancel').addEventListener('click', () => $('modal').classList.remove('open'));
  $('offerForm').addEventListener('submit', create);
  $('rows').addEventListener('click', rowClick);
  load();
})();

async function load() {
  try {
    if (me.role === 'recruiter') ready = await api('/api/hiring/offer-ready');
    offers = await api('/api/hiring/offers');
    render();
  } catch (e) { toast(e.message, true); }
}

function render() {
  $('ready').innerHTML = ready.length ? ready.map((r) => `
    <tr><td><b>${esc(r.fullName)}</b><small class="muted" style="display:block">${esc(r.vacancy ? r.vacancy.title : '')}</small></td>
      <td class="right"><button class="mini" data-id="${r._id}">Prepare offer</button></td></tr>`).join('')
    : '<tr><td class="empty">No candidates are waiting. Record a &ldquo;Recommended&rdquo; interview result first.</td></tr>';

  $('rows').innerHTML = offers.length ? offers.map((o) => {
    const [label, cls] = STATUS[o.status];
    const note = o.status === 'rejected' ? o.reviewNote : o.status === 'declined' ? o.declineReason : '';
    let actions = '';
    if (me.role === 'hr_manager' && o.status === 'pending_approval')
      actions = `<button class="mini" data-act="approved" data-id="${o._id}">Approve</button><button class="mini danger" data-act="rejected" data-id="${o._id}">Reject</button>`;
    if (me.role === 'recruiter' && o.status === 'approved') actions = `<button class="mini" data-act="send" data-id="${o._id}">Send to candidate</button>`;
    if (me.role === 'recruiter' && o.status === 'sent') actions = `<button class="mini" data-act="link" data-id="${o._id}">Copy offer link</button>`;
    if (me.role === 'hr_manager' && o.status === 'accepted') actions = `<button class="mini" data-act="convert" data-id="${o._id}">Convert to employee</button>`;
    return `<tr>
      <td><b>${esc(o.application ? o.application.fullName : '-')}</b><small class="muted" style="display:block">${esc(o.jobTitle)} &middot; ${esc(o.department)}</small></td>
      <td>${ugx(o.salary)}</td><td>${fmtDate(o.startDate)}</td>
      <td><span class="badge ${cls}">${label}</span>${note ? `<small class="muted" style="display:block">${esc(note)}</small>` : ''}
        ${o.status === 'sent' ? `<small class="muted" style="display:block">Answer by ${fmtDate(o.expiresOn)}</small>` : ''}</td>
      <td class="right">${actions}</td></tr>`;
  }).join('') : '<tr><td colspan="5" class="empty">No offers yet.</td></tr>';
}

async function create(ev) {
  ev.preventDefault();
  try {
    await api('/api/hiring/offers', { method: 'POST', body: {
      application: target._id, salary: $('fSalary').value, startDate: $('fStart').value, expiresOn: $('fExp').value, notes: $('fNotes').value } });
    $('modal').classList.remove('open'); toast('Offer sent to HR for approval'); load();
  } catch (e) { $('formError').textContent = e.message; $('formError').style.display = 'block'; }
}

async function rowClick(ev) {
  const b = ev.target.closest('button'); if (!b) return;
  const id = b.dataset.id, act = b.dataset.act, offer = offers.find((o) => o._id === id);
  try {
    if (act === 'link') {
      const link = location.origin + '/offer.html?token=' + offer.token;
      try { await navigator.clipboard.writeText(link); toast('Offer link copied. Send it to the candidate.'); }
      catch { prompt('Copy this link and send it to the candidate:', link); }
      return;
    }
    if (act === 'approved' || act === 'rejected') {
      let note = '';
      if (act === 'rejected') { note = prompt('Reason for rejecting this offer:'); if (!note) return; }
      await api('/api/hiring/offers/' + id + '/decision', { method: 'PUT', body: { decision: act, note } });
      toast('Offer ' + act);
    }
    if (act === 'send') {
      await api('/api/hiring/offers/' + id + '/send', { method: 'PUT' });
      toast('Offer is ready. Click "Copy offer link" and send it to the candidate.');
    }
    if (act === 'convert') {
      if (!confirm('Convert this candidate into an employee?')) return;
      await api('/api/hiring/offers/' + id + '/convert', { method: 'POST' });
      location.href = '/onboarding.html';
      return;
    }
    load();
  } catch (e) { toast(e.message, true); }
}
