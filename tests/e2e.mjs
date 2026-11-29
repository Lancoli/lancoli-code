#!/usr/bin/env node
// Critical path, end to end (milestone N3 "e2e"): home loads → English and back → project filter →
// a station of the map opens its bubble → contact points to ../Lancoli/contact.html.
// Served by a tiny http server from the portfolio folder, with the production CSP (docker/nginx.conf),
// so a CSP violation or a console error fails the run. Usage: node tests/e2e.mjs (exit 0 = pass).
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { join, extname, dirname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { chromium } = createRequire(join(ROOT, 'Hal', 'package.json'))('playwright-core');
// keep in sync with the /LancoliCode/ location of docker/nginx.conf
const CSP = "default-src 'self'; script-src 'self' 'sha256-KqW8aWZv0xboOwzfAx4e0QFd+rwkMJjELkYIUe4uliA='; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://golfpmklnmysnhholbgm.supabase.co; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

const server = createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = normalize(join(ROOT, p));
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Content-Security-Policy': CSP }).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/LancoliCode/`;

let step = '';
const problems = [];
const browser = await chromium.launch({ channel: 'msedge' });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
  const ok = (c, msg) => { if (!c) throw new Error(msg); };

  step = 'home loads';
  await page.goto(base, { waitUntil: 'networkidle' });
  ok((await page.title()).includes('Lancoli Code'), 'title');
  await page.waitForSelector('#filters-bar .chip');

  step = 'language switch';
  await page.click('#lang-switch');
  await page.waitForFunction(() => document.documentElement.lang === 'en');
  await page.click('#lang-switch');
  await page.waitForFunction(() => document.documentElement.lang === 'fr');

  step = 'project filter';
  const all = await page.locator('#journal li.entry').count();
  const chip = page.locator('#filters-bar .chip[data-id]:not([data-id=""])').first();
  const id = await chip.getAttribute('data-id');
  await chip.click();
  ok(await chip.getAttribute('aria-pressed') === 'true', 'chip not pressed');
  const names = await page.locator('#journal li.entry .entry-proj').allTextContents();
  ok(names.length > 0 && names.length <= all && new Set(names).size === 1, `filter ${id}: ${names.length}/${all}`);

  step = 'map station bubble';
  await page.locator('.map-station').first().focus();
  await page.waitForSelector('#station-bubble:not([hidden]) .bubble-head');

  step = 'contact link';
  const href = await page.locator('nav a[data-i18n="nav.contact"], a[data-i18n="nav.contact"]').first().getAttribute('href');
  ok(href === '../Lancoli/contact.html', `contact → ${href}`);

  step = 'console clean';
  ok(!problems.length, problems.slice(0, 3).join(' | '));
  console.log('✓ parcours critique : accueil, langue, filtre, carte, contact (CSP active, console propre)');
} catch (e) {
  console.log(`✗ ${step} : ${e.message.split('\n')[0]}`);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
