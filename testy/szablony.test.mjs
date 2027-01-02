import test from 'node:test';
import assert from 'node:assert/strict';
import { SZABLONY, jakiSzablon, barwy, belka, posrednie, inicjaly, kontrast } from '../src/szablony.js';

const mierz = (t, px) => [...t].length * px * .55, nowe = SZABLONY.filter((s) => s.id !== 'lf');
const KROTKA = { imie: 'Anna Lis', funkcja: 'Prezes', firma: 'ACME' }, SAMA = { imie: 'Anna Lis', funkcja: '', firma: '' };
const DLUGA = { imie: 'prof. dr hab. Katarzyna Aleksandra Maj-Kowalewska-Brzęczyszczykiewicz', funkcja: 'Pełnomocniczka Zarządu do spraw transformacji energetycznej i rozwoju regionalnego', firma: 'Międzynarodowe Centrum Badań nad Energią Odnawialną' };

test('brak albo nieznany szablon: Leaders Forum bez zmian kolorów', () => {
  for (const z of [undefined, null, {}, { id: 'xyz' }, { id: 'lf', kolory: { lf: { c: '#000000' } } }]) { const s = jakiSzablon(z); assert.equal(s.id, 'lf'); assert.equal(barwy(s).c, '#d21732'); assert.equal(s.c, '#d21732'); }
});
test('własne kolory: tylko pełny hex, reszta z szablonu', () => {
  const s = jakiSzablon({ id: 'plytka', kolory: { plytka: { c: '#ABCDEF', b: 'red; } body{', x: 5 }, skos: { c: '#111111' } } });
  assert.deepEqual([s.c, s.b, s.x], ['#abcdef', '#0c1b2e', '#ffffff']);
});
for (const s of nowe) test('belka mieści tekst i kadr: ' + s.id, () => {
  for (const o of [KROTKA, SAMA, DLUGA]) for (const szer of [1920, 2430]) {
    const b = belka(s, o, mierz, szer); assert.ok(b.w <= (s.id === 'pelna' ? szer : 1400), 'szerokość ' + b.w);
    for (const t of b.teksty) { const p = mierz(t.t, t.px) + [...t.t].length * t.odst * t.px; assert.ok(t.x >= 0 && t.x + p <= b.w + 1, t.t); assert.ok(t.y >= -b.h && t.y + t.lh <= 1, 'wysokość'); assert.ok(t.px >= 12, 'za mały tekst ' + t.px); }
    for (const t of b.tla) for (const k of ['x', 'y', 'w', 'h']) assert.ok(Number.isFinite(t[k]) && (k === 'y' || t[k] >= 0));
  }
  assert.equal(belka(s, KROTKA, mierz).tla.length, belka(s, SAMA, mierz).tla.length);
});
test('zmiana osoby zaczyna się od starej szerokości i kończy na nowej', () => {
  const s = jakiSzablon({ id: 'plytka' }), a = belka(s, KROTKA, mierz), b = belka(s, DLUGA, mierz); assert.equal(posrednie(a, b, 0).tla[0].w, a.tla[0].w); assert.equal(posrednie(a, b, 1), b);
});
for (const s of nowe) test('czytelne napisy pozostałych grafik: ' + s.id, () => { const q = barwy(s); assert.ok(kontrast(q.x, q.t) >= 3); assert.ok(kontrast(q.f, q.t) >= 3); assert.ok(kontrast(q.maly, q.t) >= 4.5); assert.ok(kontrast(q.cB, '#ffffff') >= 3); });
test('inicjały bez tytułów', () => { assert.equal(inicjaly('prof. dr hab. Łucja Maj-Nowak'), 'ŁM'); assert.equal(inicjaly('Madonna'), 'M'); assert.equal(inicjaly(''), ''); });
