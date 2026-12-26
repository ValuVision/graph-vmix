// Rozmowa z programem lokalnym (Grafika vMix.exe)
import { naTekst } from './agenda.js';
const json = async (url, cialo) => {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: typeof cialo === 'string' ? cialo : JSON.stringify(cialo) });
  if (r.status === 204) return {};
  const o = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(o.blad || 'Program odpowiedział błędem ' + r.status + '.');
  return o;
};
const zTekstem = async (o) => ({ ...o, tekst: o.kod ? naTekst(o.tresc, o.typ) : '' });
export const siec = {
  start: () => fetch('/start').then((r) => r.json()),
  stan: (s) => json('/stan', s),
  dane: (s) => json('/dane', s),
  wyglad: (s) => json('/companion/wyglad', s),
  pobierz: (z) => json('/pobierz', z).then(zTekstem),
  wyrenderuj: (url) => json('/wyrenderuj', { url }).then(zTekstem),
  aktualizacja: (x) => json('/aktualizacja', x),
  koniec: () => json('/koniec', '{}'),
  async wgraj(blob, nazwa) {
    const r = await fetch('/logotypy?nazwa=' + encodeURIComponent(nazwa), { method: 'POST', body: blob }), o = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(o.blad || 'Nie udało się wgrać pliku.');
    return o.plik;
  },
  sluchaj(rola, id, na) {
    const e = new EventSource('/zdarzenia?rola=' + rola + '&id=' + id);
    e.addEventListener('stan', (x) => na.stan && na.stan(JSON.parse(x.data)));
    e.addEventListener('wyjscia', (x) => na.wyjscia && na.wyjscia(JSON.parse(x.data)));
    for (const pole of ['ekran1', 'ekran2']) e.addEventListener(pole, (x) => na[pole] && na[pole](JSON.parse(x.data)));
    e.addEventListener('aktualizacja', (x) => na.aktualizacja && na.aktualizacja(JSON.parse(x.data)));
    e.addEventListener('companion', () => na.companion && na.companion());
    e.addEventListener('polecenie', (x) => na.polecenie && na.polecenie(JSON.parse(x.data)));
    e.addEventListener('panel', (x) => na.panel && na.panel(x.data));
    e.onopen = () => na.lacze && na.lacze(true);
    e.onerror = () => na.lacze && na.lacze(false);
    return e;
  }
};
