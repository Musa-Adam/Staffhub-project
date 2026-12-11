const $ = (id) => document.getElementById(id);
const OWNER = { hr_manager: 'HR', line_manager: 'Manager', asset_officer: 'Asset Officer', payroll_officer: 'Payroll', employee: 'Employee' };
let me, records = [];

(async function () {
  me = await initLayout('Offboarding', 'Employee exit workflows and assigned clearance tasks');
  if (!['hr_manager', 'line_manager', 'asset_officer', 'payroll_officer', 'employee'].includes(me.role)) return (location.href = '/dashboard.html');
  if (me.role === 'hr_manager') {
    $('startPanel').style.display = '';
    $('startBtn').addEventListener('click', openForm);
  }
  $('cancel').addEventListener('click', () => $('modal').classList.remove('open'));
  $('offForm').addEventListener('submit', submit);
  $('list').addEventListener('change', toggleTask);
  $('list').addEventListener('click', finalize);
  if (me.role === 'hr_manager') await loadEmployees();
  await load();
})();

async function loadEmployees() {
  try {
    const employees = await api('/api/employees');
    const active = employees.filter((e) => e.status === 'active');
    $('fEmployee').innerHTML = '<option value="">Choose an employee</option>' +
      active.map((e) => `<option value="${e._id}">${esc(e.legalName)} (${esc(e.employeeNumber)}) - ${esc(e.department)}</option>`).join('');
  } catch (e) { toast(e.message, true); }
}

async function load() {
  try {
    records = await api('/api/offboarding');
    records.sort((a, b) => Number(a.status === 'completed') - Number(b.status === 'completed'));
    $('list').innerHTML = records.length ? records.map(card).join('')
      : '<section class="panel"><p class="muted">There are no offboarding checklists assigned to you.</p></section>';
  } catch (e) { toast(e.message, true); }
}

function card(record) {
  const employee = record.employee;
  const done = record.tasks.filter((task) => task.done).length;
  const total = record.tasks.length;
  const percent = total ? Math.round((done / total) * 100) : 100;
  return `<section class="panel">
    <div class="card-head">
      <div class="who"><div class="avatar">${esc(employee.legalName[0].toUpperCase())}</div>
        <div><b>${esc(employee.legalName)}</b><small>${esc(employee.employeeNumber)} &middot; ${esc(employee.jobTitle)} &middot; ${esc(employee.department)}</small></div>
      </div>
      <span class="badge ${record.status === 'completed' ? 'ok' : 'warn'}">${record.status === 'completed' ? 'Completed' : done + ' of ' + total + ' tasks done'}</span>
    </div>
    <div class="kvgrid">
      <div class="kv"><span>Last working day</span><b>${fmtDate(record.lastWorkingDay)}</b></div>
      <div class="kv"><span>Employee status</span><b>${esc(employee.status)}</b></div>
      ${record.reason ? `<div class="kv"><span>Reason</span><b>${esc(record.reason)}</b></div>` : ''}
    </div>
    <div class="progress"><i style="width:${percent}%"></i></div>
    ${record.tasks.map((task) => `<div class="task ${task.done ? 'done' : ''}">
      <input type="checkbox" id="task-${task._id}" data-record="${record._id}" data-task="${task._id}"
        ${task.done ? 'checked' : ''} ${task.canComplete ? '' : 'disabled'}>
      <label for="task-${task._id}">${esc(task.title)}</label>
      <span class="badge role">${esc(OWNER[task.owner] || task.owner)}</span>
    </div>`).join('')}
    ${me.role === 'hr_manager' && record.status === 'in_progress' && done === total
      ? `<div class="actions"><button class="mini" data-finalize="${record._id}">Finalize exit</button></div>` : ''}
  </section>`;
}

function openForm() {
  $('offForm').reset();
  $('formError').style.display = 'none';
  $('modal').classList.add('open');
}

async function submit(ev) {
  ev.preventDefault();
  $('save').disabled = true;
  try {
    await api('/api/offboarding', { method: 'POST', body: {
      employee: $('fEmployee').value, lastWorkingDay: $('fLastDay').value, reason: $('fReason').value
    } });
    $('modal').classList.remove('open');
    toast('Offboarding checklist created');
    await load();
  } catch (e) {
    $('formError').textContent = e.message;
    $('formError').style.display = 'block';
  } finally { $('save').disabled = false; }
}

async function toggleTask(ev) {
  const checkbox = ev.target;
  if (!checkbox.dataset.task) return;
  try {
    await api('/api/offboarding/' + checkbox.dataset.record + '/tasks/' + checkbox.dataset.task, {
      method: 'PUT', body: { done: checkbox.checked }
    });
    await load();
  } catch (e) {
    toast(e.message, true);
    await load();
  }
}

async function finalize(ev) {
  const button = ev.target.closest('button[data-finalize]');
  if (!button) return;
  if (!confirm('Finalize this employee exit? The employee account will be marked exited.')) return;
  try {
    await api('/api/offboarding/' + button.dataset.finalize + '/complete', { method: 'PUT' });
    toast('Offboarding finalized; employee marked exited');
    await load();
  } catch (e) { toast(e.message, true); }
}
