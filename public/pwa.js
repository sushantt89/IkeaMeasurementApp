'use strict';
/* Small extras kept apart from app.js so the measuring app itself stays as it is:
   - install to home screen / open without signal (service worker)
   - show the Admin button to admins */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
fetch('/api/auth/me', { credentials: 'include' })
  .then((r) => (r.ok ? r.json() : null))
  .then((j) => { const b = document.getElementById('adminBtn'); if (b && j && j.user && j.user.role === 'admin') b.hidden = false; })
  .catch(() => {});
