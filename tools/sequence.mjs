#!/usr/bin/env node
// Builds data/sequence-mastering.json from the real code of the Lancoli Studio mastering tool:
// the stages and their weights are read from the progress('label', x) calls of master() in mastering-dsp.js.
// Reproducible: node tools/sequence.mjs   (check only: node tools/sequence.mjs --check)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, '..', 'LancoliStudio', 'js', 'tools', 'mastering-dsp.js');
const out = join(root, 'data', 'sequence-mastering.json');

// English wording of the labels written in French in the code
const EN = {
  'Égalisation': 'Equalisation', 'De-esser': 'De-esser', 'Multibande': 'Multiband', 'Compression': 'Compression',
  'Stéréo': 'Stereo', 'Crêtes réelles': 'True peaks', 'Volume': 'Loudness', 'Vérification': 'Check', 'Terminé': 'Done',
};

if (!existsSync(source)) { console.error(`source not found: ${source}`); process.exit(1); }
const code = readFileSync(source, 'utf8');
const start = code.indexOf('function master(');
if (start < 0) { console.error('master() not found'); process.exit(1); }
const body = code.slice(start, code.indexOf('// ----------', start + 20));
const stages = [];
for (const m of body.matchAll(/progress\('([^']+)',\s*([\d.]+)/g)) {
  if (stages.some((s) => s.fr === m[1])) continue; // the loudness loop calls progress several times
  stages.push({ fr: m[1], en: EN[m[1]] || m[1], at: Number(m[2]) });
}
const data = { tool: 'mastering', project: 'studio', source: 'LancoliStudio/js/tools/mastering-dsp.js › master()', stages };
const text = JSON.stringify(data, null, 2) + '\n';
if (process.argv.includes('--check')) {
  const same = existsSync(out) && readFileSync(out, 'utf8') === text;
  console.log(same ? 'sequence up to date' : 'sequence outdated: run node tools/sequence.mjs');
  process.exit(same ? 0 : 1);
}
writeFileSync(out, text);
console.log(`${stages.length} stages → data/sequence-mastering.json`);
