#!/usr/bin/env node
// Lancoli Code unit tests: pure functions of js/i18n.js (t, pick, locale, apply), script syntax, i18n placeholders, sequence data.
// No browser: i18n.js runs in a vm sandbox with a minimal DOM. Usage: node tests/units.mjs (exit 0 = pass).
import { readFileSync, readdirSync } from 'node:fs';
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

// Loads i18n.js with a fake page; the dictionary is injected through a stubbed fetch.
async function loadI18n({ search = '', saved = null, dict = {}, els = [], fetchImpl = null } = {}) {
  const warns = [];
  const sandbox = {
    location: { search },
    localStorage: { getItem: () => saved, setItem(k, v) { saved = v; } },
    fetch: fetchImpl || (async () => ({ ok: true, json: async () => dict })),
    console: { warn: (m) => warns.push(m) },
    URLSearchParams,
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    document: {
      currentScript: null, readyState: 'complete', documentElement: {},
      querySelectorAll: (sel) => els.filter((e) => e.sel === sel),
      dispatchEvent() {}, addEventListener() {},
    },
  };
  sandbox.window = sandbox;
  vm.runInNewContext(read('js/i18n.js'), sandbox);
  await sandbox.i18n.ready;
  return { i18n: sandbox.i18n, warns, doc: sandbox.document, store: () => saved };
}

console.log('\n1. i18n.t');
{
  const { i18n, warns } = await loadI18n({ dict: { 'a.b': 'Hello', 'a.n': '{n} items' } });
  test('returns the translation', () => assert(i18n.t('a.b') === 'Hello', 'wrong text'));
  test('replaces {vars}', () => assert(i18n.t('a.n', { n: 3 }) === '3 items', 'wrong interpolation'));
  test('keeps an unknown {var}', () => assert(i18n.t('a.n', { x: 1 }) === '{n} items', 'placeholder lost'));
  test('missing key returns the key and warns once', () => {
    assert(i18n.t('no.key') === 'no.key', 'key not returned');
    i18n.t('no.key');
    assert(warns.length === 1, `warned ${warns.length} times`);
  });
}

console.log('\n2. Language choice, pick, locale');
{
  const fr = await loadI18n();
  test('default language is French', () => assert(fr.i18n.lang === 'fr' && fr.i18n.locale() === 'fr-FR', 'not fr'));
  const en = await loadI18n({ search: '?lang=en' });
  test('?lang=en selects English', () => assert(en.i18n.lang === 'en' && en.i18n.locale() === 'en-GB', 'not en'));
  const savedEn = await loadI18n({ saved: 'en' }), bad = await loadI18n({ search: '?lang=de' });
  test('saved language is used', () => assert(savedEn.i18n.lang === 'en', 'saved ignored'));
  test('unsupported language falls back to French', () => assert(bad.i18n.lang === 'fr', 'not fr'));
  test('pick returns the current language', () => assert(en.i18n.pick({ fr: 'a', en: 'b' }) === 'b', 'wrong'));
  test('pick falls back to French, then empty', () => {
    assert(en.i18n.pick({ fr: 'a' }) === 'a', 'no fr fallback');
    assert(en.i18n.pick({}) === '', 'not empty');
  });
  test('pick passes strings through and nullish → empty', () => {
    assert(fr.i18n.pick('x') === 'x', 'string altered');
    assert(fr.i18n.pick(null) === '' && fr.i18n.pick(undefined) === '', 'nullish not empty');
  });
}

console.log('\n3. i18n.apply');
{
  const el = { sel: '[data-i18n]', dataset: { i18n: 'k' }, textContent: 'écrit' };
  const missing = { sel: '[data-i18n]', dataset: { i18n: 'absent' }, textContent: 'garde' };
  const attr = { sel: '[data-i18n-attr]', dataset: { i18nAttr: 'placeholder:k, title:absent' }, attrs: {}, setAttribute(a, v) { this.attrs[a] = v; } };
  const { doc } = await loadI18n({ dict: { k: 'traduit' }, els: [el, missing, attr] });
  test('translates text content', () => assert(el.textContent === 'traduit', el.textContent));
  test('keeps the written text when the key is missing', () => assert(missing.textContent === 'garde', missing.textContent));
  test('translates attributes, skips missing keys', () => {
    assert(attr.attrs.placeholder === 'traduit', 'placeholder not set');
    assert(!('title' in attr.attrs), 'missing key applied');
  });
  test('sets <html lang>', () => assert(doc.documentElement.lang === 'fr', 'lang not set'));
}

console.log('\n3b. i18n.set and failed dictionaries');
{
  const dicts = { fr: { k: 'bonjour' }, en: { k: 'hello' } };
  const byUrl = async (url) => ({ ok: true, json: async () => dicts[/(fr|en)\.json/.exec(url)[1]] });
  const page = await loadI18n({ fetchImpl: byUrl });
  await page.i18n.set('en');
  test('set switches language, dictionary and saved choice', () => {
    assert(page.i18n.lang === 'en' && page.i18n.t('k') === 'hello', 'not switched');
    assert(page.store() === 'en', 'choice not saved');
  });
  await page.i18n.set('de');
  test('set ignores an unsupported language', () => assert(page.i18n.lang === 'en', 'changed to de'));
  const down = await loadI18n({ search: '?lang=en', fetchImpl: async (url) => (url.includes('en.json') ? { ok: false } : byUrl(url)) });
  test('a failed English dictionary falls back to French', () => assert(down.i18n.t('k') === 'bonjour', down.i18n.t('k')));
  const offline = await loadI18n({ fetchImpl: async () => { throw new Error('offline'); } });
  test('no dictionary at all: t() returns the key', () => assert(offline.i18n.t('k') === 'k', 'not the key'));
}

console.log('\n4. Dictionaries and scripts');
const fr = JSON.parse(read('i18n/fr.json')), en = JSON.parse(read('i18n/en.json'));
test('same {placeholders} in fr and en for each key', () => {
  const ph = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join(',');
  const bad = Object.keys(fr).filter((k) => ph(fr[k]) !== ph(en[k]));
  assert(bad.length === 0, `placeholders differ: ${bad.join(', ')}`);
});
test('every script in js/ parses', () => {
  for (const f of readdirSync(join(ROOT, 'js')).filter((n) => n.endsWith('.js'))) {
    try { new vm.Script(read(`js/${f}`), { filename: f }); } catch (e) { throw new Error(`${f}: ${e.message}`); }
  }
});
test('404.html is a page that loads the shared stylesheet', () => {
  const h = read('404.html');
  assert(/<!doctype html>/i.test(h) && h.includes('</html>'), 'not a full page');
  assert(h.includes('css/code.css'), 'stylesheet missing');
});
test('sitemap.xml is well-formed with a valid lastmod', () => {
  const x = read('sitemap.xml');
  assert(x.includes('<urlset') && x.includes('</urlset>'), 'no urlset');
  for (const m of x.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)) assert(!Number.isNaN(Date.parse(m[1])), `bad lastmod ${m[1]}`);
});

console.log('\n5. Data of the sequences');
{
  const journey = {};
  vm.runInNewContext(read('js/journey.js'), { window: journey, location: { port: '' }, console });
  const withSeq = (journey.JOURNEY?.projects || []).filter((p) => p.sequence);
  test('at least one project has a sequence', () => assert(withSeq.length > 0, 'none'));
  for (const p of withSeq) {
    const file = `data/sequence-${p.sequence}.json`;
    test(`${file}: valid, bilingual, ordered stages`, () => {
      const seq = JSON.parse(read(file));
      assert(seq.project === p.id, `project is "${seq.project}", expected "${p.id}"`);
      assert(Array.isArray(seq.stages) && seq.stages.length > 0, 'no stages');
      let prev = 0;
      for (const s of seq.stages) {
        assert(s.fr && s.en, `stage without fr/en: ${JSON.stringify(s)}`);
        assert(typeof s.at === 'number' && s.at > 0 && s.at <= 1, `bad weight for ${s.en}: ${s.at}`);
        assert(s.at >= prev, `stages not ordered at ${s.en}`);
        prev = s.at;
      }
    });
  }
}

console.log('\n' + '─'.repeat(50));
// WCAG AA: text tokens (hex) keep >= 4.5:1 against the sheet, in light and dark themes.
test('a11y: text tokens hold AA contrast on the sheet', () => {
  const css = read('css/code.css');
  const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
  const blocks = [css.slice(css.indexOf(':root')), css.slice(css.indexOf('prefers-color-scheme: dark'))];
  for (const [i, b] of blocks.entries()) {
    const v = (n) => b.match(new RegExp(`--${n}:\\s*(#[0-9a-fA-F]{6})`))?.[1];
    for (const n of ['ink', 'muted']) assert(ratio(v(n), v('sheet')) >= 4.5, `--${n} below 4.5:1 (${i ? 'dark' : 'light'})`);
  }
});

console.log(`Tests: ${passed + failed} total, ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
