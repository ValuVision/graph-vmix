// Odczyt sesji i prelegentów z agendy: z danych JSON albo z treści strony.
// Pola leadersforum.pl: imppld_tytul, timeFromString, timeToString, imppl_nazwaObsz, uz_imie, uz_nazwisko, uz_stanowisko, uzp_reprezentuje.
// Rozpoznawane są też typowe nazwy polskie i angielskie, więc inne agendy też mają szansę zadziałać.

const TZ = 'Europe/Warsaw';
const CZAS = /(?<!\d)([01]?\d|2[0-3])[:.]([0-5]\d)(?!\d)/;
const ZAKRES = /(?<!\d)([01]?\d|2[0-3])[:.]([0-5]\d)\s*(?:-|–|—|to|do)\s*([01]?\d|2[0-3])[:.]([0-5]\d)(?!\d)/;
const OBOK = /(?<!\d)([01]?\d|2[0-3])[:.]([0-5]\d)\W{1,5}([01]?\d|2[0-3])[:.]([0-5]\d)(?!\d)/; // „09:00 10:00” w dwóch polach obok siebie
const DATA_CYFR = /(?<!\d)(\d{1,2})[./](\d{1,2})[./](\d{4})(?!\d)/;
const wszystkie = (re) => new RegExp(re.source, 'g' + (re.flags.includes('i') ? 'i' : ''));
const MIES = {
  stycznia: 1, 'styczeń': 1, lutego: 2, luty: 2, marca: 3, marzec: 3, kwietnia: 4, 'kwiecień': 4, maja: 5, maj: 5, czerwca: 6, czerwiec: 6,
  lipca: 7, lipiec: 7, sierpnia: 8, 'sierpień': 8, 'września': 9, 'wrzesień': 9, 'października': 10, 'październik': 10, listopada: 11, listopad: 11, grudnia: 12, 'grudzień': 12,
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sept: 9, sep: 9, oct: 10, nov: 11, dec: 12
};
const NAZWY = Object.keys(MIES).sort((a, b) => b.length - a.length).join('|');

const obj = (x) => x !== null && typeof x === 'object';
const slownik = (x) => obj(x) && !Array.isArray(x);
const skalar = (x) => typeof x === 'string' || typeof x === 'number';
const ma = (s, lista) => lista.some((n) => s.includes(n));
const dwa = (n) => String(n).padStart(2, '0');
const jsonAlbo = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };

export function tekst(v) {
  if (slownik(v)) v = v.name ?? '';
  if (!skalar(v)) return '';
  let s = String(v).replace(/<br\s*\/?>|<\/p>/gi, ' ');
  if (/[<&]/.test(s)) s = new DOMParser().parseFromString(s.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ''), 'text/html').body.textContent;
  return s.replace(/[\s\u00a0]+/g, ' ').trim();
}

function klucz(d, dokl, frag = [], bez = []) {
  const low = {}; for (const k of Object.keys(d)) low[k.toLowerCase()] = k;
  for (const e of dokl) { const k = low[e.toLowerCase()]; if (k !== undefined && d[k] !== null && d[k] !== '') return k; }
  for (const [kl, k] of Object.entries(low)) if (ma(kl, frag) && !ma(kl, bez) && skalar(d[k]) && d[k] !== '') return k;
  return null;
}
const wez = (d, dokl, frag, bez) => { const k = klucz(d, dokl, frag, bez); return k === null ? '' : tekst(d[k]); };

function zChwili(ms, co) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(+ms)).map((x) => [x.type, x.value]));
  return co === 'data' ? `${p.year}-${p.month}-${p.day}` : `${p.hour}:${p.minute}`;
}
function rmd(r, m, d) {
  const x = new Date(Date.UTC(+r, +m - 1, +d));
  return x.getUTCFullYear() === +r && x.getUTCMonth() === +m - 1 && x.getUTCDate() === +d ? `${r}-${dwa(+m)}-${dwa(+d)}` : '';
}
const ISO_Z = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?Z$/;

/** RRRR-MM-DD albo pusty tekst */
export function data(v) {
  if (typeof v === 'number') return v > 1e11 ? zChwili(v, 'data') : '';
  if (typeof v !== 'string' || v.length > 400) return '';
  let m;
  if ((m = /\/Date\((-?\d+)/.exec(v))) return zChwili(m[1], 'data');
  if (ISO_Z.test(v)) return zChwili(Date.parse(v), 'data');
  if ((m = /(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v))) return rmd(m[1], m[2], m[3]);
  if ((m = DATA_CYFR.exec(v))) return rmd(m[3], m[2], m[1]);
  const low = v.toLowerCase(), rok = zChwili(Date.now(), 'data').slice(0, 4);
  if ((m = new RegExp(`(?<!\\d)(\\d{1,2})(?:st|nd|rd|th)?\\s+(${NAZWY})(?!\\p{L})\\.?(?:,?\\s+(\\d{4}))?`, 'u').exec(low))) return rmd(m[3] || rok, MIES[m[2]], m[1]);
  if ((m = new RegExp(`(?<!\\p{L})(${NAZWY})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?![\\d:])(?:,?\\s+(\\d{4}))?`, 'u').exec(low))) return rmd(m[3] || rok, MIES[m[1]], m[2]);
  return '';
}
/** GG:MM albo pusty tekst */
export function godzina(v) {
  if (typeof v !== 'string') return '';
  let m;
  if ((m = /\/Date\((-?\d+)/.exec(v))) return zChwili(m[1], 'czas');
  if (ISO_Z.test(v)) return zChwili(Date.parse(v), 'czas');
  if ((m = /T(\d{2}):(\d{2})/.exec(v))) return m[1] + ':' + m[2];
  return (m = CZAS.exec(v)) ? dwa(+m[1]) + ':' + m[2] : '';
}

/* ---------- dane JSON ---------- */

export function rozkoduj(t) {
  t = String(t).replace(/^\ufeff/, '').trim();
  if (!t || !'[{"'.includes(t[0])) return null;
  let d = jsonAlbo(t);
  if (typeof d === 'string') d = jsonAlbo(d);
  return obj(d) ? d : null;
}

export function sesje(d) { const out = []; idz(d, '', out, 0); return porzadek(out); }

function idz(o, ctx, out, gl) {
  if (!obj(o) || gl > 14) return;
  if (!Array.isArray(o)) {
    ctx = dataZ(o) || ctx;
    const typ = [].concat(o['@type'] || []).join(' ');
    if (!(obj(o.subEvent) && Object.keys(o.subEvent).length)) {
      let tytul = wez(o, ['imppld_tytul', 'tytul', 'title', 'sessionTitle', 'temat', 'topic'], ['tytul', 'title', 'temat'], ['sub', 'uz_', 'pod', 'seo', 'meta', 'id']);
      if (!tytul && typ.includes('Event') && o.name !== undefined) tytul = tekst(o.name);
      if (tytul) {
        const [od, doo] = godziny(o);
        if (od) {
          out.push({ surowe: idZ(o), tytul, data: ctx, od, do: doo,
            sala: wez(o, ['imppl_nazwaObsz', 'room', 'sala', 'location', 'miejsce', 'stage'], ['obsz', 'sala', 'room', 'location', 'miejsc', 'stage'], ['id']), ludzie: osoby(o) });
          return;
        }
      }
    }
  }
  for (const [k, w] of Object.entries(o)) {
    let v = w;
    if (typeof v === 'string' && v.length > 20 && /^\s*[[{]\s*["{[]/.test(v)) v = jsonAlbo(v);
    if (obj(v)) idz(v, (!Array.isArray(o) && /\d{4}/.test(k) ? data(k) : '') || ctx, out, gl + 1);
  }
}
function dataZ(d) {
  for (const [k, v] of Object.entries(d)) {
    const kl = k.toLowerCase();
    if (obj(v) || !ma(kl, ['date', 'data', 'dzien', 'day', 'start', 'from']) || ma(kl, ['creat', 'updat', 'modif', 'dodan', 'edyc', 'publi', 'birth'])) continue;
    const x = data(v); if (x) return x;
  }
  return '';
}
function godziny(d) {
  let od = '', doo = '';
  let k = klucz(d, ['timeFromString', 'timeFrom', 'godzinaOd', 'start', 'startTime', 'startDate', 'from', 'godzOd'], ['timefrom', 'godzod', 'godzinaod', 'starttime', 'time_from']);
  if (k !== null) od = godzina(d[k]);
  k = klucz(d, ['timeToString', 'timeTo', 'godzinaDo', 'end', 'endTime', 'endDate', 'to', 'godzDo'], ['timeto', 'godzdo', 'godzinado', 'endtime', 'time_to']);
  if (k !== null) doo = godzina(d[k]);
  if (!od) for (const [a, v] of Object.entries(d)) {
    if (typeof v !== 'string' || !ma(a.toLowerCase(), ['time', 'godz', 'hour'])) continue;
    const m = ZAKRES.exec(v); if (m) return [dwa(+m[1]) + ':' + m[2], dwa(+m[3]) + ':' + m[4]];
    od = od || godzina(v);
  }
  if (!od) for (const [a, v] of Object.entries(d)) if (typeof v === 'string' && /\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(v) && ma(a.toLowerCase(), ['start', 'from', 'date', 'data'])) { od = godzina(v.replace(' ', 'T')); break; }
  return [od, doo];
}
function idZ(d) {
  const low = {}; for (const k of Object.keys(d)) low[k.toLowerCase()] = k;
  for (const k of ['imppld_id', 'imppl_id', 'id', 'sessionid', '@id']) { const v = d[low[k]]; if (skalar(v) && String(v) !== '') return String(v); }
  return '';
}

/* ---------- osoby ---------- */

function osoby(s) {
  const zn = [], kop = { ...s };
  // Kolejność jak na stronie leadersforum.pl: grupy według prt_order, np. najpierw moderatorzy
  for (const [k, v] of Object.entries(kop)) if (Array.isArray(v) && slownik(v[0]) && v[0].prt_order !== undefined) kop[k] = v.map((p, i) => [p, i]).sort((a, b) => (+a[0].prt_order || 0) - (+b[0].prt_order || 0) || a[1] - b[1]).map((x) => x[0]);
  zbierz(kop, '', false, zn, 0);
  return scal(zn);
}
function scal(zn) {
  const out = new Map();
  for (const p of zn) {
    const id = p.imie.toLowerCase(), q = out.get(id);
    if (!q) { out.set(id, p); continue; }
    q.funkcja = q.funkcja || p.funkcja; q.firma = q.firma || p.firma; q.moderator = q.moderator || p.moderator;
  }
  return [...out.values()];
}
function zbierz(w, kl, mod, zn, gl) {
  if (!obj(w) || gl > 5) return;
  mod = mod || kl.includes('moder');
  if (!Array.isArray(w) && gl > 0) { const p = osoba(w, kl, mod); if (p) { zn.push(p); return; } }
  for (const [k, x] of Object.entries(w)) {
    let v = x;
    if (typeof v === 'string' && gl < 2 && v.length > 20 && /^\s*\[\s*{/.test(v)) v = jsonAlbo(v);
    if (obj(v)) zbierz(v, Array.isArray(w) ? kl : k.toLowerCase(), mod, zn, gl + 1);
  }
}
function osoba(d, lista, mod) {
  let imie = (wez(d, ['uz_imie', 'imie', 'imię', 'firstName', 'first_name', 'givenName']) + ' ' + wez(d, ['uz_nazwisko', 'nazwisko', 'lastName', 'last_name', 'surname', 'familyName'])).trim();
  const funkcja = wez(d, ['uz_stanowisko', 'stanowisko', 'funkcja', 'position', 'jobTitle', 'job_title', 'job'], ['stanowisk', 'jobtitle', 'position', 'funkcja'], ['id', 'order', 'sort']);
  const firma = wez(d, ['uzp_reprezentuje', 'reprezentuje', 'firma', 'company', 'organization', 'organisation', 'organizacja', 'instytucja', 'worksFor', 'affiliation'], ['reprezent', 'company', 'firma', 'organiz', 'organis', 'instytuc'], ['id', 'logo', 'url']);
  if (!imie) {
    imie = wez(d, ['fullName', 'full_name', 'imieNazwisko', 'imie_nazwisko', 'name']);
    const typ = [].concat(d['@type'] || []).join(' ');
    if (!ma(lista, ['speak', 'prelegent', 'panelis', 'person', 'people', 'gosc', 'guest', 'moder', 'performer', 'uczestni']) && typ !== 'Person' && !funkcja) return null;
  }
  if (!imie) return null;
  for (const [k, v] of Object.entries(d)) {
    const kl = k.toLowerCase();
    if (kl.includes('moder') && !obj(v) && ![null, false, 0, '', '0', 'false', 'False', 'nie', 'no'].includes(v)) mod = true;
    if (typeof v === 'string' && v.length < 30 && (kl === 'prt_nazwa' || ma(kl, ['rol', 'typ'])) && v.trim().toLowerCase().startsWith('moderator')) mod = true;
  }
  const tyt = wez(d, ['uz_tytul', 'tytulNaukowy', 'tytul_naukowy', 'degree', 'honorificPrefix']);
  if (tyt && !imie.toLowerCase().startsWith(tyt.toLowerCase())) imie = tyt + ' ' + imie;
  return { imie, funkcja, firma, moderator: !!mod };
}

/* ---------- strona HTML ---------- */

/** Dane JSON zaszyte w skryptach strony */
export function zaszyte(html) {
  let naj = [];
  for (const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    if (m[1].length < 60 || !/\d{1,2}:\d{2}/.test(m[1])) continue;
    for (const b of kawalki(m[1])) { const g = sesje(b); if (g.length > naj.length) naj = g; }
  }
  return naj;
}
function kawalki(js) {
  const cale = rozkoduj(js); if (cale) return [cale];
  const out = [], re = /[[{]\s*["{[]/g; let poz = 0;
  while (out.length < 40 && poz < js.length) {
    re.lastIndex = poz; const m = re.exec(js); if (!m) break;
    const st = m.index; let gl = 0, wn = false, kon = -1;
    for (let i = st; i < js.length; i++) {
      const c = js[i];
      if (wn) { if (c === '\\') i++; else if (c === '"') wn = false; }
      else if (c === '"') wn = true;
      else if (c === '{' || c === '[') gl++;
      else if ((c === '}' || c === ']') && --gl === 0) { kon = i; break; }
    }
    if (kon < 0) { poz = st + 1; if (js.length - st > 200000) break; continue; }
    const d = kon - st > 60 ? jsonAlbo(js.slice(st, kon + 1)) : null;
    if (obj(d)) { out.push(d); poz = kon + 1; } else poz = st + 1;
  }
  return out;
}

const rozdziel = (el) => { const w = el.ownerDocument.createTreeWalker(el, 4), t = []; while (w.nextNode()) t.push(w.currentNode.nodeValue); return t.join(' ').replace(/[\s\u00a0]+/g, ' ').trim(); };
const klasa = (el) => (el.getAttribute('class') || '') + ' ' + (el.id || '');
const poKlasie = (el, re) => { for (const n of el.querySelectorAll('[class]')) if (re.test(n.getAttribute('class'))) { const t = rozdziel(n); if (t) return t; } return ''; };
const NAGL = 'h1,h2,h3,h4,h5,h6,strong,b';

/** Gotowa treść strony: szukamy bloków z godziną i nagłówkiem */
export function zTresci(html) {
  if (html.length < 50) return [];
  const doc = new DOMParser().parseFromString(html.replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ''), 'text/html');
  const wyb = new Map();
  for (const el of doc.querySelectorAll('li,tr,article,div,section')) {
    if (/^(DIV|SECTION)$/.test(el.tagName) && !/agenda|session|sesj|item|event|program|punkt|slot/i.test(klasa(el))) continue;
    let p = el.parentNode, jest = false; while (p) { if (wyb.has(p)) { jest = true; break; } p = p.parentNode; } if (jest) continue;
    const t = rozdziel(el); if (t.length > 6000 || t.length < 8 || t.includes('{{')) continue;
    const cz = t.replace(wszystkie(DATA_CYFR), ' '), zak = (cz.match(wszystkie(ZAKRES)) || []).length, gdz = (cz.match(wszystkie(CZAS)) || []).length;
    if (!(zak === 1 || (zak === 0 && (gdz === 1 || (gdz === 2 && OBOK.test(cz)))))) continue;
    const h = [...el.querySelectorAll(NAGL)].find((x) => { const s = rozdziel(x); return s && !new RegExp('^\\s*(?:' + ZAKRES.source + '|' + CZAS.source + ')\\s*$').test(s); });
    if (h) wyb.set(el, [h, cz]);
  }
  // Data obowiązująca sesję to ostatnia data przed nią na stronie
  const out = [], w = doc.createTreeWalker(doc.body, 5); let biez = '';
  while (w.nextNode()) {
    const n = w.currentNode;
    if (n.nodeType === 3) { if (n.nodeValue.trim() && n.nodeValue.length < 80) biez = data(n.nodeValue.trim()) || biez; continue; }
    if (!wyb.has(n)) continue;
    const [h, cz] = wyb.get(n), m = ZAKRES.exec(cz) || OBOK.exec(cz), wlasna = data(poKlasie(n, /date|data|dzien|day/i));
    out.push({ surowe: '', tytul: rozdziel(h), data: wlasna || biez, od: m ? dwa(+m[1]) + ':' + m[2] : godzina(cz), do: m ? dwa(+m[3]) + ':' + m[4] : '', sala: poKlasie(n, /room|sala|stage|scena|location|miejsce/i), ludzie: osobyHtml(n) });
  }
  return porzadek(out);
}
function osobyHtml(el) {
  const l = [];
  for (const n of el.querySelectorAll('[class]')) {
    if (!/speaker|prelegent|panelist|moderator|guest|person/i.test(n.getAttribute('class'))) continue;
    let im = poKlasie(n, /name|nazwisk/i);
    if (!im) { const h = n.querySelector(NAGL); im = h ? rozdziel(h) : ''; }
    if (im && im.length < 120) l.push([n, im]);
  }
  return scal(l.filter(([n]) => !l.some(([x]) => x !== n && n.contains(x))).map(([n, imie]) => ({
    imie, funkcja: poKlasie(n, /position|stanowisk|role|job|funkcj/i), firma: poKlasie(n, /company|firma|organi[sz]|instytuc|represent|reprezent/i), moderator: /moderator/i.test(n.getAttribute('class')) })));
}

/* ---------- porządki ---------- */

function skrot(s) { let a = 0x811c9dc5, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619) >>> 0; b = (Math.imul(b, 33) + c) >>> 0; } return a.toString(36) + b.toString(36); }

export function porzadek(l) {
  const out = new Map();
  for (const s of l.slice().sort((a, b) => ((a.data || '9999') + a.od < (b.data || '9999') + b.od ? -1 : (a.data || '9999') + a.od > (b.data || '9999') + b.od ? 1 : 0))) {
    const { surowe, ...x } = s; let k = surowe ? 'id-' + skrot(surowe) : skrot(x.tytul.toLowerCase() + '|' + x.data + '|' + x.od);
    const q = out.get(k);
    if (q && (q.tytul !== x.tytul || q.od !== x.od || q.data !== x.data)) k = skrot(k + x.tytul + x.data + x.od);
    if (!out.has(k) || x.ludzie.length > out.get(k).ludzie.length) out.set(k, { ...x, key: k });
  }
  return [...out.values()];
}

/* ---------- pobieranie ---------- */

const host = (u) => { try { return new URL(u).host.replace(/^www\./, '').toLowerCase(); } catch (e) { return ''; } };
export const domena = host;

/**
 * Pobiera agendę. `siec` to { pobierz(zapytanie), wyrenderuj(url) } podane przez program lokalny.
 * Zwraca { sesje, zrodlo, jak } albo rzuca błąd z opisem dla operatora.
 */
export async function pobierzAgende(adres, siec, zapamietane, postep = () => {}) {
  const koniec = Date.now() + 60000;
  postep('Otwieram stronę…');
  const s = await siec.pobierz({ url: adres, nowa: true });
  if (!s.kod) throw new Error('Nie udało się otworzyć strony: ' + (s.blad || 'brak odpowiedzi') + '.');
  if (s.kod >= 400) throw new Error('Strona odpowiedziała błędem ' + s.kod + '. Sprawdź adres.');
  const baza = s.url || adres;
  const odtworz = async (z) => { const r = await siec.pobierz({ ...z, strona: baza }); const d = r.kod >= 200 && r.kod < 300 ? rozkoduj(r.tekst) : null; return d ? sesje(d) : []; };

  const d = rozkoduj(s.tekst); if (d) { const g = sesje(d); if (g.length) return { sesje: g, zrodlo: null, jak: 'dane' }; }
  postep('Szukam sesji…');
  const ep = modulLF(s.tekst, baza);
  if (ep) { const g = await odtworz(ep); if (g.length) return { sesje: g, zrodlo: ep, jak: 'dane agendy' }; }
  if (zapamietane && host(zapamietane.url) === host(baza)) { const g = await odtworz(zapamietane); if (g.length) return { sesje: g, zrodlo: zapamietane, jak: 'dane agendy' }; }
  const z = zaszyte(s.tekst); if (z.length) return { sesje: z, zrodlo: null, jak: 'dane w kodzie strony' };
  const t = zTresci(s.tekst); if (t.length > 1) return { sesje: t, zrodlo: null, jak: 'treść strony' };
  const o = await odkryj(s.tekst, baza, siec, odtworz, koniec); if (o) return o;
  postep('Otwieram stronę w ukrytej przeglądarce…');
  const w = await siec.wyrenderuj(adres);
  if (w.kod) { const a = zaszyte(w.tekst), b = zTresci(w.tekst), g = b.length >= a.length ? b : a; if (g.length) return { sesje: g, zrodlo: null, jak: 'treść strony' }; }
  if (t.length) return { sesje: t, zrodlo: null, jak: 'treść strony' };
  throw new Error('Strona się otworzyła, ale nie znalazłem na niej sesji z tytułem i godziną. Sprawdź, czy to adres samej agendy.');
}

// Moduł agendy systemu ExpoSupport, na którym działa leadersforum.pl. Zapytanie takie, jakie wysyła sama strona.
// Bez wcześniejszego wejścia na stronę (ciasteczko) zwraca pustą listę, dlatego strona jest pobierana pierwsza.
function modulLF(html, baza) {
  const m = /EventProgramV(\d+)/.exec(html); if (!m) return null;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const pole = (n) => doc.querySelector(`input[id$="EPv${m[1]}_${n}_prop"]`)?.getAttribute('value') || '';
  return { url: new URL(`/Ajax/ajsep.asmx/EventProgramV${m[1]}_GetData`, baza).href, metoda: 'POST', tresc: JSON.stringify({ onlyMy: false, paths: pole('paths'), sectors: pole('sectors'), types: pole('types'), key: '' }), naglowki: { 'Content-Type': 'application/json; charset=utf-8' } };
}

async function odkryj(html, baza, siec, odtworz, koniec) {
  const teksty = [], pliki = new Map(), dodaj = (u, w) => { try { u = new URL(u, baza).href; } catch (e) { return; } if (host(u) === host(baza) && !pliki.has(u)) pliki.set(u, w); };
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const src = /\bsrc\s*=\s*["']([^"']+)/i.exec(m[1]);
    if (!src) { if (m[2].trim()) teksty.push(m[2]); continue; }
    if (!/jquery|angular(?!.*(app|ctrl|controller))|bootstrap|moment|swiper|slick|recaptcha|polyfill|modernizr|fontawesome|gtm|analytics/i.test(src[1].split('/').pop())) dodaj(src[1].replace(/&amp;/g, '&'), /agenda|program|session|event/i.test(src[1]) ? 2 : /app|main|site|ctrl|controller|bundle/i.test(src[1]) ? 1 : 0);
  }
  for (const t of teksty) for (const m of t.matchAll(/["']((?:https?:\/)?\/[^"'\s]+\.js(?:\?[^"']*)?)["']/gi)) if (/agenda|program|session|event|schedule/i.test(m[1])) dodaj(m[1], 3);
  for (const [u] of [...pliki].sort((a, b) => b[1] - a[1]).slice(0, 12)) { if (Date.now() > koniec - 35000) break; const r = await siec.pobierz({ url: u, strona: baza }); if (r.kod === 200) teksty.push(r.tekst); }
  teksty.push(html.replace(/<script\b[\s\S]*?<\/script>|<a\b[^>]*>/gi, ''));
  let naj = null, n = 0;
  for (const c of kandydaci(teksty.join('\n;\n'), baza)) {
    if (n++ >= 20 || Date.now() > koniec - 15000) break;
    const sp = [{ url: c.url, metoda: 'GET' }];
    if (c.post) sp.unshift({ url: c.url, metoda: 'POST', tresc: '{}', naglowki: { 'Content-Type': 'application/json;charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest' } });
    for (const z of sp) { const g = await odtworz(z); if (g.length && (!naj || g.length > naj.sesje.length)) naj = { sesje: g, zrodlo: z, jak: 'dane agendy' }; if (g.length) break; }
    if (naj && naj.sesje.length > 2) break;
  }
  return naj;
}

// Adresy, które wyglądają na źródło agendy. Nigdy nie wywołujemy niczego, co coś zapisuje.
function kandydaci(kod, baza) {
  const zn = new Map(), b = new URL(baza), jez = (/^\/([a-z]{2}(?:-[a-z]{2})?)(\/|$)/i.exec(b.pathname) || [])[1];
  const dodaj = (u, post, bonus) => {
    u = u.replace('~/', '/').trim();
    if (!u || u.length > 220 || /[\s<>{}$]|^(#|data:|blob:|mailto:|javascript:)/i.test(u) || /\.(js|css|png|jpe?g|gif|svg|webp|html?|ico|woff2?|pdf|ics|mp4)(\?|$)/i.test(u)) return;
    const l = /^(https?:)?\/\//i.test(u) ? [new URL(u, baza).href] : (() => { const p = '/' + u.replace(/^[./]+/, ''); return [b.origin + p].concat(jez && !p.toLowerCase().startsWith('/' + jez.toLowerCase() + '/') ? [b.origin + '/' + jez + p] : []); })();
    l.forEach((x, i) => {
      if (host(x) !== host(baza) || x.replace(/\/$/, '') === baza.replace(/\/$/, '')) return;
      const y = new URL(x), og = (y.pathname + y.search).toLowerCase();
      if (!/agenda|session|sesj|program|schedule|harmonogram|event|panel/.test(og) || /add|delete|remove|usun|dodaj|regist|rejestr|login|logout|sign|save|zapisz|update|edit|fav|ulub|contact|send|submit|newsletter|cart|order|pay|vote|book|cancel|upload|ics|export/.test(og)) return;
      const pkt = bonus - i + (/agenda/.test(og) ? 4 : 0) + (/get|list|api|json|ashx|asmx/.test(og) ? 3 : 0), q = zn.get(x);
      if (!q || q.pkt < pkt) zn.set(x, { url: x, post: post || !!(q && q.post), pkt });
    });
  };
  for (const m of kod.matchAll(/(?:\$http|axios|\$|jQuery)\s*\.\s*(get|post|getJSON)\s*\(\s*(["'`])([^"'`]{3,220})\2/gi)) dodaj(m[3], m[1].toLowerCase() === 'post', 6);
  for (const m of kod.matchAll(/\burl\s*:\s*(["'`])([^"'`]{3,220})\1/gi)) dodaj(m[2], /(?:method|type)\s*:\s*["']post/i.test(kod.slice(Math.max(0, m.index - 160), m.index + 260)), 5);
  for (const m of kod.matchAll(/\bfetch\s*\(\s*(["'`])([^"'`]{3,220})\1([\s\S]{0,200})/gi)) dodaj(m[2], /method\s*:\s*["']post/i.test(m[3]), 5);
  for (const m of kod.matchAll(/["'`]((?:https?:\/\/|~?\/|api\/)[A-Za-z0-9_\-./?=&%:]{3,200})["'`]/g)) dodaj(m[1], false, 0);
  return [...zn.values()].sort((a, c) => c.pkt - a.pkt);
}

/** Tekst odpowiedzi w dobrym kodowaniu (starsze polskie strony bywają w ISO-8859-2 lub Windows-1250) */
export function naTekst(b64, typ = '') {
  const b = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  let k = (/charset=["']?([\w-]+)/i.exec(typ) || [])[1];
  if (!k) k = (/<meta[^>]+charset=["']?([\w-]+)/i.exec(new TextDecoder('latin1').decode(b.subarray(0, 4096))) || [])[1];
  try { return new TextDecoder(k || 'utf-8').decode(b); } catch (e) { return new TextDecoder().decode(b); }
}
