'use strict';
(() => {
  const $ = (s) => document.querySelector(s);
  const next = new URLSearchParams(location.search).get('next') === '/admin' ? '/admin' : '/';
  let forced = true;
  const fail = (msg) => { const e = $('#err'); e.textContent = msg; e.classList.add('on'); };

  if (next === '/admin') { $('#back').href = '/admin'; $('#out').href = '/logout?to=admin'; }

  fetch('/api/auth/me', { credentials: 'include' })
    .then((r) => (r.ok ? r.json() : Promise.reject(r)))
    .then(({ user }) => {
      forced = !!user.mustChangePassword;
      if (!forced) {
        $('#title').textContent = 'Change password';
        $('#sub').textContent = `Signed in as ${user.email}. Your other devices will need to sign in again.`;
        $('#curWrap').hidden = false; $('#back').hidden = false;
        $('#current').focus();
      } else {
        $('#sub').textContent = `Hi${user.name ? ' ' + user.name.split(' ')[0] : ''}. Your admin gave you a temporary password. Pick one only you know before you start measuring.`;
        $('#password').focus();
      }
    })
    .catch(() => { location.href = '/login'; });

  document.querySelectorAll('[data-show]').forEach((b) => b.addEventListener('click', () => {
    const i = document.getElementById(b.dataset.show), show = i.type === 'password';
    i.type = show ? 'text' : 'password'; b.textContent = show ? 'Hide' : 'Show';
  }));
  $('#password').addEventListener('input', () => $('#len').classList.toggle('ok', $('#password').value.length >= 8));

  $('#form').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#err').classList.remove('on');
    const password = $('#password').value, current = $('#current').value;
    if (!forced && !current) return fail('Enter your current password.');
    if (password.length < 8) return fail('Your new password needs at least 8 characters.');
    if (password !== $('#confirm').value) return fail('The two new passwords don’t match. Type them again.');
    const btn = $('#go'); btn.disabled = true; btn.textContent = 'Saving…';
    try {
      const res = await fetch('/api/auth/password', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(forced ? { password } : { current, password }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        const d = Array.isArray(j.details) && j.details[0] ? j.details[0].message : '';
        return fail(d || j.error || 'Your password wasn’t saved. Try again.');
      }
      location.replace(next);
    } catch {
      fail('Can’t reach Room Measure. Check your connection and try again.');
    } finally {
      btn.disabled = false; btn.textContent = 'Save password';
    }
  });
})();
