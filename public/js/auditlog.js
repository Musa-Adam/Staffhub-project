// auditlog.js - history of important actions (Admin and HR)
(async function () {
  const me = await initLayout('Audit Log', 'The latest 200 important actions in StaffHub');
  if (!['admin', 'hr_manager'].includes(me.role)) return (location.href = '/dashboard.html');
  try {
    const logs = await api('/api/audit');
    document.getElementById('rows').innerHTML = logs.length ? logs.map((l) => `
      <tr><td>${new Date(l.createdAt).toLocaleString('en-GB', { timeZone: 'Africa/Kampala', dateStyle: 'medium', timeStyle: 'short' })}</td>
        <td>${esc(l.actorName || '-')}</td><td><b>${esc(l.action)}</b></td>
        <td>${esc(l.target || '-')}</td><td class="muted">${esc(l.details || '')}</td></tr>`).join('')
      : '<tr><td colspan="5" class="empty">Nothing recorded yet.</td></tr>';
  } catch (e) { toast(e.message, true); }
})();
