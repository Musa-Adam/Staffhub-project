// login.js - sends email + password to the server
if (localStorage.getItem('token')) location.href = '/dashboard.html';

const form = document.getElementById('loginForm');
const errorBox = document.getElementById('error');
const btn = document.getElementById('btn');
const btnLabel = document.getElementById('btnLabel');
const password = document.getElementById('password');
const passwordToggle = document.getElementById('passwordToggle');

passwordToggle.addEventListener('click', () => {
  const isVisible = password.type === 'text';
  password.type = isVisible ? 'password' : 'text';
  passwordToggle.setAttribute('aria-pressed', String(!isVisible));
  passwordToggle.setAttribute('aria-label', isVisible ? 'Show password' : 'Hide password');
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  errorBox.style.display = 'none';
  btn.disabled = true;
  btnLabel.textContent = 'Signing in...';

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: document.getElementById('email').value,
        password: document.getElementById('password').value
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message);

    localStorage.setItem('token', data.token);   // keep the "key" in the browser
    location.href = '/dashboard.html';
  } catch (err) {
    errorBox.textContent = err.message || 'Something went wrong.';
    errorBox.style.display = 'block';
    btn.disabled = false;
    btnLabel.textContent = 'Sign in';
  }
});
