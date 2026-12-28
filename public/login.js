'use strict';
(() => {
  const $ = (s) => document.querySelector(s);
  let mode = 'login', signupOpen = false;

  const show = () => {
    const reg = mode === 'register';
    $('#nameRow').hidden = !reg;
    $('#sub').textContent = reg ? 'Create your account' : 'Sign in to your measurements';
    $('#go').textContent = reg ? 'Create account' : 'Sign in';
    $('#password').autocomplete = reg ? 'new-password' : 'current-password';
    $('#switchRow').hidden = !signupOpen;
    $('#switchText').textContent = reg ? 'Already have an account?' : 'New here?';
    $('#switch').textContent = reg ? 'Sign in' : 'Create an account';
    $('#err').classList.remove('on');
  };
  const fail = (msg) => { const e = $('#err'); e.textContent = msg; e.classList.add('on'); };

  fetch('/api/auth/config', { credentials: 'include' })
    .then((r) => r.json())
    .then((c) => { signupOpen = !!c.signupOpen; show(); })
    .catch(() => {});

  $('#switch').addEventListener('click', () => { mode = mode === 'login' ? 'register' : 'login'; show(); });

  $('#form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#email').value.trim(), password = $('#password').value;
    if (!email || !password) return fail('Enter your email and password');
    if (mode === 'register' && password.length < 8) return fail('Password must be at least 8 characters');
    const btn = $('#go'); btn.disabled = true;
    try {
      const body = mode === 'register' ? { name: $('#name').value.trim(), email, password } : { email, password };
      const res = await fetch(`/api/auth/${mode}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        const d = Array.isArray(j.details) && j.details[0] ? j.details[0].message : '';
        return fail(d || j.error || 'Something went wrong — try again');
      }
      location.href = '/';
    } catch (err) {
      fail('Can’t reach the server — check your connection');
    } finally {
      btn.disabled = false;
    }
  });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
})();
