#!/usr/bin/env node
// Lancoli Code: 404 page links, robots/sitemap coherence, valid JSON files (data/, i18n/, jalons.json), absolute links.
// No browser. Usage: node tests/pages.mjs (exit 0 = pass).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf-8');
let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log(`✓ ${name}`); }
  catch (e) { failed++; console.error(`✗ ${name}: ${e.message}`); }
}
function assert(c, m) { if (!c) throw new Error(m); }
const localRefs = (html) => [...new Set([...html.matchAll(/\b(?:src|href)="([^"#?]+)(?:[?#][^"]*)?"/g)].map((m) => m[1]))]
  .filter((r) => !/^(https?:|mailto:|tel:|data:|\/\/)/.test(r) && !r.startsWith('../'));

console.log('\n1. Local links of 404.html');
for (const ref of localRefs(read('404.html'))) {
  // 404.html is served from any depth, so its links are absolute: /LancoliCode/ is the app folder.
  const rel = ref.replace(/^\/LancoliCode\/?/, '');
  test(`link ${ref}`, () => assert(existsSync(join(ROOT, rel)), `not found: ${ref}`));
}

console.log('\n2. robots.txt and sitemap.xml');
const robots = read('robots.txt');
const sitemap = read('sitemap.xml');
test('robots.txt points to the sitemap', () => {
  const m = robots.match(/^Sitemap:\s*(\S+)/m);
  assert(m, 'no Sitemap line');
  assert(m[1].startsWith('https://') && m[1].endsWith('/sitemap.xml'), `odd sitemap url ${m[1]}`);
});
test('sitemap urls are https and unique', () => {
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert(locs.length > 0, 'no <loc>');
  assert(locs.every((l) => l.startsWith('https://')), 'non-https url');
  assert(new Set(locs).size === locs.length, 'duplicate url');
});

console.log('\n3. JSON files');
const jsonFiles = [
  ...readdirSync(join(ROOT, 'data')).filter((f) => f.endsWith('.json')).map((f) => `data/${f}`),
  ...readdirSync(join(ROOT, 'i18n')).filter((f) => f.endsWith('.json')).map((f) => `i18n/${f}`),
  'jalons.json', 'package.json',
];
for (const f of jsonFiles) test(`${f} is valid JSON`, () => { JSON.parse(read(f)); });
test('dictionaries hold only strings', () => {
  for (const f of ['i18n/fr.json', 'i18n/en.json']) {
    for (const [k, v] of Object.entries(JSON.parse(read(f)))) assert(typeof v === 'string', `${f}: ${k} is not a string`);
  }
});
test('jalons.json has a project, a goal and targets', () => {
  const j = JSON.parse(read('jalons.json'));
  assert(j.projet && j.but, 'missing projet/but');
  assert(Array.isArray(j.cibles) && j.cibles.length > 0, 'no cibles');
  assert(j.cibles.every((c) => c.id && c.niveau), 'cible without id or niveau');
});
test('jalons.json test file exists', () => {
  const j = JSON.parse(read('jalons.json'));
  if (j.test) assert(existsSync(join(ROOT, j.test)), `not found: ${j.test}`);
});

console.log('\n4. index.html');
const index = read('index.html');
test('declares a language, a viewport and one h1', () => {
  assert(/<html[^>]*\blang="/.test(index), 'no lang on <html>');
  assert(/name="viewport"/.test(index), 'no viewport');
  assert((index.match(/<h1[\s>]/g) || []).length === 1, 'expected exactly one <h1>');
});
test('every <img> has an alt attribute', () => {
  const bad = (index.match(/<img\b[^>]*>/g) || []).filter((t) => !/\balt=/.test(t));
  assert(bad.length === 0, `${bad.length} image(s) without alt`);
});
test('target="_blank" links carry rel noopener', () => {
  const bad = (index.match(/<a\b[^>]*target="_blank"[^>]*>/g) || []).filter((t) => !/rel="[^"]*noopener/.test(t));
  assert(bad.length === 0, `${bad.length} link(s) without rel=noopener`);
});

console.log('\n' + '─'.repeat(50));
test('ids in index.html are unique', () => {
  const ids = [...read('index.html').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
  assert(dup.length === 0, `duplicate id: ${[...new Set(dup)].join(', ')}`);
});
test('in-page anchors (#x) point to an existing id', () => {
  const html = read('index.html');
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const missing = [...new Set([...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]))].filter((a) => !ids.has(a));
  assert(missing.length === 0, `anchor without target: ${missing.join(', ')}`);
});
test('every local src/href of index.html points to an existing file', () => {
  const missing = localRefs(read('index.html')).filter((r) => !existsSync(join(ROOT, r.replace(/^\//, ''))));
  assert(missing.length === 0, `not found: ${missing.join(', ')}`);
});
test('data/*.json files are valid JSON', () => {
  if (!existsSync(join(ROOT, 'data'))) return;
  for (const f of readdirSync(join(ROOT, 'data')).filter((n) => n.endsWith('.json'))) JSON.parse(read(`data/${f}`));
});
test('every page declares lang, title and description', () => {
  for (const f of ['index.html', '404.html']) {
    const html = read(f);
    assert(/<html lang="[a-z]{2}"/.test(html), `${f}: no lang`);
    assert(/<title[^>]*>[^<]+<\/title>/.test(html), `${f}: no title`);
    assert(/<meta name="description" content="[^"]+"/.test(html), `${f}: no description`);
  }
});
test("keys called as t('...') in js/ exist in fr.json and en.json", () => {
  const fr = JSON.parse(read('i18n/fr.json')), en = JSON.parse(read('i18n/en.json'));
  const keys = new Set();
  for (const f of readdirSync(join(ROOT, 'js')).filter((n) => n.endsWith('.js'))) {
    for (const m of read(`js/${f}`).replace(/^\s*\/\/.*$/gm, '').matchAll(/\bt\('([a-z0-9_.-]+)'/gi)) keys.add(m[1]);
  }
  assert(keys.size > 0, 'no t() call found');
  const missing = [...keys].filter((k) => !(k in fr) || !(k in en));
  assert(missing.length === 0, `missing: ${missing.join(', ')}`);
});

test('fr.json and en.json hold exactly the same keys', () => {
  const fr = Object.keys(JSON.parse(read('i18n/fr.json'))), en = Object.keys(JSON.parse(read('i18n/en.json')));
  const diff = [...fr.filter((k) => !en.includes(k)), ...en.filter((k) => !fr.includes(k))];
  assert(diff.length === 0, `not in both: ${diff.join(', ')}`);
});

// Script order: code.js reads window.i18n and window.JOURNEY at load, so both must come first.
test('i18n.js and journey.js load before code.js', () => {
  const order = [...read('index.html').matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
  const at = (f) => order.indexOf(f);
  assert(at('js/i18n.js') !== -1 && at('js/journey.js') !== -1 && at('js/code.js') !== -1, 'a script is missing from index.html');
  assert(at('js/i18n.js') < at('js/code.js') && at('js/journey.js') < at('js/code.js'), 'wrong script order');
});

console.log('\n4. Basic SEO (index.html, 404.html)');
for (const page of ['index.html', '404.html']) {
  const html = read(page);
  test(`${page}: lang, title <= 60, description <= 155, one h1, og:image, img alt`, () => {
    assert(/<html lang="[a-z]{2}"/.test(html), 'no lang');
    const title = html.match(/<title[^>]*>([^<]+)<\/title>/)?.[1] ?? '';
    assert(title && title.length <= 60, `title length ${title.length}`);
    const desc = html.match(/name="description" content="([^"]*)"/)?.[1] ?? '';
    assert(desc && desc.length <= 155, `description length ${desc.length}`);
    assert((html.match(/<h1\b/g) || []).length === 1, 'need exactly one h1');
    assert(/property="og:image"/.test(html), 'no og:image');
    assert(!/<img\b(?![^>]*\balt=)/.test(html), 'img without alt');
  });
}
test('index.html: a single canonical link', () => {
  assert((read('index.html').match(/rel="canonical"/g) || []).length === 1, 'canonical must appear once');
});
test('index.html: og:title and og:description', () => {
  const html = read('index.html');
  assert(/property="og:title"/.test(html) && /property="og:description"/.test(html), 'og tags missing');
});
test('i18n meta.title <= 60 and meta.description <= 155 in both languages', () => {
  for (const l of ['fr', 'en']) {
    const j = JSON.parse(read(`i18n/${l}.json`));
    assert(j['meta.title'].length <= 60, `${l} title`);
    assert(j['meta.description'].length <= 155, `${l} description`);
  }
});

test('404.html: noindex, og:title/description/image', () => {
  const html = read('404.html');
  assert(/name="robots" content="noindex"/.test(html), 'noindex missing');
  for (const p of ['og:title', 'og:description', 'og:image']) assert(new RegExp(`property="${p}" content=`).test(html), `${p} missing or malformed`);
});
test('no HTML attribute glued to the previous one (missing space)', () => {
  for (const f of ['index.html', '404.html']) assert(!/="[^"]*"[a-zA-Z-]+=/.test(read(f)), `${f}: attribute without space`);
});
test('sitemap url matches the canonical of index.html', () => {
  const canon = read('index.html').match(/rel="canonical" href="([^"]+)"/)?.[1];
  assert(canon && sitemap.includes(`<loc>${canon}</loc>`), `canonical ${canon} not in sitemap`);
});
test('data-i18n-attr keys exist in fr.json and en.json', () => {
  const dicts = ['fr', 'en'].map((l) => JSON.parse(read(`i18n/${l}.json`)));
  for (const f of ['index.html', '404.html']) {
    for (const m of read(f).matchAll(/data-i18n-attr="([^"]+)"/g)) {
      for (const pair of m[1].split(';')) {
        const key = pair.split(':')[1]?.trim();
        assert(key && dicts.every((d) => key in d), `${f}: unknown key ${key}`);
      }
    }
  }
});

console.log(`Tests: ${passed + failed} total, ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
