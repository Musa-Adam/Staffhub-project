const $ = (id) => document.getElementById(id);
let me;

(async function () {
  me = await initLayout('Attendance', 'Daily clock-in and attendance records');
  if (!['hr_manager', 'line_manager', 'employee'].includes(me.role)) return (location.href = '/dashboard.html');
  $('clockPanel').style.display = me.role === 'employee' ? '' : 'none';
  $('filter').addEventListener('click', load);
  $('clockIn').addEventListener('click', () => clock('clock-in'));
  $('clockOut').addEventListener('click', () => clock('clock-out'));
  if (me.role === 'employee') await loadToday();
  await load();
})();

function time(value) {
  return value ? new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Kampala' }) : '-';
}

async function loadToday() {
  try {
    const data = await api('/api/attendance/today');
    $('clockDate').textContent = data.workDate;
    $('clockIn').disabled = !!data.record;
    $('clockOut').disabled = !data.record || !!data.record.clockOut;
    $('clockStatus').textContent = !data.record ? 'You have not clocked in today'
      : data.record.clockOut ? 'Workday recorded: ' + time(data.record.clockIn) + ' – ' + time(data.record.clockOut)
        : 'Clocked in at ' + time(data.record.clockIn);
  } catch (e) { toast(e.message, true); }
}

async function clock(action) {
  const note = action === 'clock-out' ? prompt('Optional note for today:') || '' : '';
  try {
    await api('/api/attendance/' + action, { method: 'POST', body: { note } });
    toast(action === 'clock-in' ? 'Clocked in' : 'Clocked out');
    await loadToday();
    await load();
  } catch (e) { toast(e.message, true); }
}

async function load() {
  const params = new URLSearchParams();
  if ($('from').value) params.set('from', $('from').value);
  if ($('to').value) params.set('to', $('to').value);
  try {
    const query = params.toString();
    const rows = await api('/api/attendance' + (query ? '?' + query : ''));
    $('count').textContent = rows.length + (rows.length === 1 ? ' record' : ' records');
    $('rows').innerHTML = rows.length ? rows.map((row) => {
      const minutes = row.clockOut ? Math.max(0, Math.round((new Date(row.clockOut) - new Date(row.clockIn)) / 60000)) : null;
      const hours = minutes === null ? '-' : (minutes / 60).toFixed(2);
      return `<tr>
        <td>${esc(row.employee ? row.employee.legalName : '')}<small class="muted" style="display:block">${esc(row.employee ? row.employee.employeeNumber : '')}</small></td>
        <td>${esc(row.workDate)}</td><td>${time(row.clockIn)}</td><td>${time(row.clockOut)}</td><td>${hours}</td>
      </tr>`;
    }).join('') : '<tr><td colspan="5" class="empty">No attendance records found.</td></tr>';
  } catch (e) { toast(e.message, true); }
}
