const $ = (id) => document.getElementById(id);
const LABELS = { available: 'Available', assigned: 'Assigned', maintenance: 'Maintenance', retired: 'Retired' };
const CLASSES = { available: 'ok', assigned: 'role', maintenance: 'warn', retired: 'off' };
let me, assets = [], employees = [], selectedAsset = null;

(async function () {
  me = await initLayout('Assets', (u) => u.role === 'employee' ? 'Assets assigned to you' : 'Inventory, assignments and returns');
  if (!['asset_officer', 'employee'].includes(me.role)) return (location.href = '/dashboard.html');
  const canManage = me.role === 'asset_officer';
  $('addBtn').style.display = canManage ? '' : 'none';
  if (canManage) {
    $('addBtn').addEventListener('click', () => { $('assetForm').reset(); $('assetError').style.display = 'none'; $('assetModal').classList.add('open'); });
    $('assetForm').addEventListener('submit', addAsset);
    $('cancelAsset').addEventListener('click', () => $('assetModal').classList.remove('open'));
    $('assignForm').addEventListener('submit', assignAsset);
    $('cancelAssign').addEventListener('click', () => $('assignModal').classList.remove('open'));
    $('rows').addEventListener('click', action);
    await loadEmployees();
  }
  $('statusFilter').addEventListener('change', render);
  await load();
})();

async function loadEmployees() {
  try {
    employees = await api('/api/assets/employees');
    $('assignee').innerHTML = '<option value="">Choose employee</option>' +
      employees.map((e) => `<option value="${e._id}">${esc(e.legalName)} (${esc(e.employeeNumber)})</option>`).join('');
  } catch (e) { toast(e.message, true); }
}

async function load() {
  try { assets = await api('/api/assets'); render(); }
  catch (e) { toast(e.message, true); }
}

function render() {
  const status = $('statusFilter').value;
  const rows = assets.filter((asset) => !status || asset.status === status);
  $('count').textContent = rows.length + (rows.length === 1 ? ' asset' : ' assets');
  $('rows').innerHTML = rows.length ? rows.map((asset) => `<tr>
    <td><b>${esc(asset.assetTag)}</b><small class="muted" style="display:block">${esc(asset.name)}</small></td>
    <td>${esc(asset.category)}</td><td>${esc(asset.serialNumber || '-')}</td>
    <td>${esc(asset.assignedTo ? asset.assignedTo.legalName : '-')}</td>
    <td><span class="badge ${CLASSES[asset.status] || 'off'}">${esc(LABELS[asset.status] || asset.status)}</span></td>
    <td class="right">${me.role === 'asset_officer' ? asset.status === 'available'
      ? `<button class="mini" data-action="assign" data-id="${asset._id}">Assign</button>
         <button class="mini" data-action="maintenance" data-id="${asset._id}">Maintenance</button>
         <button class="mini danger" data-action="retired" data-id="${asset._id}">Retire</button>`
      : asset.status === 'assigned'
        ? `<button class="mini" data-action="return" data-id="${asset._id}">Record return</button>` : '-' : '-'}</td>
  </tr>`).join('') : '<tr><td colspan="6" class="empty">No assets found.</td></tr>';
}

async function addAsset(ev) {
  ev.preventDefault();
  $('saveAsset').disabled = true;
  try {
    await api('/api/assets', { method: 'POST', body: {
      assetTag: $('tag').value, name: $('name').value, category: $('category').value,
      serialNumber: $('serial').value, notes: $('notes').value
    } });
    $('assetModal').classList.remove('open');
    toast('Asset added');
    await load();
  } catch (e) { $('assetError').textContent = e.message; $('assetError').style.display = 'block'; }
  finally { $('saveAsset').disabled = false; }
}

function action(ev) {
  const button = ev.target.closest('button');
  if (!button) return;
  selectedAsset = assets.find((asset) => asset._id === button.dataset.id);
  if (button.dataset.action === 'assign') {
    $('assignForm').reset(); $('assignError').style.display = 'none'; $('assignModal').classList.add('open');
  } else if (button.dataset.action === 'return') {
    updateAsset('/api/assets/' + selectedAsset._id + '/return', {}, 'Asset returned');
  } else {
    updateAsset('/api/assets/' + selectedAsset._id + '/status', { status: button.dataset.action }, 'Asset status updated');
  }
}

async function assignAsset(ev) {
  ev.preventDefault();
  $('saveAssign').disabled = true;
  try {
    await api('/api/assets/' + selectedAsset._id + '/assign', { method: 'PUT', body: { employee: $('assignee').value } });
    $('assignModal').classList.remove('open');
    toast('Asset assigned');
    await load();
  } catch (e) { $('assignError').textContent = e.message; $('assignError').style.display = 'block'; }
  finally { $('saveAssign').disabled = false; }
}

async function updateAsset(url, body, message) {
  try {
    await api(url, { method: 'PUT', body });
    toast(message);
    await load();
  } catch (e) { toast(e.message, true); }
}
