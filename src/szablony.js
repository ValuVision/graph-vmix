// Szablony grafik: kolory całego zestawu i kształt belki z nazwiskiem. Same liczby, bez rysowania.
// c: akcent, b: tło, x: tekst. „lf” to dotychczasowy wygląd Leaders Forum i nie ma kolorów do zmiany.
const N = '#0c1b2e', W = '#ffffff', CIEMNY = '#14181f';
export const SZABLONY = [
  ['lf', 'Leaders Forum', '#d21732', W, '#4d4d4d'], ['plytka', 'Płytka', '#e5322d', N, W], ['belki', 'Dwie belki', '#e5322d', N, W], ['jasna', 'Jasna', '#1f6feb', W, CIEMNY], ['szklo', 'Szkło', '#ffffff', '#9fb8d0', W],
  ['foto', 'Ze zdjęciem', '#e5322d', N, W], ['logo', 'Z logo', '#0a7d5a', '#10151c', W], ['skos', 'Ukośna', '#f2a900', '#15181e', W], ['kapsula', 'Kapsuła', '#5b3df5', N, W], ['linia', 'Sama linia', '#e5322d', N, W],
  ['podkreslenie', 'Podkreślenie', '#f2a900', N, W], ['ramka', 'Ramka', '#ffffff', '#0b0d10', W], ['pelna', 'Pas na całą szerokość', '#e5322d', N, W], ['naglowek', 'Funkcja nad nazwiskiem', '#4fc3f7', '#0b0f15', W]
].map(([id, nazwa, c, b, x]) => ({ id, nazwa, c, b, x }));
const HEX = /^#[0-9a-f]{6}$/i;
/** Zapisany wybór zamienia na pełny szablon. Nieznany szablon albo zły kolor: wartość domyślna. */
export function jakiSzablon(z) {
  const s = SZABLONY.find((y) => y.id === (z && z.id)) || SZABLONY[0], k = (z && z.kolory && z.kolory[s.id]) || {};
  if (s.id === 'lf') return { ...s };
  const w = (n) => typeof k[n] === 'string' && HEX.test(k[n]) ? k[n].toLowerCase() : s[n]; return { ...s, c: w('c'), b: w('b'), x: w('x') };
}
const rgb = (k) => [1, 3, 5].map((i) => parseInt(k.slice(i, i + 2), 16));
export const zAlfa = (k, a) => 'rgba(' + rgb(k).join(', ') + ', ' + a + ')';
const jasnosc = (k) => { const [r, g, b] = rgb(k).map((v) => (v /= 255) <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)); return .2126 * r + .7152 * g + .0722 * b; };
export const kontrast = (a, b) => { const [m, d] = [jasnosc(a), jasnosc(b)].sort((x, y) => x - y); return (d + .05) / (m + .05); };
/** Pierwszy kolor, który da się przeczytać na podanym tle, a gdy żaden się nie nadaje, najlepszy z nich. Mały tekst potrzebuje większego kontrastu. */
const dosc = (ile, tlo, ...k) => k.find((x) => kontrast(x, tlo) >= ile) || [...k].sort((a, b) => kontrast(b, tlo) - kontrast(a, tlo))[0];
const czytelny = (tlo, ...k) => dosc(3, tlo, ...k);
/** Kolory pozostałych grafik. Pod logotypami partnerów tło jest zawsze białe. */
export function barwy(s) {
  if (s.id === 'lf') return { c: '#d21732', naC: '#fff', t: '#fff', x: '#4d4d4d', f: '#d21732', maly: '#d21732', linia: '#666', naB: '#4d4d4d', cB: '#d21732' };
  const x = czytelny(s.b, s.x, CIEMNY, W);
  return { c: s.c, naC: czytelny(s.c, W, CIEMNY), t: s.b, x, f: czytelny(s.b, s.c, x), maly: dosc(4.5, s.b, s.c, x), linia: zAlfa(x, .4), naB: '#22262d', cB: czytelny(W, s.c, '#22262d') };
}
export function inicjaly(imie) {
  const l = String(imie || '').split(/\s+/).filter((x) => /^\p{L}/u.test(x) && !/\.$|^(dr|prof|hab|inż|mgr)$/i.test(x));
  return (l.length > 1 ? [l[0], l[l.length - 1]] : l).map((x) => [...x][0].toLocaleUpperCase('pl')).join('');
}

/* ---------- kształt belki ---------- */
const IMIE = 52, OPIS = 29, LH = 60, LO = 39, MAX = 1100;
// Odległość linii pisma Lato od góry wiersza o danej wysokości
const pismo = (lh, px) => (lh - 1.2 * px) / 2 + .987 * px;
// [lewy, górny, prawy, dolny odstęp]
const ODST = { plytka: [41, 21, 42, 23], jasna: [38, 21, 42, 23], szklo: [42, 21, 42, 23], foto: [167, 21, 65, 23], logo: [181, 21, 42, 23], skos: [66, 21, 77, 23], kapsula: [65, 17, 65, 19], linia: [41, 21, 42, 23], podkreslenie: [0, 0, 19, 19], ramka: [43, 26, 47, 28], naglowek: [31, 21, 173, 23] };
/**
 * Układ belki dla jednej osoby: początek w lewym dolnym rogu, y ujemne w górę.
 * mierz(tekst, px, waga) zwraca szerokość, szer to szerokość kadru (potrzebna tylko pasowi na całą szerokość).
 * tla: prostokąty, teksty: wiersze. Każdy szablon ma stałą liczbę teł, więc przy zmianie osoby można je płynnie przesuwać.
 */
export function belka(s, o, mierz, szer = 1920) {
  const id = s.id, glowka = id === 'naglowek', pelna = id === 'pelna', imie = (o.imie || '').trim(), pola = [o.funkcja, o.firma].map((t) => (t || '').trim()).filter(Boolean);
  const px0 = glowka ? 23 : OPIS, waga = glowka ? 900 : 700, odst = glowka ? .07 : 0, duze = (t) => glowka ? t.toLocaleUpperCase('pl') : t;
  const dl = (t, px) => mierz(t, px, waga) + [...t].length * odst * px, scisnij = (w, px, max) => w > max ? Math.floor(px * max / w * 10) / 10 : px;
  const calosc = szer - 142, pxI = scisnij(mierz(imie, IMIE, 900), IMIE, pelna ? .6 * calosc : MAX), wI = Math.ceil(mierz(imie, pxI, 900));
  const maxO = pelna ? Math.max(100, calosc - wI - 38) : MAX, razem = duze(pola.join(', '));
  // Funkcja i firma w jednym wierszu, a gdy się nie mieszczą, w dwóch
  const wiersze = (dl(razem, px0) > maxO && pola.length > 1 ? pola.map(duze) : [razem]).filter(Boolean).map((t) => { const px = scisnij(dl(t, px0), px0, maxO); return { t, px, w: Math.ceil(dl(t, px)) }; });
  const maly = Math.min(...wiersze.map((w) => w.px)); wiersze.forEach((w) => { if (w.px > maly) Object.assign(w, { px: maly, w: Math.ceil(dl(w.t, maly)) }); });
  const n = wiersze.length, wO = Math.max(0, ...wiersze.map((w) => w.w)), tla = [], teksty = [];
  const tlo = (x, y, w, h, faza, styl, inne) => tla.push({ x, y, w, h, faza, styl, ...inne }), kol = (k) => 'background-color: ' + k;
  const napis = (t, x, y, px, lh, wg, kolor, moc = 1, od = 0) => teksty.push({ t, x, y, px, lh, waga: wg, kolor, moc, odst: od });
  if (pelna) {
    const h = 104, y = -h + 21, baza = y + pismo(LH, pxI), lh = n > 1 ? 34 : LO, px = (w) => n > 1 ? Math.min(w.px, 26) : w.px;
    tlo(0, -h, szer, h, 'tlo', kol(s.b)); tlo(0, -h, 27, h, 'akcent', kol(s.c));
    napis(imie, 84, y, pxI, LH, 900, s.x);
    wiersze.forEach((w, i) => napis(w.t, 84 + wI + 38, n > 1 ? -h + 18 + i * lh : baza - pismo(lh, w.px), px(w), lh, waga, s.x, .82));
    return { w: szer, h, tla, teksty };
  }
  if (id === 'belki') {
    const h2 = n ? n * LO + 17 : 0, h1 = LH + 17, h = h1 + h2;
    tlo(0, -h, wI + 62, h1, 'tlo', kol(s.c)); tlo(0, -h2, n ? wO + 62 : 0, h2, 'akcent', kol(s.b));
    napis(imie, 31, -h + 8, pxI, LH, 900, czytelny(s.c, s.x, W, CIEMNY)); wiersze.forEach((w, i) => napis(w.t, 31, -h2 + 8 + i * LO, w.px, LO, waga, s.x));
    return { w: Math.max(wI, wO) + 62, h, tla, teksty };
  }
  const [l, g, p, d] = ODST[id], hT = LH + n * LO, h = g + hT + d, w = l + Math.max(wI, wO) + p, CIEN = { cien: '0 2px 10px rgba(0, 0, 0, 0.8)' };
  let kolo = null, znak = null, bez = {};
  if (id === 'plytka') { tlo(0, -h, w, h, 'tlo', kol(s.b)); tlo(0, -h, 11, h, 'pion', kol(s.c)); }
  if (id === 'jasna') { tlo(0, -h, w, h, 'tlo', kol(s.b)); tlo(0, -10, w, 10, 'akcent', kol(s.c)); }
  if (id === 'szklo') tlo(0, -h, w, h, 'tlo', kol(zAlfa(s.b, .3)) + '; border: 2px solid ' + zAlfa(s.c, .35) + '; border-radius: 27px', { brzeg: 2 });
  if (id === 'foto') { tlo(71, -h, w - 71, h, 'tlo', kol(s.b) + '; border-radius: 0 96px 96px 0'); kolo = { r: 142, y: Math.round(-h / 2 - 71), t: inicjaly(imie), styl: kol('#33506c') + '; border: 7px solid ' + s.c }; }
  if (id === 'logo') { tlo(0, -h, 142, h, 'pion', kol(W)); tlo(142, -h, 8, h, 'pion', kol(s.c)); tlo(150, -h, w - 150, h, 'tlo', kol(s.b)); znak = { x: 14, y: Math.round(-h / 2 - 57), w: 114, h: 114 }; }
  if (id === 'skos') { tlo(21, -h, w - 21, h, 'tlo', kol(s.b), { skos: .2867 }); tlo(0, -h, 17 + .2867 * h, h, 'akcent', kol(s.c), { skos: .2867 }); }
  if (id === 'kapsula') tlo(0, -h, w, h, 'tlo', kol(s.c) + '; border-radius: 96px');
  if (id === 'linia') { tlo(0, -h, 11, h, 'pion', kol(s.c)); bez = CIEN; }
  if (id === 'podkreslenie') { tlo(0, -6, w, 6, 'akcent', kol(s.c)); bez = CIEN; }
  if (id === 'ramka') tlo(0, -h, w, h, 'tlo', kol(zAlfa(s.b, .45)) + '; border: 5px solid ' + s.c, { brzeg: 5 });
  if (id === 'naglowek') tlo(0, -h, w, h, 'tlo', 'background-image: linear-gradient(90deg, ' + zAlfa(s.b, 1) + ' ' + Math.max(62, 100 * (w - 230) / w).toFixed(1) + '%, ' + zAlfa(s.b, 0) + ' 100%)');
  const kI = id === 'kapsula' ? czytelny(s.c, s.x, W, CIEMNY) : s.x, yT = -h + g;
  if (glowka) { wiersze.forEach((v, i) => napis(v.t, l, yT + i * LO, v.px, LO, waga, s.c, 1, odst)); napis(imie, l, yT + n * LO, pxI, LH, 900, kI); }
  else { napis(imie, l, yT, pxI, LH, 900, kI); wiersze.forEach((v, i) => napis(v.t, l, yT + LH + i * LO, v.px, LO, waga, kI, .82)); }
  return { w, h, tla, teksty, kolo, znak, ...bez };
}
/** Tła w drodze między dwiema osobami: e od 0 do 1 */
export function posrednie(a, b, e) {
  const m = (x, y) => x + (y - x) * e; if (!a || e >= 1) return b;
  return { ...b, w: m(a.w, b.w), h: m(a.h, b.h), tla: b.tla.map((t, i) => ({ ...t, x: m(a.tla[i].x, t.x), y: m(a.tla[i].y, t.y), w: m(a.tla[i].w, t.w), h: m(a.tla[i].h, t.h) })) };
}
