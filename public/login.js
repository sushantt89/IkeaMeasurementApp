'use strict';
(() => {
  const $ = (s) => document.querySelector(s);
  const fail = (msg) => { const e = $('#err'); e.textContent = msg; e.classList.add('on'); };

  $('#showPw').addEventListener('click', () => {
    const p = $('#password'), show = p.type === 'password';
    p.type = show ? 'text' : 'password';
    $('#showPw').textContent = show ? 'Hide' : 'Show';
    $('#showPw').setAttribute('aria-pressed', String(show));
  });

  $('#form').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#err').classList.remove('on');
    const email = $('#email').value.trim(), password = $('#password').value;
    if (!email || !password) return fail('Enter your email and password.');
    const btn = $('#go'); btn.disabled = true; btn.textContent = 'Signing in…';
    try {
      const res = await fetch('/api/auth/login', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        const d = Array.isArray(j.details) && j.details[0] ? j.details[0].message : '';
        return fail(d || j.error || 'Sign-in didn’t work. Try again.');
      }
      location.href = '/';
    } catch {
      fail('Can’t reach Room Measure. Check your connection and try again.');
    } finally {
      btn.disabled = false; btn.textContent = 'Sign in';
    }
  });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
})();
