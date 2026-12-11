const $ = (id) => document.getElementById(id);

(async function () {
  try {
    const user = await initLayout('Settings', 'Manage your account');
    $('name').value = user.name;
    $('nameForm').addEventListener('submit', saveName);
  } catch (e) {
    toast(e.message, true);
  }
})();

async function saveName(ev) {
  ev.preventDefault();
  const button = ev.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const user = await api('/api/auth/me', {
      method: 'PUT',
      body: { name: $('name').value }
    });
    $('name').value = user.name;
    document.querySelector('.user-chip b').textContent = user.name;
    document.querySelector('.user-chip .avatar').textContent = user.name[0].toUpperCase();
    toast('Name updated successfully.');
  } catch (e) {
    toast(e.message, true);
  } finally {
    button.disabled = false;
  }
}
