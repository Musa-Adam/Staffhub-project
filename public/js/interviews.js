// interviews.js - Recruiter arranges interviews and records results. HR can only look.
const $ = (id) => document.getElementById(id);
const MODES = { in_person: 'In person', phone: 'Phone call', video: 'Video call' };
let canEdit = false, short = [], ivs = [], target = null, resultFor = null;
const when = (d) => new Date(d).toLocaleString('en-GB', { timeZone: 'Africa/Kampala', dateStyle: 'medium', timeStyle: 'short' });

(async function () {
  const me = await initLayout('Interviews', 'Arrange interviews and record the results');
  if (!['recruiter', 'hr_manager'].includes(me.role)) return (location.href = '/dashboard.html');
  canEdit = me.role === 'recruiter';
  if (!canEdit) $('shortPanel').style.display = 'none';

  $('short').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    target = short.find((s) => s._id === b.dataset.id);
    $('schedTitle').textContent = 'Interview: ' + target.fullName;
    $('schedForm').reset(); $('schedError').style.display = 'none';
    $('sWhen').min = new Date().toLocaleString('sv-SE', { timeZone: 'Africa/Kampala' }).slice(0, 16).replace(' ', 'T');
    $('schedModal').classList.add('open');
  });
  $('schedCancel').addEventListener('click', () => $('schedModal').classList.remove('open'));
  $('resCancel').addEventListener('click', () => $('resModal').classList.remove('open'));
  $('schedForm').addEventListener('submit', schedule);
  $('resForm').addEventListener('submit', saveResult);
  $('rows').addEventListener('click', rowClick);
  load();
})();

async function load() {
  try {
    if (canEdit) short = await api('/api/hiring/shortlisted');
    ivs = await api('/api/hiring/interviews');
    render();
  } catch (e) { toast(e.message, true); }
}

function render() {
  $('short').innerHTML = short.length ? short.map((s) => `
    <tr><td><b>${esc(s.fullName)}</b><small class="muted" style="display:block">${esc(s.email)}</small></td>
      <td>${esc(s.vacancy ? s.vacancy.title : '-')}</td>
      <td class="right"><button class="mini" data-id="${s._id}">Schedule interview</button></td></tr>`).join('')
    : '<tr><td class="empty">No shortlisted candidates waiting. Shortlist people on the Applications page.</td></tr>';

  $('rows').innerHTML = ivs.length ? ivs.map((i) => {
    const a = i.application || {};
    const st = { scheduled: ['warn', 'Scheduled'], completed: ['ok', 'Completed'], cancelled: ['off', 'Cancelled'] }[i.status];
    const res = i.result === 'recommended' ? '<span class="badge ok">Recommended</span>' : i.result === 'not_recommended' ? '<span class="badge bad">Not recommended</span>' : '';
    return `<tr>
      <td><b>${esc(a.fullName || '-')}</b><small class="muted" style="display:block">${esc(a.vacancy ? a.vacancy.title : '')}</small></td>
      <td>${when(i.scheduledAt)}</td>
      <td>${MODES[i.mode]}<small class="muted" style="display:block">${esc(i.location || '')}</small></td>
      <td><span class="badge ${st[0]}">${st[1]}</span> ${res}${i.feedback ? `<small class="muted" style="display:block">${esc(i.feedback)}</small>` : ''}</td>
      <td class="right">${canEdit && i.status === 'scheduled'
        ? `<button class="mini" data-act="result" data-id="${i._id}">Record result</button>
           <button class="mini danger" data-act="cancel" data-id="${i._id}">Cancel</button>` : ''}</td></tr>`;
  }).join('') : '<tr><td colspan="5" class="empty">No interviews yet.</td></tr>';
}

async function schedule(ev) {
  ev.preventDefault();
  try {
    await api('/api/hiring/interviews', { method: 'POST', body: {
      application: target._id, scheduledAt: $('sWhen').value, mode: $('sMode').value, location: $('sLoc').value, interviewers: $('sWho').value } });
    $('schedModal').classList.remove('open'); toast('Interview scheduled'); load();
  } catch (e) { $('schedError').textContent = e.message; $('schedError').style.display = 'block'; }
}

async function rowClick(ev) {
  const b = ev.target.closest('button'); if (!b) return;
  if (b.dataset.act === 'result') {
    resultFor = ivs.find((i) => i._id === b.dataset.id);
    $('resTitle').textContent = 'Result: ' + resultFor.application.fullName;
    $('resForm').reset(); $('resError').style.display = 'none';
    return $('resModal').classList.add('open');
  }
  if (!confirm('Cancel this interview?')) return;
  try { await api('/api/hiring/interviews/' + b.dataset.id + '/cancel', { method: 'PUT' }); toast('Interview cancelled'); load(); }
  catch (e) { toast(e.message, true); }
}

async function saveResult(ev) {
  ev.preventDefault();
  try {
    await api('/api/hiring/interviews/' + resultFor._id + '/result', { method: 'PUT', body: { result: $('rResult').value, feedback: $('rFeedback').value } });
    $('resModal').classList.remove('open'); toast('Result saved'); load();
  } catch (e) { $('resError').textContent = e.message; $('resError').style.display = 'block'; }
}
