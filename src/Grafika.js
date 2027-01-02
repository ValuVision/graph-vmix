// Grafiki na wizję. Ten sam kod rysuje podgląd w panelu, wyjście dla vMix i drugi ekran.
import { h, Fragment } from 'preact';
import { Rysunek } from './Rysunek.js';
import { LOGO } from './logo.js';
import { jakiSzablon, barwy, belka, posrednie } from './szablony.js';
import szablon from './Grafika.tpl.html';
import tplBelka from './Belka.tpl.html';

export const NAPISY = { partner: 'Partner sesji', sklad: 'W tej rozmowie', nastepna: 'Następna sesja', za: 'Zaczynamy za', start: 'Początek' };
const PUSTA = { imie: '', funkcja: '', firma: '' }, BRAK = { nazwa: '', plik: '' }, PUSTY = { napis: '', nazwa: '', plik: '' }, SESJA = { tytul: '', od: '', do: '', sala: '', ludzie: [] };
const wej = (t) => 1 - Math.pow(1 - t, 3), wyj = (t) => t * t * t, lin = (t) => t;
// [opóźnienie, długość, krzywa]. LOGO: wejście i zejście samego logo. BELKA: rozwinięcie z logo i zwinięcie do logo.
const LOGO_IN = { pasek: [0, .25, wej], slad: [.08, .35, wej], biala: [.18, .4, wej], ptak: [.2, .75, wej], l: [.3, .35, wej], f: [.38, .35, wej], eaders: [.5, .4, wej], orum: [.58, .4, wej], kreska: [.7, .2, lin], poland: [.8, .4, wej] };
const LOGO_OUT = { ptak: [0, .6, wyj], logo: [.1, .2, lin], biala: [.2, .3, wyj], slad: [.3, .3, wyj], pasek: [.54, .2, wyj] };
const BELKA_IN = { slad: [0, .5, wej], biala: [.14, .6, wej], linia: [.4, .5, wej], imie: [.5, .45, wej], funkcja: [.65, .4, wej], firma: [.75, .4, wej] };
const BELKA_OUT = { imie: [0, .25, wyj], firma: [0, .22, wyj], funkcja: [.05, .22, wyj], linia: [.15, .25, wyj], biala: [.28, .35, wyj], slad: [.4, .35, wyj] };
const PAS_IN = { slad: [0, .4, wej], biel: [.12, .45, wej], napis: [.4, .35, wej], kreska: [.5, .35, wej], logo: [.55, .45, wej] };
const PAS_OUT = { logo: [0, .22, wyj], napis: [.05, .22, wyj], kreska: [.05, .2, wyj], biel: [.2, .3, wyj], slad: [.3, .3, wyj] };
// Partnerzy wydarzenia: płytka wielkości płytki z logo, wjeżdża od prawej, jak jej lustrzane odbicie
const KW_IN = { cien: [.1, .4, lin], slad: [0, .45, wej], biel: [.14, .45, wej], napis: [.36, .4, wej], logo: [.48, .45, wej] };
const KW_OUT = { logo: [0, .22, wyj], napis: [.05, .22, wyj], biel: [.16, .3, wyj], cien: [.2, .25, lin], slad: [.3, .3, wyj] };
// Pasek partnerów: na całą szerokość, wyjeżdża z dolnej krawędzi
const WS_IN = { slad: [0, .5, wej], biel: [.1, .5, wej], tresc: [.32, .55, wej] };
const WS_OUT = { tresc: [0, .25, wyj], biel: [.1, .35, wyj], slad: [.2, .35, wyj] };
const WS_H = 176, PRZEWIN = .8, plynnie = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2;
// Belka i logo w nowych szablonach: akcent, za nim tło, na końcu tekst; schodzą w odwrotnej kolejności
const NB_IN = { akcent: [0, .35, wej], tlo: [.12, .6, wej], kolo: [0, .5, wej], tekst: [.38, .45, wej] };
const NB_OUT = { tekst: [0, .2, wyj], tlo: [.1, .4, wyj], kolo: [.25, .3, wyj], akcent: [.3, .25, wyj] };
const NL_IN = { tlo: [0, .5, wej], znak: [.3, .4, wej] }, NL_OUT = { znak: [0, .2, wyj], tlo: [.1, .35, wyj] };
const ZIN = { napis: [0, .35, wej], imie: [0, .35, wej], funkcja: [.08, .35, wej], firma: [.16, .35, wej], logo: [.05, .4, wej] };
/** Ekran dowolnego rozmiaru: grafiki mają wielkość jak na 1920 x 1080, a belka i pasek trzymają się swoich krawędzi. */
export const miara = (ek) => { const W = (ek && +ek.w) || 1920, H = (ek && +ek.h) || 1080, k = Math.min(W / 1920, H / 1080); return { W, H, k, w: W / k, h: H / k }; };
/** Kilku partnerów sesji: który jest teraz i za ile sekund zmiana. Liczone od wspólnej chwili (od), więc wszystkie ekrany i podglądy zmieniają logo razem. */
export const kolejka = (ile, co, z) => { const dl = Math.max(1, +co || 5) * 1000, d = Date.now() - ((z && z.od) || 0), n = Math.floor(d / dl); return { i: ile ? ((((z && z.i) || 0) + n) % ile + ile) % ile : 0, za: ((n + 1) * dl - d) / 1000 }; };
/** Pasek partnerów: każda kategoria to jedna strona, a przy ponad 16 logotypach kilka stron */
export const stronyPaska = (l) => {
  const out = []; for (const p of l || []) { const o = out[out.length - 1]; if (o && o.napis === p.napis) o.loga.push(p); else out.push({ napis: p.napis, loga: [p] }); }
  return out.flatMap(({ napis, loga }) => { const n = Math.ceil(loga.length / 16), ile = Math.ceil(loga.length / n); return Array.from({ length: n }, (_, i) => ({ napis, loga: loga.slice(i * ile, i * ile + ile) })); });
};
/** Przebieg paska: od = logo LF schodzi, start = pasek wjeżdża, potem każda strona po „co” sekund i koniec */
export const przebieg = (w, stron) => { if (!w || !stron) return { zajete: false, on: false, koniec: 0, nr: 0, za: 0 }; const t = Date.now(), dl = Math.max(1, +w.co || 6) * 1000, koniec = w.start + stron * dl, on = t >= w.start && t < koniec, nr = Math.floor((t - w.start) / dl); return { zajete: t < koniec, on, koniec, nr, za: t >= koniec ? 0 : (t < w.start ? w.start - t : w.start + (nr + 1) * dl - t) / 1000 }; };
const krok = (d, t) => d[2](Math.min(1, Math.max(0, (t - d[0]) / d[1])));
const zLewej = (v) => v >= 1 ? 'none' : 'inset(0 ' + (100 - 100 * v) + '% 0 0)';
const zGory = (v) => v >= 1 ? 'none' : 'inset(0 0 ' + (100 - 100 * v) + '% 0)';
const zPrawej = (v) => v >= 1 ? 'none' : 'inset(0 0 0 ' + (100 - 100 * v) + '%)';
const rozne = (a, b) => a !== b && JSON.stringify(a) !== JSON.stringify(b);
const NAZWY = ['wstega', 'belka', 'pasek', 'temat', 'sklad', 'kwadrat', 'nastepna'];
export class Grafika extends Rysunek {
  widok(v) { return szablon(v); }
  constructor(props) {
    super(props);
    this.strony = stronyPaska(props.tablica); this.a = {}; NAZWY.forEach((n) => { this.a[n] = { on: this.chce(n), t: -1e9 }; });
    this.sz = jakiSzablon(props.szablon); this.a.plyta = { on: this.chcePlyte(), t: -1e9 };
    this.kto = { teraz: props.osoba || PUSTA, przed: null, t: -1e9 };
    this.czyj = { teraz: props.partner || BRAK, przed: null, t: -1e9 };
    this.sesja = { teraz: props.sesja || SESJA, przed: null, t: -1e9 };
    this.czyj.teraz = this.partner().teraz; this.tab = { teraz: this.zTablicy().teraz, przed: null, t: -1e9 }; this.nag = { teraz: this.tab.teraz.napis, przed: null, t: -1e9 };
    this.ws = { teraz: this.strony[przebieg(props.wstega, this.strony.length).nr] || null, przed: null, t: -1e9 };
    this.blysk = (el) => {
      if (this.bl) { this.bl.cancel(); this.bl = null; }
      if (el && el.animate && !this.spokoj()) this.bl = el.animate([{ transform: 'translateY(-214px)' }, { transform: 'translateY(214px)' }], { duration: 2500, iterations: Infinity });
    };
  }
  spokoj() { return !this.props.zawsze && typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches; }
  // Pasek partnerów zajmuje dół kadru: logo, belka i płytka czekają, aż zjedzie
  chce(n) {
    if (n === 'wstega') return przebieg(this.props.wstega, this.strony.length).on;
    if (n === 'logo' || n === 'belka' || n === 'kwadrat') { const z = this.a.wstega; if (z.on || this.teraz() - z.t < .5 || przebieg(this.props.wstega, this.strony.length).zajete) return false; }
    return !!this.props[n];
  }
  // W Leaders Forum belka wyjeżdża z logo. W nowych szablonach logo stoi osobno, a „Z logo” ma je w belce.
  chcePlyte() { const b = this.a.belka.on; return this.sz.id === 'lf' ? this.chce('logo') || b : this.chce('logo') && !(b && this.sz.id === 'logo'); }
  teraz() { return this.props.zegar ? this.props.zegar.t : performance.now() / 1000; }
  componentDidMount() { this.zyje = true; if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => this.zyje && this.forceUpdate()); this.zgraj(); }
  componentDidUpdate() { this.zgraj(); }
  componentWillUnmount() { this.zyje = false; cancelAnimationFrame(this.raf); clearTimeout(this.sek); clearTimeout(this.zmianaP); }
  partner() {
    const l = this.props.partnerzy || []; if (l.length < 2) return { teraz: this.props.partner || BRAK, za: 0 };
    const { i, za } = kolejka(l.length, this.props.coIle, this.props.kolej); return { teraz: l[i], za };
  }
  // Partnerzy wydarzenia: nagłówek grupy i logo, po kolei przez wszystkie grupy
  zTablicy() { const l = this.props.tablica || [], { i, za } = kolejka(l.length, this.props.coIleK, this.props.kolejK); return { teraz: l[i] || PUSTY, za: l.length > 1 ? za : 0 }; }
  zgraj() {
    const t = this.teraz(), o = this.props.osoba || PUSTA, belka = this.a.belka.on, pas = this.a.pasek.on, kwa = this.a.kwadrat.on;
    let ruch = false; this.strony = stronyPaska(this.props.tablica);
    NAZWY.forEach((n) => { const w = this.chce(n); if (w !== this.a[n].on) { this.a[n] = { on: w, t }; ruch = true; } });
    const { teraz: r, za } = this.partner(); clearTimeout(this.zmianaP);
    const { teraz: w, za: zaK } = this.zTablicy(), ws = this.a.wstega, pb = przebieg(this.props.wstega, this.strony.length), nast = Math.min((this.a.pasek.on && za) || 1e6, (this.a.kwadrat.on && zaK) || 1e6, pb.za || 1e6, !ws.on && t - ws.t < .5 ? .5 - (t - ws.t) : 1e6); if (nast < 1e6) this.zmianaP = setTimeout(() => this.zyje && this.forceUpdate(), nast * 1000 + 4);
    // Zmiana szablonu to zwykłe cięcie: logo i belka od razu stoją na swoim miejscu
    const sz = jakiSzablon(this.props.szablon); if (sz.id !== this.sz.id) { this.sz = sz; this.a.plyta = { on: this.chcePlyte(), t: -1e9 }; this.a.belka.t = this.a.belka.on ? -1e9 : this.a.belka.t; this.forceUpdate(); }
    // Logo jest na ekranie, gdy jest włączone albo gdy wyjeżdża z niego belka
    const plyta = this.chcePlyte(), lf = sz.id === 'lf';
    if (plyta !== this.a.plyta.on) {
      this.a.plyta = { on: plyta, t: plyta || !belka || !lf ? t : t + .62 };
      if (lf && plyta && this.a.belka.on) this.a.belka.t = t + .75;
      ruch = true;
    }
    if (rozne(o, this.kto.teraz) && this.a.belka.on) { this.kto = belka ? { teraz: o, przed: this.kto.teraz, t } : { teraz: o, przed: null, t: -1e9 }; ruch = true; }
    if (rozne(r, this.czyj.teraz) && (this.a.pasek.on || (!pas && t - this.a.pasek.t > .7))) { this.czyj = pas && this.a.pasek.on ? { teraz: r, przed: this.czyj.teraz, t } : { teraz: r, przed: null, t: -1e9 }; ruch = true; }
    if (ws.on) { const g = this.strony[pb.nr] || this.ws.teraz; if (ws.t === t) this.ws = { teraz: g, przed: null, t: -1e9 }; else if (rozne(g, this.ws.teraz)) { this.ws = { teraz: g, przed: this.ws.teraz, t }; ruch = true; } }
    if (rozne(w, this.tab.teraz) && (this.a.kwadrat.on || (!kwa && t - this.a.kwadrat.t > .7))) {
      const widac = kwa && this.a.kwadrat.on;
      if (w.napis !== this.nag.teraz) this.nag = widac ? { teraz: w.napis, przed: this.nag.teraz, t } : { teraz: w.napis, przed: null, t: -1e9 };
      this.tab = widac ? { teraz: w, przed: this.tab.teraz, t } : { teraz: w, przed: null, t: -1e9 }; ruch = true;
    }
    // Tytuł i lista zostają na ekranie przy zmianie sesji: stare schodzą, wjeżdżają nowe
    const nowa = this.props.sesja || SESJA;
    if (nowa.id !== this.sesja.teraz.id) { const trwa = this.a.temat.on || this.a.sklad.on || this.a.temat.t === t || this.a.sklad.t === t; this.sesja = trwa ? { teraz: nowa, przed: this.sesja.teraz, t } : { teraz: nowa, przed: null, t: -1e9 }; ruch = ruch || trwa; } else this.sesja.teraz = nowa;
    if (ruch) { this.koniec = t + 2.8; if (!this.gra) { this.gra = true; this.klatka(); } }
    clearTimeout(this.sek);
    if (this.a.nastepna.on) this.sek = setTimeout(() => this.zyje && this.forceUpdate(), 500);
  }
  klatka() {
    if (this.props.zegar) return; // klatki odmierza rysowanie dla NDI i Spout
    this.raf = requestAnimationFrame(() => {
      if (!this.zyje) return;
      this.gra = this.teraz() < this.koniec && !this.spokoj();
      this.forceUpdate();
      if (this.gra) this.klatka();
    });
  }
  tyk() { if (this.bl) { this.bl.pause(); this.bl.currentTime = this.teraz() * 1000 % 2500; } if (!this.gra) return; this.gra = this.teraz() < this.koniec; this.forceUpdate(); }
  rozmiar(txt, px, waga, max = 906) {
    if (!this.ctx) this.ctx = document.createElement('canvas').getContext('2d');
    this.ctx.font = waga + ' ' + px + 'px Lato, sans-serif';
    const w = this.ctx.measureText(txt || '').width;
    return w > max ? Math.floor(px * max / w * 10) / 10 : px;
  }
  ktoraSesja(n) {
    const a = this.a[n], z = this.sesja, d = this.teraz() - z.t;
    if (!z.przed || this.spokoj()) return { s: z.teraz, a };
    if (!a.on && a.t === z.t) return { s: z.przed, a };
    if (!a.on || a.t >= z.t) return { s: z.teraz, a };
    return d < .6 ? { s: z.przed, a: { on: false, t: z.t } } : { s: z.teraz, a: { on: true, t: z.t + .6 } };
  }
  miejsce(l, miejsca) {
    const wys = (f) => l.reduce((a, o) => { const w = (t, px, waga) => { if (!t) return 0; this.rozmiar('', px, waga); return Math.ceil(this.ctx.measureText(t).width / 470); }; return a + 20 * f + w(o.imie, 30 * f, 900) * 34.5 * f + w(o.firma, 23 * f, 700) * 30 * f; }, 0);
    let f = 1; while (f > 0.5 && wys(f) > miejsca) f -= 0.04;
    return { p: 10 * f, f1: 30 * f, f2: 23 * f };
  }
  // Prosta plansza: czerwień, za nią biel, potem tekst
  plansza(n, os, a = this.a[n]) {
    const t = this.spokoj() ? 1e9 : this.teraz() - a.t;
    const v = (d1, w1, d2, w2) => a.on ? krok([d1, w1, wej], t) : 1 - krok([d2, w2, wyj], t);
    return { slad: os(v(0, .5, .22, .35)), biel: os(v(.14, .6, .1, .35)), tekst: v(.5, .4, 0, .15), linia: zLewej(v(.55, .6, 0, .2)), v, t };
  }
  // Belka i logo w nowym szablonie
  nowaBelka(sz, m, u, zo, now, cisza) {
    const A = this.a, post = (st, we, wy) => { const t = cisza ? 1e9 : now - st.t; return (k) => st.on ? krok(we[k], t) : 1 - krok(wy[k], t); }, p = post(A.belka, NB_IN, NB_OUT), g = post(A.plyta, NL_IN, NL_OUT);
    const szer = m.w / u.bs, mierz = (t, px, waga) => { this.rozmiar('', px, waga); return this.ctx.measureText(t).width; }, uloz = (o) => belka(sz, o, mierz, szer);
    const k = this.kto, zt = cisza ? 1e9 : now - k.t, trwa = A.belka.on && k.przed && k.t >= A.belka.t, stary = trwa && zt < .22, b = uloz(zo.kto), nowy = trwa ? uloz(k.teraz) : b, w = posrednie(trwa && uloz(k.przed), nowy, trwa ? plynnie(krok([.1, .5, lin], zt)) : 1);
    // Przy zmianie osoby tło zostaje i zmienia szerokość, a podmienia się tylko tekst
    const tekst = !trwa ? p('tekst') : stary ? 1 - krok([0, .2, wyj], zt) : krok([.05, .4, wej], zt - .22), z = (v) => Math.round(v * 100) / 100, pelna = sz.id === 'pelna', dolPasa = Math.max(0, u.by); // pas stoi na krawędzi kadru i nie schodzi niżej
    const klip = { tlo: (v) => zLewej(v), akcent: (v) => zLewej(v), pion: (v) => zGory(v) };
    return {
      n: {
        lewo: pelna ? 0 : 84, dol: pelna ? m.h : m.h - 56, dolL: m.h - 56, grupa: 'translate(' + z(pelna ? 0 : u.bx + 214 * u.bs * g('tlo')) + 'px,' + -(pelna ? dolPasa : u.by) + 'px) scale(' + u.bs + ')', widac: p('akcent') <= 0 && p('tlo') <= 0 ? 'hidden' : 'visible',
        tla: w.tla.map((t, i) => { const s = (t.skos || 0) * t.h; return { key: i, x: z(t.x), y: z(t.y), w: z(t.w), h: z(t.h), wew: z(Math.max(0, t.w - 2 * (t.brzeg || 0))), wys: z(Math.max(0, t.h - 2 * (t.brzeg || 0))), styl: t.styl, klip: klip[t.faza](p(t.faza === 'tlo' ? 'tlo' : 'akcent')), ksztalt: s ? 'polygon(' + z(s) + 'px 0px, ' + z(t.w) + 'px 0px, ' + z(t.w - s) + 'px ' + z(t.h) + 'px, 0px ' + z(t.h) + 'px)' : 'none' }; }),
        znak: b.znak && { ...b.znak, moc: p('tekst') }, kolo: b.kolo && { ...b.kolo, y: Math.round(-w.h / 2 - 71), moc: trwa ? tekst : 1, skala: Math.max(.02, p('kolo')), widac: p('kolo') <= .02 ? 'hidden' : 'inherit' },
        teksty: b.teksty.map((t, i) => ({ ...t, key: i, y: z(t.y + b.h), cien: b.cien || 'none', moc: z(t.moc * tekst), dy: z(24 * (1 - tekst)) })),
        // Tekst nie wychodzi poza tło, gdy ono dopiero rośnie. Bez tła nie ma czego pilnować.
        ramka: { y: -b.h, w: z(w.w), h: b.h, klip: b.cien || (p('tlo') >= 1 && !trwa) ? 'none' : zLewej(Math.min(.9999, p('tlo'))) },
        grupaL: 'translate(' + u.bx + 'px,' + z(-u.by - (pelna ? Math.max(0, dolPasa + 104 * u.bs - 32 - u.by) * p('tlo') : 0)) + 'px) scale(' + u.bs + ')', plyta: { widac: g('tlo') <= 0 ? 'hidden' : 'visible', klip: zLewej(g('tlo')), moc: g('znak') }
      }
    };
  }
  renderVals() {
    const m = miara(this.props.ekran), w = this.props.uklad || {}, u = { by: w.by || 0, bx: w.bx || 0, bs: (w.bs || 100) / 100, py: w.py || 0, px: w.px || 0, ps: (w.ps || 100) / 100, tx: w.tx || 0, ty: w.ty || 0, ts: (w.ts || 100) / 100, lx: w.lx || 0, ly: w.ly || 0, ls: (w.ls || 100) / 100, kx: w.kx || 0, ky: w.ky || 0, ks: (w.ks || 100) / 100, wy: w.wy || 0, ws: (w.ws || 100) / 100 };
    const cisza = this.spokoj(), now = this.teraz(), A = this.a;
    const post = (st, we, wy) => { const t = cisza ? 1e9 : now - st.t; return (k) => st.on ? (we[k] ? krok(we[k], t) : 1) : (wy[k] ? 1 - krok(wy[k], t) : 1); };
    const g = post(A.plyta, LOGO_IN, LOGO_OUT), p = post(A.belka, BELKA_IN, BELKA_OUT), q = post(A.pasek, PAS_IN, PAS_OUT), c = post(A.kwadrat, KW_IN, KW_OUT), d = post(A.wstega, WS_IN, WS_OUT);
    const zmiana = (kto, st, f) => {
      const zt = cisza ? 1e9 : now - kto.t, trwa = st.on && kto.przed && kto.t >= st.t, stary = trwa && zt < .22;
      return { kto: stary ? kto.przed : kto.teraz, v: (k) => !trwa ? f(k) : stary ? 1 - krok([0, .2, wyj], zt) : krok(ZIN[k], zt - .22) };
    };
    const zo = zmiana(this.kto, A.belka, p), zr = zmiana(this.czyj, A.pasek, q), zk1 = zmiana(this.tab, A.kwadrat, c), zk2 = zmiana({ teraz: { napis: this.nag.teraz }, przed: this.nag.przed && { napis: this.nag.przed }, t: this.nag.t }, A.kwadrat, c), os = zo.kto, tekst = zo.v;
    const L = 1 - g('l'), F = 1 - g('f'), pt = 1 - g('ptak');
    const szer = (k) => 'inset(0 ' + (1200 - 246 * g(k) - 954 * p(k)).toFixed(1) + 'px 0 0)';
    const cien = 1200 - 246 * g('slad') - 954 * p('slad'), skok = cisza ? 0 : Math.max(0, Math.min(1, (now - A.belka.t) / .7));
    const zt = this.ktoraSesja('temat'), zk = this.ktoraSesja('sklad'), T = this.plansza('temat', zLewej, zt.a), K = this.plansza('sklad', zPrawej, zk.a), N = this.plansza('nastepna', zLewej);
    const ses = zt.s, ludzie = zk.s.ludzie || [], podPaskiem = A.pasek.on ? Math.max(0, Math.round(u.py + 150 * u.ps - 150)) : 0, dal = this.props.dalej || SESJA, nap = { ...NAPISY, ...(this.props.napisy || {}) }, zn = this.props.znakLogo || {};
    const pasH = Math.round(WS_H * u.ws), pasG = m.h - pasH - u.wy; // pasek partnerów: wysokość i górna krawędź
    // Lista panelistów robi miejsce płytce partnerów, jeśli stoją w tej samej kolumnie
    // „Pas na całą szerokość” podnosi płytkę partnerów, żeby jej nie zasłonić
    const sz = jakiSzablon(this.props.szablon), lf = sz.id === 'lf', wgore = sz.id === 'pelna' && u.by < u.ky + 214 * u.ks ? Math.max(0, Math.max(0, u.by) + 104 * u.bs - 32 - u.ky) * (A.belka.on ? krok(NB_IN.tlo, cisza ? 1e9 : now - A.belka.t) : 1 - krok(NB_OUT.tlo, cisza ? 1e9 : now - A.belka.t)) : 0;
    const lista = (dol, pas2) => (dol - 214 - podPaskiem - u.ly) / u.ls - pas2, obok = u.kx + 246 * u.ks <= u.lx || u.lx + 540 * u.ls <= u.kx, calosc = lista(m.h, 126), mniej = (dol, ile) => calosc + (Math.min(calosc, lista(dol, 110)) - calosc) * ile, miejsca = Math.min(mniej(pasG, d('slad')), obok ? calosc : mniej(m.h - 270 - u.ky - wgore + 214 * (1 - u.ks), c('slad')));
    // Pasek partnerów: strony przewijają się w górę
    const wz = this.ws, pt2 = cisza || !wz.przed ? 1 : plynnie(Math.min(1, (now - wz.t) / PRZEWIN)), linia = Math.round(11 * u.ws), wsH = pasH - linia, hs = u.ws > 1 ? 1 + .35 * (u.ws - 1) : u.ws, odX = Math.round(84 + 306 * hs), cale = m.w - 84 - odX;
    // Ile rzędów logotypów: domyślnie jeden do ośmiu, a przy większym pasku tyle, żeby logotypy naprawdę urosły
    const rzedy = (n) => {
      const uloz = (rz) => { const w1 = Math.ceil(n / rz), szer = Math.max(40, Math.min(320 * u.ws, Math.floor(cale / w1) - (n > 4 ? 44 : 56))), wys = rz === 1 ? .58 * wsH : (.8 * wsH - 16 * u.ws * (rz - 1)) / rz; return { rz, w1, szer: Math.floor(szer), wys: Math.floor(wys), ile: Math.min(szer / 3.4, wys) }; };
      let a = uloz(n > 8 ? 2 : 1); if (u.ws > 1.1) for (let rz = a.rz + 1; rz <= Math.min(4, n); rz++) { const b = uloz(rz); if (b.ile > 1.1 * a.ile) a = b; } return a;
    };
    const strona = (g, dy, key) => { const { rz, w1, szer, wys } = rzedy(g.loga.length); return { key, l1: g.napis.split(' ')[0], l2: g.napis.split(' ').slice(1).join(' '), dy, szer, wys, rzedy: Array.from({ length: rz }, (_, i) => ({ key: i, loga: g.loga.slice(i * w1, i * w1 + w1).map((p, j) => ({ ...p, key: j })) })) }; };
    const sek = dal.start ? Math.ceil((dal.start - Date.now()) / 1000) : -1, licz = sek >= 0 && sek < 12 * 3600, dw = (x) => String(x).padStart(2, '0');
    const kolory = barwy(sz), caly = zn.uklad === 'caly';
    return {
      lf, q: kolory, nowa: lf ? null : tplBelka({ q: kolory, ...this.nowaBelka(sz, m, u, zo, now, cisza) }), planszaCzesci: lf && !caly, planszaCaly: lf && caly, planszaPlyta: !lf,
      e: { w: m.w, h: m.h, dol: m.h - 1080, kwadrat: m.h - 270, plansza: 1 - d('slad') * Math.max(0, m.h - pasG) / m.h, srodek: (m.h - 1080) / 2, ptak: m.w - 790, tekst: m.w - 280, linia: m.w - 140 },
      blysk: this.blysk, nap, znakCzesci: zn.uklad !== 'caly', znakCaly: zn.uklad === 'caly', znakCss: '.znak{background-repeat:no-repeat;background-image:url("' + (zn.plik || LOGO) + '")}',
      dalej: dal,
      o: { ...os, pxImie: this.rozmiar(os.imie, 68, 900), pxFunkcja: this.rozmiar(os.funkcja, 31, 700), pxFirma: this.rozmiar(os.firma, 31, 900) },
      b: {
        grupa: 'translate(' + u.bx + 'px,' + -u.by + 'px) scale(' + u.bs + ')', pasek: zGory(g('pasek')), cien: cien > 1199 ? 'inset(0 100% 0 0)' : 'inset(0 ' + (cien > 0 ? 36 + cien : 0).toFixed(1) + 'px 0 0)',
        slad: szer('slad'), biala: szer('biala'), logo: g('logo'),
        l: -70.2 * L, f: 134.1 * F,
        eaders: zLewej(g('eaders')), orum: zLewej(g('orum')), kreska: zLewej(g('kreska')), poland: zGory(g('poland')), linia: zLewej(p('linia')),
        ptakX: A.plyta.on ? -311.1 * pt : 1030.1 * pt, ptakY: A.plyta.on ? 247 * pt - (A.belka.on ? 16 * Math.sin(Math.PI * skok) : 0) : -262.9 * pt, ptakWidac: pt >= 1 ? 'hidden' : 'visible',
        imie: 113 * (1 - tekst('imie')), funkcja: -38 * (1 - tekst('funkcja')), firma: -39 * (1 - tekst('firma'))
      },
      r: { p: zr.kto, px: this.rozmiar(nap.partner, 31, 700, 205), slad: -(196 + u.py / u.ps) * (1 - q('slad')), biel: -(140 + u.py / u.ps) * (1 - q('biel')), grupa: 'translate(' + -u.px + 'px,' + u.py + 'px) scale(' + u.ps + ')', napis: -100 * (1 - q('napis')), kreska: zGory(q('kreska')), logo: -118 * (1 - zr.v('logo')), widac: q('slad') <= 0 ? 'hidden' : 'visible' },
      t: { ...T, tytul: ses.tytul, grupa: 'translate(' + u.tx + 'px,' + u.ty + 'px) scale(' + u.ts + ')', kiedy: [[ses.od, ses.do].filter(Boolean).join('–'), ses.sala].filter(Boolean).join(', ') }, k: { ...K, grupa: 'translate(' + -u.lx + 'px,' + (u.ly + podPaskiem) + 'px) scale(' + u.ls + ')', ...this.miejsce(ludzie, miejsca) },
      ws: { widac: d('slad') <= 0 ? 'hidden' : 'visible', top: pasG, h: pasH, linia, wsH, loga: cale, odX, krX: Math.round(84 + 268 * hs), krG: Math.round(.22 * wsH), krH: Math.round(.56 * wsH), px: 34 * hs, lh: 39 * hs, odst: Math.round(16 * u.ws), nagW: Math.round(256 * hs), slad: (pasH + 40 + Math.max(0, u.wy)) * (1 - d('slad')), biel: (pasH + 40 + Math.max(0, u.wy)) * (1 - d('biel')), tresc: wsH * (1 - d('tresc')), strony: !wz.teraz ? [] : pt2 >= 1 ? [strona(wz.teraz, 0, 'a')] : [strona(wz.przed, -wsH * pt2, 'b'), strona(wz.teraz, wsH * (1 - pt2), 'a')] },
      kw: { l1: zk2.kto.napis.split(' ')[0], l2: zk2.kto.napis.split(' ').slice(1).join(' '), p: zk1.kto, grupa: 'translate(' + -u.kx + 'px,' + -(u.ky + wgore) + 'px) scale(' + u.ks + ')', widac: c('slad') <= 0 ? 'hidden' : 'visible', cien: c('cien'), slad: zPrawej(c('slad')), biel: zPrawej(c('biel')), napis: -78 * (1 - zk2.v('napis')), logo: 124 * (1 - zk1.v('logo')) },
      n: { slad: N.slad, biel: N.biel, tekst: N.tekst, linia: N.linia, px: dal.tytul.length > 90 ? 66 : dal.tytul.length > 60 ? 80 : 96, etykieta: licz ? nap.za : nap.start, start: licz ? dal.od : '',
        czas: !licz ? dal.od : (sek >= 3600 ? Math.floor(sek / 3600) + ':' + dw(Math.floor(sek / 60) % 60) : dw(Math.floor(sek / 60))) + ':' + dw(sek % 60) },
      sklad: ludzie.map((x, i) => { const v = K.v(.4 + i * .08, .4, 0, .15); return { ...x, moc: v, dy: 24 * (1 - v) }; })
    };
  }
}
