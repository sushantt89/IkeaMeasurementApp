'use strict';
/* Lets the app be installed on a phone's home screen and open without signal.
   Kept apart from app.js so the measuring app itself stays exactly as it is. */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
