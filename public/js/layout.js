// layout.js - shared by EVERY page: sidebar, top bar, and the api() helper

// [label, page]  (null = page not built yet)
const MENUS = {
  admin:           [['Dashboard', '/dashboard.html'], ['Users', '/users.html'], ['Audit Log', '/auditlog.html'], ['Settings', '/settings.html']],
  hr_manager:      [['Dashboard', '/dashboard.html'], ['Employees', '/employees.html'], ['Requisitions', '/requisitions.html'], ['Offers', '/offers.html'], ['Onboarding', '/onboarding.html'], ['Leave', '/leave.html'], ['Offboarding', '/offboarding.html'], ['Attendance', '/attendance.html'], ['Payroll', '/payroll.html'], ['Audit Log', '/auditlog.html'], ['My Profile', '/profile.html'], ['Settings', '/settings.html']],
  recruiter:       [['Dashboard', '/dashboard.html'], ['Vacancies', '/vacancies.html'], ['Applications', '/applications.html'], ['Interviews', '/interviews.html'], ['Offers', '/offers.html'], ['My Profile', '/profile.html'], ['Settings', '/settings.html']],
  line_manager:    [['Dashboard', '/dashboard.html'], ['My Team', '/employees.html'], ['Position Requests', '/requisitions.html'], ['Onboarding', '/onboarding.html'], ['Leave approvals', '/leave.html'], ['Offboarding', '/offboarding.html'], ['Attendance', '/attendance.html'], ['Performance', '/performance.html'], ['My Profile', '/profile.html'], ['Settings', '/settings.html']],
  payroll_officer: [['Dashboard', '/dashboard.html'], ['Employees', '/employees.html'], ['Offboarding', '/offboarding.html'], ['Payroll', '/payroll.html'], ['My Profile', '/profile.html'], ['Settings', '/settings.html']],
  asset_officer:   [['Dashboard', '/dashboard.html'], ['Onboarding', '/onboarding.html'], ['Offboarding', '/offboarding.html'], ['Assets', '/assets.html'], ['My Profile', '/profile.html'], ['Settings', '/settings.html']],
  employee:        [['Dashboard', '/dashboard.html'], ['My Profile', '/profile.html'], ['Onboarding', '/onboarding.html'], ['My Leave', '/leave.html'], ['Offboarding', '/offboarding.html'], ['Attendance', '/attendance.html'], ['My Payslips', '/payroll.html'], ['My Assets', '/assets.html'], ['Settings', '/settings.html']]
};

const token = localStorage.getItem('token');
if (!token) location.href = '/login.html';

function signOut() {
  localStorage.removeItem('token');
  location.href = '/login.html';
}

// Talk to the server. Adds the token automatically.
async function api(url, options = {}) {
  const res = await fetch(url, {
    method: options.method || 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  if (res.status === 401) { signOut(); throw new Error('Please sign in again.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Something went wrong.');
  return data;
}

// Protects text from breaking the page (security)
function esc(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Small pop-up message
function toast(message, isError) {
  const t = document.createElement('div');
  t.className = 'toast' + (isError ? ' bad' : '');
  t.textContent = message;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

// Builds the sidebar + top bar and returns the signed-in user
async function initLayout(title, subtitle) {
  const user = await api('/api/auth/me');

  document.getElementById('sidebar').innerHTML = `
    <div class="logo"><span class="logo-mark">S</span> StaffHub</div>
    <ul class="menu">
      ${(MENUS[user.role] || MENUS.employee).map(([label, href]) =>
        href
          ? `<li><a href="${href}" class="${href === location.pathname ? 'active' : ''}">${label}</a></li>`
          : `<li><a href="#" class="soon" title="Coming soon">${label}</a></li>`).join('')}
    </ul>
    <button class="logout" id="logout">Sign out</button>`;
  document.getElementById('logout').addEventListener('click', signOut);

  document.getElementById('topbar').innerHTML = `
    <div><h1>${esc(typeof title === 'function' ? title(user) : title)}</h1><div class="date">${esc(typeof subtitle === 'function' ? subtitle(user) : subtitle)}</div></div>
    <div class="user-chip">
      <div class="avatar">${esc(user.name[0].toUpperCase())}</div>
      <div><b>${esc(user.name)}</b><small>${esc(user.role.replace('_', ' '))}</small></div>
    </div>`;
  return user;
}

// Money in UGX and dates in Kampala time
function ugx(n) { return 'UGX ' + Number(n || 0).toLocaleString('en-US'); }
function fmtDate(d) {
  return d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Kampala' }) : '-';
}
