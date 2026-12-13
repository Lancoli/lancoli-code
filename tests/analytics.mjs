#!/usr/bin/env node
// Lancoli Code: js/analytics.js sends nothing without an id, and honours Do Not Track / Global Privacy Control.
// No browser: the script runs in a vm sandbox with a minimal DOM. Usage: node tests/analytics.mjs (exit 0 = pass).
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(ROOT, 'js/analytics.js'), 'utf-8');
let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log(`✓ ${name}`); }
  catch (e) { failed++; console.error(`✗ ${name}: ${e.message}`); }
}
function assert(c, m) { if (!c) throw new Error(m); }

// Runs the script; `id` replaces the empty ID constant to exercise the sending branch.
function run({ id = '', nav = {}, win = {} } = {}) {
  const added = [];
  const sandbox = {
    navigator: nav, URL, location: { href: 'https://example.test/LancoliCode/' },
    document: { createElement: () => ({ dataset: {} }), head: { appendChild: (e) => added.push(e) } },
  };
  sandbox.window = Object.assign(sandbox, win);
  vm.runInNewContext(src.replace("const ID = '';", `const ID = '${id}';`), sandbox);
  return added;
}

console.log('\n1. js/analytics.js');
test('ID constant is replaceable (test hook is valid)', () => assert(src.includes("const ID = '';"), 'ID line changed'));
test('sends nothing while ID is empty', () => assert(run().length === 0, 'script injected'));
test('injects the Umami script when ID is set', () => {
  const [s] = run({ id: 'abc' });
  assert(s, 'no script injected');
  assert(s.src === '/u/script.js', `src ${s.src}`);
  assert(s.dataset.websiteId === 'abc', 'websiteId');
  assert(s.dataset.hostUrl === 'https://example.test/u', `hostUrl ${s.dataset.hostUrl}`);
  assert(s.dataset.doNotTrack === 'true', 'doNotTrack attr');
});
test('honours navigator.doNotTrack', () => assert(run({ id: 'abc', nav: { doNotTrack: '1' } }).length === 0, 'injected'));
test('honours window.doNotTrack', () => assert(run({ id: 'abc', win: { doNotTrack: '1' } }).length === 0, 'injected'));
test('honours Global Privacy Control', () => assert(run({ id: 'abc', nav: { globalPrivacyControl: true } }).length === 0, 'injected'));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
