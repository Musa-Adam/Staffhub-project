// users.js - the Admin "Users" page
const ROLE_NAMES = {
  admin: 'System Admin', hr_manager: 'HR Manager', recruiter: 'Recruiter', line_manager: 'Line Manager',
  payroll_officer: 'Payroll Officer', asset_officer: 'Asset Officer', employee: 'Employee'
};
const $ = (id) => document.getElementById(id);
let users = [];
let editingId = null;   // null = adding a new user
let editingHasProfile = false;

(async function () {
  const me = await initLayout('Users', 'Create accounts and control who can use StaffHub');
  if (me.role !== 'admin') return (location.href = '/dashboard.html');

  // fill the role drop-downs
  const options = Object.entries(ROLE_NAMES).map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  $('fRole').innerHTML = options;
  $('roleFilter').innerHTML += options;
  $('fRole').addEventListener('change', updateStaffProfileFields);

  $('search').addEventListener('input', render);
  $('roleFilter').addEventListener('change', render);
  $('addBtn').addEventListener('click', () => openForm());
  $('cancel').addEventListener('click', closeForm);
  $('userForm').addEventListener('submit', save);
  $('rows').addEventListener('click', rowClick);

  load();
})();

async function load() {
  try { users = await api('/api/users'); render(); }
  catch (e) { toast(e.message, true); }
}

function render() {
  const q = $('search').value.toLowerCase();
  const role = $('roleFilter').value;
  const list = users.filter((u) =>
    (!role || u.role === role) && (u.name.toLowerCase().includes(q) || u.email.includes(q)));

  $('count').textContent = list.length + (list.length === 1 ? ' user' : ' users');
  $('rows').innerHTML = list.length ? list.map((u) => `
    <tr>
      <td><div class="who"><div class="avatar sm">${esc(u.name[0].toUpperCase())}</div>
        <div><b>${esc(u.name)}</b><small>${esc(u.email)}</small></div></div></td>
      <td><span class="badge role">${ROLE_NAMES[u.role]}</span></td>
      <td><span class="badge ${u.active ? 'ok' : 'off'}">${u.active ? 'Active' : 'Deactivated'}</span></td>
      <td class="right">
        <button class="mini" data-act="edit" data-id="${u._id}">Edit</button>
        <button class="mini ${u.active ? 'danger' : ''}" data-act="toggle" data-id="${u._id}">${u.active ? 'Deactivate' : 'Activate'}</button>
      </td>
    </tr>`).join('') : '<tr><td colspan="4" class="empty">No users found.</td></tr>';
}

async function rowClick(e) {
  const btn = e.target.closest('button');
  if (!btn) return;
  const user = users.find((u) => u._id === btn.dataset.id);
  if (btn.dataset.act === 'edit') return openForm(user);

  if (!confirm((user.active ? 'Deactivate ' : 'Activate ') + user.name + '?')) return;
  try {
    await api('/api/users/' + user._id, { method: 'PUT', body: { active: !user.active } });
    toast('Account ' + (user.active ? 'deactivated' : 'activated'));
    load();
  } catch (err) { toast(err.message, true); }
}

function openForm(user) {
  editingId = user ? user._id : null;
  editingHasProfile = !!(user && user.hasEmployeeProfile);
  $('modalTitle').textContent = user ? 'Edit user' : 'Add new user';
  $('fName').value = user ? user.name : '';
  $('fEmail').value = user ? user.email : '';
  $('fRole').value = user ? user.role : 'employee';
  $('fPass').value = '';
  $('fPass').required = !user;
  $('passLabel').textContent = user ? 'New password (leave empty to keep the old one)' : 'Password';
  $('fDepartment').value = '';
  $('fJobTitle').value = '';
  const today = new Date();
  $('fStartDate').value = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
  updateStaffProfileFields();
  $('formError').style.display = 'none';
  $('modal').classList.add('open');
  $('fName').focus();
}

function updateStaffProfileFields() {
  const needsProfile = !editingHasProfile && ['hr_manager', 'line_manager', 'employee'].includes($('fRole').value);
  $('staffProfileFields').style.display = needsProfile ? '' : 'none';
  $('fDepartment').required = needsProfile;
  $('fJobTitle').required = needsProfile;
  $('fStartDate').required = needsProfile;
}

function closeForm() { $('modal').classList.remove('open'); }

async function save(e) {
  e.preventDefault();
  const body = { name: $('fName').value, email: $('fEmail').value, role: $('fRole').value };
  if ($('fPass').value) body.password = $('fPass').value;
  if (!editingHasProfile && ['hr_manager', 'line_manager', 'employee'].includes(body.role)) {
    body.department = $('fDepartment').value;
    body.jobTitle = $('fJobTitle').value;
    body.startDate = $('fStartDate').value;
  }

  $('save').disabled = true;
  try {
    await api(editingId ? '/api/users/' + editingId : '/api/users', { method: editingId ? 'PUT' : 'POST', body });
    closeForm();
    toast(body.department ? 'User and linked staff profile saved' : (editingId ? 'User updated' : 'User created'));
    load();
  } catch (err) {
    $('formError').textContent = err.message;
    $('formError').style.display = 'block';
  }
  $('save').disabled = false;
}
