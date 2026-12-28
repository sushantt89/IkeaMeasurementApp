'use strict';
/* Small extras kept apart from app.js so the measuring app itself stays as it is:
   - install to home screen / open without signal (service worker) */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
