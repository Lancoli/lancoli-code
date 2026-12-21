// AA accessibility: token contrast (>= 4.5:1), visible focus, accessible names.
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';

const css = readFileSync(new URL('../css/code.css', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const code = readFileSync(new URL('../js/code.js', import.meta.url), 'utf8');
let n = 0;
const test = (name, fn) => { fn(); n++; console.log('✓', name); };

const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
function oklch(L, C, H) {
  const a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    .map((v) => { v = Math.max(0, Math.min(1, v)); return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055); });
}
const token = (block, name) => block.match(new RegExp(`--${name}:\s*([^;]+);`))[1].trim();
const color = (v) => v.startsWith('#') ? hex(v) : (([, L, C, H]) => oklch(L / 100, +C, +H))(v.match(/oklch\(([\d.]+)%\s+([\d.]+)\s+(?:var\(--hue\)|([\d.]+))\)/).map((x, i) => i === 3 && x === undefined ? 120 : Number(x)));
const light = css.match(/:root\s*\{([^}]*)\}/)[1];
const dark = css.match(/prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([^}]*)\}/)[1];

for (const [label, block] of [['light', light], ['dark', dark]]) {
  const bg = (name) => color(token(block, name) ?? token(light, name));
  test(`AA contrast ${label}: --muted and --accent on paper`, () => {
    const paper = bg('paper');
    assert.ok(ratio(color(token(block, 'muted')), paper) >= 4.5, 'muted/paper');
    assert.ok(ratio(color(token(block, 'accent')), paper) >= 4.5, 'accent/paper');
  });
  test(`AA contrast ${label}: --muted on sheet`, () => {
    assert.ok(ratio(color(token(block, 'muted')), bg('sheet')) >= 4.5);
  });
  test(`AA contrast ${label}: --accent on sheet, --ink on paper, --paper on --ink (skip, chips, filled door)`, () => {
    assert.ok(ratio(color(token(block, 'accent')), bg('sheet')) >= 4.5, 'accent/sheet');
    assert.ok(ratio(color(token(block, 'ink')), bg('paper')) >= 4.5, 'ink/paper');
    assert.ok(ratio(bg('paper'), color(token(block, 'ink'))) >= 4.5, 'paper/ink');
  });
}

test('no outline removed without a visible replacement', () => {
  const bad = css.split('\n').filter((l) => /outline:\s*none/.test(l) && !/map-station|main:focus/.test(l));
  assert.deepEqual(bad, []);
});
test('every interactive control has a :focus-visible style', () => {
  for (const sel of ['.skip', '.nav a', '.lang-switch', '.door', '.chip', 'a.card', '.map-station', '.brief-project', 'a.project-card-status']) {
    assert.ok(css.includes(`${sel}:focus-visible`), sel);
  }
});
test('language button named, skip link and main landmark', () => {
  assert.match(html, /id="lang-switch"[^>]*aria-label=/);
  assert.match(html, /class="skip" href="#main"/);
  assert.match(html, /<main id="main" tabindex="-1">/);
});
test('map stations are focusable and named', () => {
  assert.match(code, /tabindex: '0', role: 'button', 'aria-label'/);
});
test('filter chips expose their state; text never uses the raw project colour', () => {
  assert.match(code, /aria-pressed/);
  assert.ok(!/(^|[\s;{])color:\s*var\(--c\)/m.test(css), 'text uses --c-text, not --c');
});
test('tab order stays natural: no positive tabindex, 404 has a main landmark', () => {
  const page404 = readFileSync(new URL('../404.html', import.meta.url), 'utf8');
  for (const src of [html, page404, code]) assert.ok(!/tabindex(="|: ')[1-9]/.test(src), 'positive tabindex');
  assert.match(page404, /<main[ >]/);
});
test('reduced motion respected', () => {
  assert.ok(css.includes('prefers-reduced-motion: reduce'));
});
console.log(`\nTests: ${n} total, ${n} passed, 0 failed`);
