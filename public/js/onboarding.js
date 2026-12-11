// onboarding.js - checklists. You can only tick the tasks that belong to your role.
const $ = (id) => document.getElementById(id);
const OWNER = { hr_manager: 'HR', line_manager: 'Manager', employee: 'New employee', asset_officer: 'Asset Officer' };

(async function () {
  const me = await initLayout('Onboarding', (u) => (u.role === 'employee' ? 'Your first-days checklist' : 'Checklists for new employees'));
  if (!['hr_manager', 'line_manager', 'asset_officer', 'employee'].includes(me.role)) return (location.href = '/dashboard.html');
  $('list').addEventListener('change', toggle);
  load();
})();

async function load() {
  try {
    const list = await api('/api/onboarding');
    list.sort((a, b) => Number(a.tasks.every((t) => t.done)) - Number(b.tasks.every((t) => t.done)));
    $('list').innerHTML = list.length ? list.map(card).join('')
      : '<section class="panel"><p class="muted">No onboarding checklists to show yet. They appear after HR converts an accepted offer into an employee.</p></section>';
  } catch (e) { toast(e.message, true); }
}

function card(o) {
  const done = o.tasks.filter((t) => t.done).length, total = o.tasks.length;
  const e = o.employee;
  return `<section class="panel">
    <div class="card-head">
      <div class="who"><div class="avatar">${esc(e.legalName[0].toUpperCase())}</div>
        <div><b>${esc(e.legalName)}</b><small>${esc(e.jobTitle)} &middot; ${esc(e.department)} &middot; starts ${fmtDate(e.startDate)}</small></div></div>
      <span class="badge ${done === total ? 'ok' : 'warn'}">${done === total ? 'Complete' : done + ' of ' + total + ' done'}</span>
    </div>
    <div class="progress"><i style="width:${Math.round((done / total) * 100)}%"></i></div>
    ${o.tasks.map((t) => `
      <div class="task ${t.done ? 'done' : ''}">
        <input type="checkbox" id="t${t._id}" data-oid="${o._id}" data-tid="${t._id}" ${t.done ? 'checked' : ''} ${t.canComplete ? '' : 'disabled'}>
        <label for="t${t._id}">${esc(t.title)}</label>
        <span class="badge role">${OWNER[t.owner]}</span>
      </div>`).join('')}
  </section>`;
}

async function toggle(ev) {
  const box = ev.target;
  if (!box.dataset.tid) return;
  try {
    await api('/api/onboarding/' + box.dataset.oid + '/tasks/' + box.dataset.tid, { method: 'PUT', body: { done: box.checked } });
    load();
  } catch (e) { toast(e.message, true); load(); }
}
