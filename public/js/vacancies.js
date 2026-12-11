// vacancies.js - the Recruiter advertises approved positions
const $ = (id) => document.getElementById(id);
let reqs = [], vacs = [], publishing = null, editing = null;

(async function () {
  const me = await initLayout('Vacancies', 'Advertise approved positions and watch the applicants arrive');
  if (me.role !== 'recruiter') return (location.href = '/dashboard.html');

  $('cancel').addEventListener('click', () => $('modal').classList.remove('open'));
  $('vacForm').addEventListener('submit', save);
  $('waiting').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) openForm(reqs.find((r) => r._id === b.dataset.id), null);
  });
  $('rows').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) openForm(null, vacs.find((v) => v._id === b.dataset.id));
  });
  load();
})();

async function load() {
  try {
    reqs = await api('/api/recruitment/requisitions');
    vacs = await api('/api/recruitment/vacancies');
    render();
  } catch (e) { toast(e.message, true); }
}

function render() {
  const waiting = reqs.filter((r) => !r.hasVacancy);
  $('waiting').innerHTML = waiting.length ? waiting.map((r) => `
    <tr><td><b>${esc(r.title)}</b><small class="muted" style="display:block">${esc(r.department)} &middot; ${r.positions} opening(s)</small></td>
      <td class="right"><button class="mini" data-id="${r._id}">Publish vacancy</button></td></tr>`).join('')
    : '<tr><td class="empty">No approved positions are waiting.</td></tr>';

  $('rows').innerHTML = vacs.length ? vacs.map((v) => {
    const badge = v.isOpen ? '<span class="badge ok">Open</span>'
      : `<span class="badge off">${v.status === 'closed' ? 'Closed' : 'Date passed'}</span>`;
    return `<tr>
      <td><b>${esc(v.title)}</b><small class="muted" style="display:block">${esc(v.department)} &middot; ${esc(v.location)}</small></td>
      <td>${fmtDate(v.closingDate)}</td>
      <td>${v.total} <small class="muted">(${v.shortlisted} shortlisted)</small></td>
      <td>${badge}</td>
      <td class="right"><a class="link-btn" href="/applications.html?v=${v._id}">Applications</a>
        <button class="mini" data-id="${v._id}">Edit</button></td></tr>`;
  }).join('') : '<tr><td colspan="5" class="empty">No vacancies yet.</td></tr>';
}

function openForm(req, vac) {
  publishing = req; editing = vac;
  const v = vac || {};
  $('formTitle').textContent = (vac ? 'Edit: ' : 'Publish: ') + (vac ? vac.title : req.title);
  $('fDesc').value = v.description || '';
  $('fReq').value = v.requirements || '';
  $('fLoc').value = v.location || 'Kampala';
  $('fClose').value = v.closingDate ? v.closingDate.slice(0, 10) : '';
  $('fClose').min = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Kampala' });
  $('statusField').style.display = vac ? '' : 'none';
  $('fStatus').value = v.status || 'open';
  $('formError').style.display = 'none';
  $('modal').classList.add('open');
}

async function save(ev) {
  ev.preventDefault();
  const body = { description: $('fDesc').value, requirements: $('fReq').value, location: $('fLoc').value, closingDate: $('fClose').value };
  if (editing) body.status = $('fStatus').value; else body.requisition = publishing._id;

  $('save').disabled = true;
  try {
    await api(editing ? '/api/recruitment/vacancies/' + editing._id : '/api/recruitment/vacancies', { method: editing ? 'PUT' : 'POST', body });
    $('modal').classList.remove('open');
    toast(editing ? 'Vacancy updated' : 'Vacancy published');
    load();
  } catch (e) { $('formError').textContent = e.message; $('formError').style.display = 'block'; }
  $('save').disabled = false;
}
