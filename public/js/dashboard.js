// dashboard.js
(async function () {
  const today = new Date().toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Kampala'
  });
  const user = await initLayout('Hello, ' + (await api('/api/auth/me')).name.split(' ')[0], today);
  document.getElementById('changePasswordForm').addEventListener('submit', changePassword);
  try {
    const data = await api('/api/dashboard');
    document.getElementById('cards').innerHTML = data.cards.map((c) =>
      `<div class="card"><div class="label">${esc(c.label)}</div><div class="value">${Number(c.value).toLocaleString('en-US')}</div></div>`
    ).join('');
    document.getElementById('summary').textContent = data.summary;
  } catch (e) {
    document.getElementById('summary').textContent = e.message;
  }
})();

async function changePassword(ev) {
  ev.preventDefault();
  const form = ev.currentTarget;
  const currentPassword = document.getElementById('currentPassword').value;
  const newPassword = document.getElementById('newPassword').value;
  const confirmPassword = document.getElementById('confirmPassword').value;
  if (newPassword !== confirmPassword) {
    toast('New passwords do not match.', true);
    return;
  }

  const button = form.querySelector('button[type="submit"], button:not([type])');
  button.disabled = true;
  try {
    const result = await api('/api/auth/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword }
    });
    form.reset();
    toast(result.message);
  } catch (e) {
    toast(e.message, true);
  } finally {
    button.disabled = false;
  }
}
