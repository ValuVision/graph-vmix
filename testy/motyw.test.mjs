// Kolory klawiszy są w dwóch miejscach: w CSS dla panelu i w JS dla Stream Decka. Tu pilnujemy, żeby się nie rozjechały.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BARWY, MOTYWY, barwa, jakiMotyw } from '../src/motyw.js';

const css = readFileSync(new URL('../src/ui.css', import.meta.url), 'utf8');
const zmienne = (sel) => Object.fromEntries([...css.slice(css.indexOf(sel + '{')).split('}')[0].matchAll(/--(\w+):([^;]+)/g)].map((m) => [m[1], m[2]]));
const baza = zmienne('.ui'), pelny = (h) => h.length === 4 ? '#' + [...h.slice(1)].map((c) => c + c).join('') : h;

for (const [m] of MOTYWY) test('kolory klawiszy zgodne z ui.css: ' + m, () => {
  const v = { ...baza, ...(m === 'resolume' ? {} : zmienne('.ui.' + m)) }, b = BARWY[m];
  assert.equal(b.ac, v.ac); assert.equal(b.mu, v.mu); assert.equal(b.at, pelny(v.at)); assert.equal(b.ramkaAir, v.air);
  assert.deepEqual(b.air, [v.r1, v.r2]); assert.deepEqual(b.led, [v.l1, v.l2]);
  assert.deepEqual(b.on, m === 'vmix' ? [v.a1, v.a2] : [v.a1, v.ac, v.a2]);
});
test('nieznany motyw w danych: domyślny', () => { assert.equal(jakiMotyw(undefined), 'resolume'); assert.equal(jakiMotyw('xyz'), 'resolume'); assert.equal(jakiMotyw('toString'), 'resolume'); });
test('kolor dla Companion to zawsze jeden pełny hex', () => { for (const [m] of MOTYWY) for (const r of ['', 'air', 'led', 'on', 'nav', 'white', 'empty']) { const b = barwa(r, m); assert.match(b.tlo, /^#[0-9a-f]{6}$/); assert.match(b.kolor, /^#[0-9a-f]{6}$/); } });
