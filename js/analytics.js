// Audience measurement: the same self-hosted Umami as LancoliStudio (served at /u by nginx, same origin, so
// the CSP stays 'self'). No cookie, nothing stored in the browser, no banner needed; Do Not Track and Global
// Privacy Control are honoured. Nothing is sent while ID is empty: fill it with this site's id in Umami.
(() => {
  const URL_BASE = '/u';
  const ID = '';
  const refused = navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true;
  if (!ID || refused) return;
  const s = document.createElement('script');
  s.defer = true;
  s.src = `${URL_BASE}/script.js`;
  s.dataset.websiteId = ID;
  s.dataset.hostUrl = new URL(URL_BASE, location.href).href.replace(/\/$/, '');
  s.dataset.doNotTrack = 'true';
  document.head.appendChild(s);
})();
