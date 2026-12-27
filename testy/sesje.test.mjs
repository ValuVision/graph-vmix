import test from 'node:test';
import assert from 'node:assert/strict';
import { podobne, zachowajKlucze, scal, odswiez, jestNastepna, czasBelki, resztaBelki } from '../src/sesje.js';

const n = (key, tytul, od = '10:00', inne = {}) => ({ key, tytul, data: '2027-01-18', od, do: '', sala: '', ludzie: [], ...inne });
const klucze = (l) => l.map((s) => s.key);

test('podobne tytuły', () => {
  assert.ok(podobne('Panel o energii', 'Panel o energii i klimacie'));
  assert.ok(!podobne('Panel o energii', 'Panel o zdrowiu'));
  assert.ok(!podobne('Lunch', 'Kolacja'));
  assert.ok(!podobne('', ''));
});

test('zmieniony tytuł albo godzina: sesja zachowuje klucz', () => {
  const stare = scal([], [n('a', 'Panel o energii'), n('b', 'Otwarcie', '09:00')], false);
  assert.deepEqual(klucze(zachowajKlucze(stare, [n('x', 'Panel o energii i klimacie'), n('b', 'Otwarcie', '09:00')])), ['a', 'b']);
  assert.deepEqual(klucze(zachowajKlucze(stare, [n('x', 'Panel o energii', '15:00')])), ['a']);
});

test('inna sesja w tym samym terminie nie przejmuje klucza', () => {
  const stare = scal([], [n('a', 'Panel o energii')], false);
  assert.deepEqual(klucze(zachowajKlucze(stare, [n('x', 'Panel o zdrowiu')])), ['x']);
  assert.deepEqual(klucze(zachowajKlucze(stare, [n('x', 'Panel o energii i klimacie', '10:00', { sala: 'B' })])), ['x']);
});

test('niejednoznaczne pary zostają rozdzielone', () => {
  const stare = scal([], [n('a', 'Kawa', '08:00'), n('b', 'Kawa', '16:00')], false);
  assert.deepEqual(klucze(zachowajKlucze(stare, [n('x', 'Kawa', '11:00')])), ['x']);
  const jedna = scal([], [n('a', 'Kawa', '08:00')], false);
  assert.deepEqual(klucze(zachowajKlucze(jedna, [n('x', 'Kawa', '11:00'), n('y', 'Kawa', '12:00')])), ['x', 'y']);
});

test('sesje z numerem dopasowuje tylko numer', () => {
  const stare = scal([], [n('id-1', 'Panel o energii')], false);
  assert.deepEqual(klucze(zachowajKlucze(stare, [n('id-2', 'Panel o energii')])), ['id-2']);
  const po = scal(stare, [n('id-1', 'Zupełnie nowy tytuł', '12:00')], true);
  assert.deepEqual([po.length, po[0].key, po[0].tytul], [1, 'id-1', 'Zupełnie nowy tytuł']);
});

test('ręczne poprawki przechodzą przez zmianę tytułu', () => {
  const stare = scal([], [n('a', 'Panel o energii')], false).map((s) => ({ ...s, reczna: true, ludzie: [{ id: '1', imie: 'Jan', funkcja: '', firma: '' }] }));
  const po = scal(stare, [n('x', 'Panel o energii i klimacie')], true);
  assert.deepEqual([po.length, po[0].key, po[0].tytul, po[0].ludzie[0].imie], [1, 'a', 'Panel o energii i klimacie', 'Jan']);
});

test('sesja na wizji zostaje, gdy zniknie ze strony', () => {
  const stare = scal([], [n('id-1', 'Otwarcie', '09:00'), n('id-2', 'Panel')], false), nowe = [n('id-1', 'Otwarcie', '09:00')];
  const a = odswiez(stare, 'id-2', nowe, true, true);
  assert.deepEqual([a.wybrana, klucze(a.sesje), a.zostala.tytul], ['id-2', ['id-1', 'id-2'], 'Panel']);
  const b = odswiez(a.sesje, a.wybrana, nowe, true, false); // schowana: odchodzi
  assert.deepEqual([b.wybrana, klucze(b.sesje), b.zostala], ['id-1', ['id-1'], null]);
});

test('sesja na wizji zostaje także po wczytaniu innej strony', () => {
  const a = odswiez(scal([], [n('id-1', 'Panel')], false), '', [n('id-9', 'Inne', '08:00')], false, true);
  assert.deepEqual([a.wybrana, a.zostala.key], ['id-1', 'id-1']);
});

test('plansza „Następna sesja”', () => {
  const l = [n('a', 'A', '10:00'), n('b', 'B', '12:00')], o = (g) => new Date('2027-01-18T' + g + ':00').getTime();
  assert.ok(jestNastepna(l, 'a', o('13:00')));
  assert.ok(jestNastepna(l, 'b', o('11:00')));
  assert.ok(!jestNastepna(l, 'b', o('12:30')));
  assert.ok(!jestNastepna([], 'a', o('11:00')));
  assert.ok(!jestNastepna([n('c', 'C', '10:00', { data: '' })], 'c', 0));
});

test('reszta czasu belki', () => {
  assert.equal(czasBelki('0'), 0);
  assert.equal(resztaBelki(null, '5', 1000), null);
  assert.equal(resztaBelki(5000, '0', 1000), null);
  assert.equal(resztaBelki(5000, '5', 1000), 4000);
  assert.equal(resztaBelki(5000, '5', 9000), 0);
  assert.equal(resztaBelki(9e9, '5', 1000), 6700); // cofnięty zegar
});
