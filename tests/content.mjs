#!/usr/bin/env node
// Lancoli Code content tests: local links, data integrity (journey.js), i18n keys used by the page.
// Everything is checked from the files, no browser. Usage: node tests/content.mjs (exit 0 = pass).
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf-8');
let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log(`✓ ${name}`); }
  catch (e) { failed++; console.error(`✗ ${name}: ${e.message}`); }
}
function assert(c, m) { if (!c) throw new Error(m); }

const html = read('index.html');

// Load journey.js in a sandbox (it only needs `location` and `window`).
const sandbox = { location: { port: '' } };
sandbox.window = sandbox;
vm.runInNewContext(read('js/journey.js'), sandbox);
const J = sandbox.JOURNEY;

console.log('\n1. Local links of index.html');
const refs = [...html.matchAll(/\b(?:src|href)="([^"#?]+)(?:[?#][^"]*)?"/g)].map((m) => m[1])
  .filter((r) => !/^(https?:|mailto:|tel:|data:)/.test(r));
test('there are local references', () => assert(refs.length > 0, 'none found'));
for (const ref of [...new Set(refs)]) {
  // `../Lancoli/` style links point to sibling apps: only checked when the portfolio folder is there.
  if (ref.startsWith('../')) {
    const target = join(ROOT, ref);
    if (!existsSync(join(ROOT, '..', 'Lancoli'))) continue;
    test(`link ${ref}`, () => assert(existsSync(target), `not found: ${ref}`));
  } else {
    test(`link ${ref}`, () => assert(existsSync(join(ROOT, ref)), `not found: ${ref}`));
  }
}

console.log('\n2. Journey data');
const isBilingual = (v) => v && typeof v.fr === 'string' && v.fr.trim() && typeof v.en === 'string' && v.en.trim();
test('JOURNEY exposes projects, log, experiences, sites', () => {
  for (const k of ['projects', 'log', 'experiences', 'sites']) assert(Array.isArray(J[k]), `${k} is not an array`);
});
test('project ids are unique', () => {
  const ids = J.projects.map((p) => p.id);
  assert(new Set(ids).size === ids.length, 'duplicate project id');
});
test('every project has bilingual kind, answers and description', () => {
  for (const p of J.projects) {
    assert(p.id && p.name, `project without id or name`);
    for (const f of ['kind', 'answers', 'description']) assert(isBilingual(p[f]), `${p.id}: ${f} must be { fr, en }`);
    assert(/^#[0-9a-f]{6}$/i.test(p.color), `${p.id}: bad color ${p.color}`);
  }
});
test('project images exist', () => {
  for (const p of J.projects) if (p.image) assert(existsSync(join(ROOT, p.image)), `${p.id}: missing ${p.image}`);
});
test('log entries: valid date, known project, bilingual text', () => {
  const ids = new Set(J.projects.map((p) => p.id));
  for (const e of J.log) {
    assert(/^\d{4}-\d{2}-\d{2}$/.test(e.date) && !Number.isNaN(Date.parse(e.date)), `bad date ${e.date}`);
    assert(ids.has(e.project), `${e.date}: unknown project ${e.project}`);
    assert(isBilingual(e.text), `${e.date}/${e.project}: text must be { fr, en }`);
  }
});
test('every project has a stack array of strings, and a url when given is a string', () => {
  for (const p of J.projects) {
    if (p.url != null) assert(typeof p.url === 'string' && p.url.trim(), `${p.id}: bad url`);
    assert(Array.isArray(p.stack) && p.stack.every((s) => typeof s === 'string' && s.trim()), `${p.id}: bad stack`);
  }
});
test('absolute project urls use https', () => {
  for (const p of J.projects) if (p.url && /^[a-z]+:/i.test(p.url)) assert(p.url.startsWith('https://'), `${p.id}: ${p.url}`);
});
test('log is sorted most recent first', () => {
  for (let i = 1; i < J.log.length; i++) assert(J.log[i - 1].date >= J.log[i].date, `order broken at ${J.log[i].date}`);
});

console.log('\n3. i18n keys used by the page');
const fr = JSON.parse(read('i18n/fr.json')), en = JSON.parse(read('i18n/en.json'));
const used = new Set();
for (const m of html.matchAll(/data-i18n="([^"]+)"/g)) used.add(m[1]);
for (const m of html.matchAll(/data-i18n-attr="([^"]+)"/g)) for (const pair of m[1].split(',')) used.add(pair.split(':')[1].trim());
for (const m of read('js/code.js').matchAll(/\bt\(\s*'([^']+)'/g)) used.add(m[1]);
test('keys are used', () => assert(used.size > 0, 'none found'));
test('every key used exists in fr.json and en.json', () => {
  const missing = [...used].filter((k) => !(k in fr) || !(k in en));
  assert(missing.length === 0, `missing: ${missing.join(', ')}`);
});
test('no empty translation', () => {
  const empty = Object.keys(fr).filter((k) => !String(fr[k]).trim() || !String(en[k] ?? '').trim());
  assert(empty.length === 0, `empty: ${empty.join(', ')}`);
});
test('no orphan key: every key of fr.json is referenced somewhere', () => {
  const corpus = ['index.html', '404.html', 'js/code.js', 'js/journey.js'].map(read).join('\n');
  const orphans = Object.keys(fr).filter((k) => !corpus.includes(k));
  assert(orphans.length === 0, `unused: ${orphans.join(', ')}`);
});

console.log('\n' + '─'.repeat(50));
console.log(`Tests: ${passed + failed} total, ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
