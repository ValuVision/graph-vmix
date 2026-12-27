// Zasady dotyczące sesji i belki, bez interfejsu, żeby dało się je sprawdzić testami (testy/sesje.test.mjs)

export const os = (imie = '', funkcja = '', firma = '') => ({ imie, funkcja, firma });
export const chwila = (d, g) => { const t = d && g ? new Date(d + 'T' + g + ':00').getTime() : NaN; return isNaN(t) ? null : t; };
export const zWeb = (key, l) => l.map((p, i) => ({ id: key + '-' + i + '-' + p.imie.toLowerCase(), ...os(p.imie, p.funkcja, p.firma) }));
export const podpis = (l) => JSON.stringify(l.map((p) => [p.imie, p.funkcja, p.firma]));
export const ukladaj = (l) => l.map((s, i) => [s, i]).sort((a, b) => { const x = (a[0].data || '9999') + a[0].od, y = (b[0].data || '9999') + b[0].od; return x < y ? -1 : x > y ? 1 : a[1] - b[1]; }).map((x) => x[0]);
/** Sesja, która trwa albo zacznie się najbliżej */
export const najblizsza = (l) => (l.find((s) => (chwila(s.data, s.do || s.od) || 0) > Date.now()) || l[0] || {}).key || '';

/* ---------- łączenie agend ---------- */

const slowa = (t) => (String(t).toLowerCase().match(/[\p{L}\d]+/gu) || []);
// Krótkie słowa („o”, „i”, „dla”) nic nie mówią o tym, czy to ta sama rozmowa
const wazne = (t) => new Set(slowa(t).filter((x) => x.length > 3));
/** Czy tytuł został tylko poprawiony: ponad połowa ważnych słów jest wspólna */
export function podobne(a, b) { const x = wazne(a), y = wazne(b), n = [...x].filter((w) => y.has(w)).length; return n / Math.max(x.size, y.size, 1) > 0.5; }

/**
 * Strony bez numerów sesji: po zmianie tytułu albo godziny sesja dostaje nowy klucz. Tutaj odzyskuje stary,
 * a z nim partnera i ręczne poprawki. Tylko gdy para jest jednoznaczna, bo pomyłka pokazałaby logo złego partnera.
 */
export function zachowajKlucze(stare, nowe) {
  const bezNumeru = (s) => !s.key.startsWith('id-'), kStare = new Set(stare.map((s) => s.key)), kNowe = new Set(nowe.map((s) => s.key)), para = new Map();
  let a = stare.filter((s) => !s.wlasna && bezNumeru(s) && !kNowe.has(s.key)), b = nowe.filter((s) => bezNumeru(s) && !kStare.has(s.key));
  const tytul = (s) => slowa(s.tytul).join(' ');
  for (const pasuje of [(s, n) => s.data === n.data && !!tytul(s) && tytul(s) === tytul(n), (s, n) => s.data === n.data && s.od === n.od && s.sala === n.sala && podobne(s.tytul, n.tytul)]) {
    const pary = a.map((s) => [s, b.filter((n) => pasuje(s, n))]).filter(([s, l]) => l.length === 1 && a.filter((x) => pasuje(x, l[0])).length === 1);
    for (const [s, [n]] of pary) para.set(n, s.key);
    a = a.filter((s) => !pary.some((p) => p[0] === s)); b = b.filter((n) => !para.has(n));
  }
  return nowe.map((n) => para.has(n) ? { ...n, key: para.get(n) } : n);
}

/** Łączy świeżo pobraną agendę z zapisaną: ręczne poprawki zostają */
export function scal(stare, nowe, tenSam) {
  const po = new Map((tenSam ? stare : []).map((s) => [s.key, s]));
  const out = (tenSam ? zachowajKlucze(stare, nowe) : nowe).map((n) => {
    const s = po.get(n.key), web = n.ludzie.map((p) => os(p.imie, p.funkcja, p.firma)), baza = { key: n.key, tytul: n.tytul, data: n.data, od: n.od, do: n.do, sala: n.sala, web };
    po.delete(n.key);
    if (!s || !s.reczna) return { ...baza, ludzie: zWeb(n.key, web), reczna: false, nowaWeb: false };
    return { ...baza, ludzie: s.ludzie, reczna: true, nowaWeb: s.nowaWeb || (podpis(web) !== podpis(s.web || []) && podpis(web) !== podpis(s.ludzie)) };
  });
  for (const s of po.values()) if (s.wlasna || s.reczna) out.push(s);
  for (const s of tenSam ? [] : stare) if (s.wlasna) out.push(s);
  return ukladaj(out);
}

/** Agenda i wybór po odświeżeniu. Sesja, która jest na wizji, zostaje wybrana, nawet gdy zniknęła ze strony. */
export function odswiez(stare, wybrana, nowe, tenSam, naWizji) {
  const sesje = scal(stare, nowe, tenSam), teraz = stare.find((s) => s.key === wybrana) || stare[0];
  if (naWizji && teraz) {
    if (sesje.some((s) => s.key === teraz.key)) return { sesje, wybrana: teraz.key, zostala: null };
    return { sesje: ukladaj(sesje.concat(teraz)), wybrana: teraz.key, zostala: teraz };
  }
  return { sesje, wybrana: sesje.some((s) => s.key === wybrana) ? wybrana : najblizsza(sesje), zostala: null };
}

/** Plansza „Następna sesja”: po ostatniej nie ma czego zapowiadać, chyba że ona sama dopiero się zacznie */
export function jestNastepna(sesje, key, teraz = Date.now()) {
  const i = sesje.findIndex((s) => s.key === key);
  return i >= 0 && (i < sesje.length - 1 || (chwila(sesje[i].data, sesje[i].od) || 0) > teraz);
}

/* ---------- belka ---------- */

/** Po ilu ms od pokazania belka znika. Zero: nie znika sama. */
export const czasBelki = (auto) => +auto ? +auto * 1000 + 1700 : 0;
/** Ile ms zostało belce po otwarciu panelu. null: nie znika sama. */
export const resztaBelki = (belkaDo, auto, teraz = Date.now()) => !belkaDo || !czasBelki(auto) ? null : Math.min(czasBelki(auto), Math.max(0, belkaDo - teraz));
