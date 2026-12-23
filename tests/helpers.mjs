#!/usr/bin/env node
// Lancoli Code helper tests: pure helpers of js/code.js (day, short, isExternal, link) and metro-map data of journey.js.
// code.js is an IIFE tied to the DOM: the helpers are cut out of the source and run in a vm sandbox.
// Usage: node tests/helpers.mjs (exit 0 = pass).
import { readFileSync } from 'node:fs';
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

const src = read('js/code.js');
function cut(re, what) {
  const m = src.match(re);
  if (!m) throw new Error(`${what} not found in js/code.js`);
  return m[0];
}
const code = [
  cut(/const day = [^\n]*\n/, 'day'),
  cut(/function short\(iso\) \{[\s\S]*?\n  \}\n/, 'short'),
  cut(/function isExternal\(url\) \{[\s\S]*?\n  \}\n/, 'isExternal'),
  cut(/function link\(node, url\) \{[\s\S]*?\n  \}\n/, 'link'),
].join('\n');

function sandbox(lang = 'en-GB', href = 'https://lancoli.fr/code/') {
  const u = new URL(href);
  const s = { i18n: { locale: () => lang }, location: { href, origin: u.origin }, URL, Date, isNaN };
  vm.runInNewContext(`${code}\nthis.short = short; this.isExternal = isExternal; this.link = link;`, s);
  return s;
}

console.log('\n1. short(iso)');
test('formats a date with the page locale', () => {
  const s = sandbox('en-GB');
  assert(/^23 Oct$/.test(s.short('2026-10-23')), s.short('2026-10-23'));
});
test('French locale gives a French month', () => {
  const s = sandbox('fr-FR');
  assert(/^23 oct/.test(s.short('2026-10-23')), s.short('2026-10-23'));
});
test('an invalid date is returned as written', () => assert(sandbox().short('not-a-date') === 'not-a-date', 'changed'));

console.log('\n2. isExternal(url)');
test('same origin is internal', () => assert(sandbox().isExternal('https://lancoli.fr/x') === false, 'external'));
test('relative portfolio path is internal', () => assert(sandbox().isExternal('../Lancoli/') === false, 'external'));
test('another origin is external', () => assert(sandbox().isExternal('https://github.com/x') === true, 'internal'));
test('an unparsable url is not external', () => assert(sandbox().isExternal('http://[') === false, 'external'));
test('link sets href; only an external url opens a new tab with noopener', () => {
  const s = sandbox();
  const ext = {}, int = {};
  s.link(ext, 'https://github.com/x');
  s.link(int, '../Lancoli/');
  assert(ext.href === 'https://github.com/x' && ext.target === '_blank' && ext.rel === 'noopener', 'external link not hardened');
  assert(int.href === '../Lancoli/' && !('target' in int) && !('rel' in int), 'internal link must stay in the tab');
});

console.log('\n3. Metro map data');
const J = {};
vm.runInNewContext(read('js/journey.js'), { location: { port: '' }, window: J });
const projects = J.JOURNEY.projects;
test('every project has a unique id and a hex colour', () => {
  const ids = new Set();
  for (const p of projects) {
    assert(!ids.has(p.id), `duplicate id ${p.id}`);
    ids.add(p.id);
    assert(/^#[0-9a-f]{6}$/i.test(p.color), `${p.id}: bad colour ${p.color}`);
  }
});
test('every project has a bilingual kind and answer', () => {
  for (const p of projects) for (const f of ['kind', 'answers']) {
    assert(p[f]?.fr && p[f]?.en, `${p.id}: ${f} not bilingual`);
  }
});
test('every project has a name and a bilingual description', () => {
  for (const p of projects) assert(p.name && p.description?.fr && p.description?.en, `${p.id}: incomplete`);
});

console.log('\n4. el, tags, empty (DOM builders)');
// Minimal fake DOM: enough to observe what the builders produce.
const fakeDoc = {
  createElement: (tag) => ({ tag, className: '', textContent: '', attrs: {}, children: [],
    setAttribute(k, v) { this.attrs[k] = v; }, appendChild(c) { this.children.push(c); return c; } }),
};
const builders = { document: fakeDoc };
vm.runInNewContext([
  cut(/function el\(tag, cls, text\) \{[\s\S]*?\n  \}\n/, 'el'),
  cut(/function tags\(list\) \{[\s\S]*?\n  \}\n/, 'tags'),
  cut(/function empty\(target, text, isError\) \{[\s\S]*?\n  \}\n/, 'empty'),
  'this.el = el; this.tags = tags; this.empty = empty;',
].join('\n'), builders);
test('el sets tag, class and text; skips both when absent', () => {
  const a = builders.el('p', 'x', 'hi');
  assert(a.tag === 'p' && a.className === 'x' && a.textContent === 'hi', 'wrong element');
  const b = builders.el('div');
  assert(b.className === '' && b.textContent === '', 'unexpected class or text');
});
test('tags builds one <li> per item, and an empty <ul> for nothing', () => {
  const ul = builders.tags(['a', 'b']);
  assert(ul.tag === 'ul' && ul.className === 'tags' && ul.children.length === 2, 'wrong list');
  assert(ul.children[1].textContent === 'b', 'wrong item text');
  assert(builders.tags().children.length === 0 && builders.tags(null).children.length === 0, 'not empty');
});
test('empty appends a paragraph; only an error gets role="alert"', () => {
  const target = fakeDoc.createElement('section');
  builders.empty(target, 'rien', false);
  builders.empty(target, 'oups', true);
  assert(target.children.length === 2 && target.children[0].className === 'empty', 'not appended');
  assert(!('role' in target.children[0].attrs), 'role on a plain empty state');
  assert(target.children[1].attrs.role === 'alert', 'error not announced');
});

console.log('\n5. entriesOf, colorOf, kindOf (log and project lookups)');
const lookups = {
  log: [{ project: 'a', date: '2026-01-02' }, { project: 'b', date: '2026-01-01' }, { project: 'a', date: '2026-01-01' }],
  pick: (v) => (v && v.fr) || '',
  t: (k) => `<${k}>`,
};
vm.runInNewContext([
  cut(/const entriesOf = [^\n]*\n/, 'entriesOf'),
  cut(/const colorOf = [^\n]*\n/, 'colorOf'),
  cut(/const kindOf = [^\n]*\n/, 'kindOf'),
  'this.entriesOf = entriesOf; this.colorOf = colorOf; this.kindOf = kindOf;',
].join('\n'), lookups);
test('entriesOf keeps only the entries of one project, in log order', () => {
  const a = lookups.entriesOf('a');
  assert(a.length === 2 && a[0].date === '2026-01-02', 'wrong entries');
  assert(lookups.entriesOf('zzz').length === 0, 'unknown project not empty');
});
test('colorOf uses the project colour, else the accent variable', () => {
  assert(lookups.colorOf({ color: '#123456' }) === '#123456', 'colour ignored');
  assert(lookups.colorOf({}) === 'var(--accent)' && lookups.colorOf(undefined) === 'var(--accent)', 'no fallback');
});
test('kindOf uses the project kind, else the "other" label', () => {
  assert(lookups.kindOf({ kind: { fr: 'Outil' } }) === 'Outil', 'kind ignored');
  assert(lookups.kindOf({ kind: {} }) === '<kind.other>', 'no fallback');
});

console.log('\n' + '─'.repeat(50));
console.log(`Tests: ${passed + failed} total, ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
