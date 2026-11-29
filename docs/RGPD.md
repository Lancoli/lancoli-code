# GDPR — personal data

Lancoli Code is a static site: no account, no form, no cookie.

| Data | Where | Why | Kept |
|---|---|---|---|
| Language choice (`lang`) | browser `localStorage`, never sent | remember fr / en | until the visitor clears it |
| Anonymous visit statistics | self-hosted Umami (`js/analytics.js`), same server as the site | know which pages are read | as long as the Umami database |
| "Dire à Claude" feedback | Supabase (`retours/`) | the owner's notes on his own site | only in a browser the owner activated, never for a visitor |
| Server logs (IP, requested address) | nginx | operation and security | server log rotation |

- **Umami**: no cookie, nothing stored in the browser, IP not kept, anonymous session computed server side.
  Do Not Track and Global Privacy Control are honoured: nothing is sent. While the site id in
  `js/analytics.js` is empty, nothing is sent at all.
- **Consent**: no personal data is collected, so no banner (audience measurement exempt under CNIL guidance
  as long as it stays anonymous and is not cross-referenced).
- **Erasure**: nothing to erase on the site side for a visitor; the language choice goes with the site data
  in the browser. Any request: the contact page (`../Lancoli/contact.html`).
- **Third parties**: no script, font or image loaded from another domain (the CSP forbids it).
