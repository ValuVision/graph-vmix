import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { porcja, uklad7 } from '../companion-module/src/uklad.js';

const ids = (n, id) => Array.from({ length: n }, (_, i) => id + (i + 1));
const wyglad = (id, ile, pelne, dalej) => Object.fromEntries(ids(ile, id).map((x, i) => [x, i === ile - 1 && dalej ? { t: dalej, tlo: '#646864' } : i < pelne ? { t: 'Osoba ' + i, tlo: '#444644' } : { t: '', tlo: '#060606' }]));

test('plik strony: kolumny 8 i 9 są puste w 4 rzędach, a 28 klawiszy jest na miejscu', () => {
  const plik = join(mkdtempSync(join(tmpdir(), 'strona-')), 's.companionconfig');
  execFileSync('node', ['companion-module/strona.mjs', plik]);
  const { page, instances } = JSON.parse(readFileSync(plik)), nr = [];
  for (let r = 0; r < 4; r++) { assert.deepEqual(Object.keys(page.controls[r]), ['0', '1', '2', '3', '4', '5', '6']); for (const k of Object.values(page.controls[r])) { assert.equal(k.feedbacks[0].options.nr, k.steps[0].action_sets.down[0].options.nr); nr.push(k.feedbacks[0].options.nr); } }
  assert.deepEqual(nr, Array.from({ length: 28 }, (_, i) => i + 1));
  assert.deepEqual(Object.keys(page.controls[4]), ['0', '2', '3', '5', '6', '8']);
  assert.equal(instances['grafika-vmix'].moduleVersionId, JSON.parse(readFileSync('companion-module/package.json')).version);
});

test('lista, która się mieści, nie ma klawisza Dalej', () => {
  assert.deepEqual(porcja(ids(9, 'osoba'), wyglad('osoba', 9, 7), 7), { l: ids(7, 'osoba'), dalej: null });
});

test('dłuższa lista: Dalej pokazuje resztę i wraca na początek', () => {
  const w = wyglad('osoba', 9, 9), a = porcja(ids(9, 'osoba'), w, 7, 0), b = porcja(ids(9, 'osoba'), w, 7, 1);
  assert.deepEqual(a.l, [...ids(6, 'osoba'), 'dalej']); assert.equal(a.dalej.nastepny, 1); assert.equal(a.dalej.panel, '');
  assert.deepEqual(b.l, ['osoba7', 'osoba8', 'osoba9', 'wolny', 'wolny', 'wolny', 'dalej']); assert.equal(b.dalej.nastepny, 0);
});

test('lista dzielona w panelu: ostatnie Dalej przewija panel', () => {
  const w = wyglad('osoba', 9, 8, 'Dalej\n1 z 2');
  assert.equal(porcja(ids(9, 'osoba'), w, 7, 0).dalej.panel, '');
  assert.equal(porcja(ids(9, 'osoba'), w, 7, 1).dalej.panel, 'osoba9');
  assert.equal(porcja(ids(9, 'osoba'), wyglad('osoba', 9, 2, 'Dalej\n2 z 2'), 7, 0).dalej.panel, 'osoba9');
});

test('logo partnera nie ma napisu, ale nie jest pustym miejscem', () => {
  assert.equal(porcja(['partner1'], { partner1: { t: '', tlo: '#ffffff' } }, 6).l[0], 'partner1');
});

test('każda strona ma 28 klawiszy i zakładki w lewym dolnym rogu', () => {
  for (const str of ['stream', 'dioda', 'sesje', 'uklad']) {
    const z = ['stream', 'dioda', 'sesje', 'uklad'].map((x) => str + ':' + x), { klawisze } = uklad7(str, { [str]: z }, {});
    assert.equal(klawisze.length, 28); assert.deepEqual(klawisze.slice(21, 25), z);
  }
  assert.deepEqual(uklad7('stream', {}, {}).klawisze, Array(28).fill(''));
});
