// Panel operatora: Sterowanie, Agenda, Stream Deck + XL
import { h, Fragment } from 'preact';
import { Rysunek } from './Rysunek.js';
import { NAPISY, kolejka, miara, przebieg, stronyPaska } from './Grafika.js';
import { LOGO } from './logo.js';
import { stanEkranu } from './ekran.js';
import { siec } from './siec.js';
import { Deck } from './deck.js';
import { Companion } from './companion.js';
import { pobierzAgende, domena } from './agenda.js';
import { os, chwila, zWeb, podpis, ukladaj, najblizsza, odswiez, jestNastepna, czasBelki, resztaBelki } from './sesje.js';
import { przygotujPartnera, przygotujZnak } from './obrazy.js';
import { MOTYWY, BARWY, barwa, jakiMotyw } from './motyw.js';
import { SZABLONY, jakiSzablon } from './szablony.js';
import szablon from './Panel.tpl.html';
import tplSterowanie from './Sterowanie.tpl.html';
import tplVmix from './SterowanieVmix.tpl.html';
import tplPartner from './Partner.tpl.html';
import tplBoczna from './Boczna.tpl.html';
import tplTlo from './WyborTla.tpl.html';
import tplAuto from './WyborAuto.tpl.html';
import tplAgenda from './Agenda.tpl.html';
import tplDeck from './StreamDeck.tpl.html';
import tplDioda from './Dioda.tpl.html';
import tplUstawienia from './Ustawienia.tpl.html';
import tplSzablony from './Szablony.tpl.html';

const JA = 'p' + Math.random().toString(36).slice(2, 12);
const NAPISY_EN = { partner: 'Session partner', sklad: 'In this session', nastepna: 'Next session', za: 'Starting in', start: 'Starts at' };
const FLAGI = ['logo', 'belka', 'pasek', 'temat', 'sklad', 'kwadrat', 'nastepna'];
// Partnerzy wydarzenia: grupy w kolejności pokazywania
const GRUPY_W = [['org', 'ORGANISERS'], ['strat', 'STRATEGIC PARTNERS'], ['par', 'PARTNERS'], ['media', 'MEDIA PARTNERS'], ['aka', 'ACADEMIC PARTNERS']];
// Osiem grafik w kolejności z panelu. m: miejsce na miniaturze 160 x 90, u: litera ustawień położenia
const KAFLE = [
  { id: 'logo', nazwa: 'Logo', opis: 'Logo wydarzenia w lewym dolnym rogu.', m: [8, 64, 20, 18], u: 'b' },
  { id: 'belka', nazwa: 'Belka', opis: 'Nazwisko, funkcja i firma wybranej osoby.', m: [8, 64, 98, 18], u: 'b' },
  { id: 'pasek', nazwa: 'Partner sesji', opis: 'Logo partnera sesji w prawym górnym rogu.', m: [98, 0, 54, 13], u: 'p' },
  { id: 'temat', nazwa: 'Tytuł sesji', opis: 'Tytuł, godzina i sala u góry kadru.', m: [8, 6, 60, 12], u: 't' },
  { id: 'sklad', nazwa: 'Lista panelistów', opis: 'Lista wszystkich rozmówców z prawej strony.', m: [98, 18, 54, 40], u: 'l' },
  { id: 'kwadrat', nazwa: 'Płytka partnerów', opis: 'Kategorie i logotypy po kolei, w prawym dolnym rogu.', m: [122, 62, 30, 20], u: 'k' },
  { id: 'wstega', nazwa: 'Pasek partnerów', opis: 'Na dole kadru. Kategorie przewijają się raz, pasek znika i wraca logo LF.', m: [0, 72, 160, 18], u: 'w' },
  { id: 'nastepna', nazwa: 'Następna sesja', opis: 'Plansza na przerwę z odliczaniem do startu.', m: [0, 0, 160, 90], u: '' }
];
// b: logo i belka, p: partner, t: tytuł sesji, l: lista panelistów, k: płytka partnerów, w: pasek partnerów. x w bok, y wysokość, s rozmiar
const STD = { by: 0, bx: 0, bs: 100, py: 0, px: 0, ps: 100, ty: 0, tx: 0, ts: 100, ly: 0, lx: 0, ls: 100, ky: 0, kx: 0, ks: 100, wy: 0, ws: 100 };
// Każdy parametr działa w obie strony od wartości domyślnej, aż do krawędzi kadru i trochę za nią
const ZAKRES = { by: [-260, 860], bx: [-300, 760], py: [-160, 860], px: [-300, 1300], ty: [-160, 900], tx: [-300, 1600], ly: [-360, 760], lx: [-300, 1400], ky: [-260, 860], kx: [-300, 1650], wy: [-160, 880] };
const ODWROTNIE = ['py', 'px', 'ty', 'ly', 'lx', 'kx']; // zapisane w dół albo w lewo; na ekranie zawsze: plus = wyżej i w prawo
const znakP = (k, v) => ODWROTNIE.includes(k) ? -v || 0 : v;
const jakTekst = (k, v) => k[1] === 's' ? v + '%' : (v = znakP(k, v), (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + ' px');
// Co ustawiają pokrętła. Kolejność grafik jest zawsze ta sama, zmienia się tylko parametr.
const ZESTAWY = [['s', 'Rozmiar'], ['y', 'Wysokość'], ['x', 'W bok']], NA_GALKACH = ['b', 'p', 't', 'l', 'k', 'w'];
const GRUPY = { p: 'Partner', t: 'Tytuł', l: 'Lista', b: 'Belka', k: 'Płytka', w: 'Pasek' }, GRUPY_DLUGO = { p: 'Partner sesji', t: 'Tytuł sesji', l: 'Lista panelistów', b: 'Logo i belka', k: 'Płytka partnerów', w: 'Pasek partnerów' };
const idy = (w) => [].concat(w || []); // partnerzy sesji: jeden albo kilku
const slad = (p) => (p.napis || '') + p.plik;
const rowne = (a, b) => Object.keys(STD).every((k) => a[k] === b[k]);
// Dioda: tytuł wypełnia miejsce na lewo od paska partnera, lista mieści się obok niego
const parzyste = (v, a, b) => Math.min(b, Math.max(a, Math.floor(v * 50) * 2));
const stdDiody = (w, h) => { const W = miara({ w, h }).w, ts = parzyste((W - 868) / 1060, 100, 260); return { ...STD, ts, ls: parzyste((W - 204 - 10.6 * ts) / 540, 100, 130) }; };
// Lista zjeżdża pod tytuł i rośnie, a pasek partnera jest większy
const duzaLista = (w, h) => { const W = miara({ w, h }).w, ts = parzyste((W - 956) / 1060, 60, 240); return { ...STD, ps: 120, ts, ls: 160, ly: Math.ceil((2.27 * ts - 130) / 10) * 10 }; };
const EKRAN = { wl: false, ndi: true, spout: false, w: 1920, h: 1080, tempo: '50', nazwa: 'Grafika vMix ekran 2', tlo: { rodzaj: 'alfa', kolor: '#20273f', plik: '', nazwa: '' }, ma: { pasek: true, temat: true, sklad: true, kwadrat: true, logo: false, belka: false, nastepna: false }, on: {}, u: null, moje: null, okno: 'dopasuj' };
const WYJSCIE = { ndi: false, tempo: '50', nazwa: 'Grafika vMix stream' }; // stream przez NDI, obok okna Web Browser
const BEZ = { rysuje: 'wylaczony', opis: '', ndi: { stan: 'wylaczony' }, spout: { stan: 'wylaczony' } };
// Grafiki diody mają własne włączniki, niezależne od streamu
const DIODA = [{ id: 'pasek', tytul: 'Partner sesji', krotko: 'Partner', czeka: 'czeka na logo' }, { id: 'temat', tytul: 'Tytuł sesji', krotko: 'Tytuł', czeka: 'czeka na sesję' }, { id: 'sklad', tytul: 'Lista panelistów', krotko: 'Lista', czeka: 'czeka na nazwiska' }, { id: 'kwadrat', tytul: 'Płytka partnerów', krotko: 'Partnerzy', czeka: 'czeka na logotypy' }, { id: 'logo', tytul: 'Logo', krotko: 'Logo', czeka: '' }, { id: 'belka', tytul: 'Belka', krotko: 'Belka', czeka: 'czeka na osobę' }, { id: 'nastepna', tytul: 'Następna sesja', krotko: 'Przerwa', czeka: 'czeka na sesję' }];
const STRONY = [['stream', 'Stream'], ['dioda', 'Dioda'], ['sesje', 'Sesje'], ['uklad', 'Układ streamu']];
const ROZMIARY = [[1920, 1080], [2304, 1024], [3840, 2160]];
const AUTO = ['0', '5', '8', '12', '20'];

const czysta = (p) => os(p.imie.trim(), p.funkcja.trim(), p.firma.trim());
const czysc = (imie) => imie.split(' ').filter((x) => x && !/\.$|^dr$|^prof$|^hab$|^inż$/i.test(x));
const nazwisko = (imie) => czysc(imie.trim()).slice(-1)[0] || imie;
const ileOsob = (n) => !n ? 'brak nazwisk' : n + (n === 1 ? ' osoba' : n % 10 > 1 && n % 10 < 5 && (n < 10 || n > 20) ? ' osoby' : ' osób');
const ileSesji = (n) => n + (n === 1 ? ' sesja' : n % 10 > 1 && n % 10 < 5 && (n < 10 || n > 20) ? ' sesje' : ' sesji');
const dataPl = (d, op) => { const t = chwila(d, '12:00'); return t ? new Intl.DateTimeFormat('pl-PL', op).format(t) : ''; };
const zDuzej = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const dzien = (d) => zDuzej(dataPl(d, { weekday: 'long', day: 'numeric', month: 'long' })) || 'Bez daty';
const krotko = (d) => { const a = dataPl(d, { weekday: 'short' }), b = dataPl(d, { day: '2-digit', month: '2-digit' }); return a ? zDuzej(a.replace('.', '')) + '. ' + b : ''; };
let licznik = 0; const nowyId = () => 'n' + Date.now().toString(36) + (licznik++);

export class Panel extends Rysunek {
  widok(v) { return szablon(v); }
  constructor(props) {
    super(props);
    const d = props.start.dane || {}, st = props.start.stan || {};
    this.state = {
      widok: d.sesje && d.sesje.length ? 'panel' : 'agenda', sesje: d.sesje || [], wybrana: d.wybrana || '', zrodlo: d.zrodlo || 'https://leadersforum.pl/en-us/agenda', zapytanie: d.zapytanie || null, wczytano: d.wczytano || null,
      czyta: '', bladAgendy: '', szukaj: '', partnerzy: d.partnerzy || [], wybor: d.wybor || {}, kilka: !!d.kilka, coIle: d.coIle || 5, grupyW: d.grupyW || {}, coIleK: d.coIleK || 5, coIleW: d.coIleW || 6, wstega: st.wstega || null, grupaW: 'org', motyw: jakiMotyw(d.motyw), szablon: { id: jakiSzablon(d.szablon).id, kolory: (d.szablon && d.szablon.kolory) || {} }, szkic: null, scenaS: 'grafiki', wyb: 'belka', wyj: 'stream', odPodgladu: Date.now(), zakladka: 'sesja', dzienA: null, u: { ...STD, ...(d.u || {}) }, moje: d.moje || null, auto: d.auto || '0', tlo: d.tlo || 'kamera', napisy: d.napisy && (d.napisyWybrane || JSON.stringify({ ...NAPISY, ...d.napisy }) !== JSON.stringify(NAPISY)) ? { ...NAPISY_EN, ...d.napisy } : { ...NAPISY_EN }, znak: d.znak || null,
      ekran: this.wczytajEkran(d.ekran || {}), sdStrona: 'stream', strS: 0, stanE: BEZ, stan1: BEZ, wy: { ...WYJSCIE, ...(d.wy || {}) }, okna: 0, skopiowane2: false,
      belkaDo: (st.belka && st.belkaDo) || null, osoba: st.osoba ? { ...st.osoba, id: d.osobaId || '' } : { ...os(), id: '' }, zestaw: ZESTAWY.some((z) => z[0] === d.zestaw) ? d.zestaw : 's', kurO: 0, kurP: 0, strO: 0, strP: 0, obr: [0, 0, 0, 0, 0, 0], formularz: false, r: os(), skopiowane: false,
      wyjscia: 0, companion: 0, sdPrzez: d.sdPrzez === 'companion' ? 'companion' : 'panel', lacze: true, pasywny: false, akt: props.start.aktualizacja || {}, aktPozniej: '', sd: 'brak', sdNazwa: '', sdBlad: '', kom: props.start.uwaga || '', zamkniety: false
    };
    FLAGI.forEach((f) => { this.state[f] = !!st[f]; });
    // Po odświeżeniu panelu logotypy partnerów lecą dalej od tego samego miejsca
    const z2 = (st.ekran2 || {}).zmiany || {}, kol = (x, on, l, co) => x && l ? { ...x, on: !!on, pliki: l.map(slad), co } : null;
    this.kol = { stream: kol(st.kolej, st.pasek, st.partnerzy, st.coIle), dioda: kol(z2.kolej, z2.pasek, st.partnerzy, st.coIle), streamK: kol(st.kolejK, st.kwadrat, st.tablica, st.coIleK), diodaK: kol(z2.kolejK, z2.kwadrat, st.tablica, st.coIleK) };
    this.deck = new Deck({
      stan: (sd, x) => this.setState({ sd, sdNazwa: sd === 'polaczony' ? x : '', sdBlad: sd === 'blad' ? x : '' }),
      klawisz: (n) => { const p = this.przyciski()[n]; if (p) p.klik(); },
      czas: (c) => this.setState({ sdCzas: c.ile + ' obrazów w ' + (c.razem / 1000).toFixed(2).replace('.', ',') + ' s (rysowanie ' + Math.round(c.rysuje) + ' ms, USB ' + Math.round(c.wysyla) + ' ms, ' + c.pakiety + ' pakietów).' }),
      obrot: (i, ile) => this.kreci(i, ile),
      wcisk: (i, dotyk) => { if (dotyk) this.innyZestaw(); else { const g = this.galki()[i]; if (g) g.wcisnij(); } }
    });
    this.stop = this.stop.bind(this);
    this.comp = new Companion((x) => siec.wyglad(x));
  }

  wczytajEkran(e) {
    const o = { ...EKRAN, ...e, tlo: { ...EKRAN.tlo, ...(e.tlo || {}) }, ma: { ...EKRAN.ma, ...(e.ma || {}) }, on: { ...(e.on || {}) } }, std = stdDiody(o.w, o.h);
    delete o.co; delete o.schowany; o.u = e.ma && e.u ? { ...std, ...e.u } : std; if (!e.ma) o.moje = null; // ustawienia z wersji 1.1
    return o;
  }

  /* ---------- życie panelu ---------- */
  componentDidMount() { this.polacz(); this.deck.start(this.state.sdPrzez === 'companion'); this.wznowBelke(); this.poZmianie(); this.poPasku(); this.minuta = setInterval(() => this.forceUpdate(), 30000); }
  componentDidUpdate() { this.poZmianie(); }
  componentWillUnmount() { clearInterval(this.minuta); clearTimeout(this.koniecP); this.stop(); if (this.es) this.es.close(); }
  polacz() {
    if (this.es) this.es.close();
    this.es = siec.sluchaj('panel', JA, {
      wyjscia: (n) => { this.comp.ile = n.companion || 0; this.setState({ wyjscia: n.vmix, okna: n.ekran2, companion: n.companion || 0 }); },
      companion: () => { this.comp.ile = this.comp.ile || 1; this.comp.pokaz(this.dlaCompanion()); this.comp.odNowa(); },
      polecenie: (x) => this.polecenie(x),
      aktualizacja: (x) => this.setState({ akt: x }),
      ekran1: (x) => this.setState({ stan1: x }),
      ekran2: (x) => this.setState({ stanE: x }),
      lacze: (ok) => { if (ok) siec.start().then((x) => { if (x.wersja !== this.props.start.wersja) location.reload(); }, () => {}); if (ok && !this.state.lacze) { this.wyslane = null; this.comp.odNowa(); } this.setState({ lacze: ok }); },
      panel: (id) => { if (id === JA) return; this.es.close(); clearTimeout(this.zegar); this.deck.rozlacz(); this.setState({ pasywny: true }); }
    });
  }
  poZmianie() {
    if (this.state.pasywny || this.state.zamkniety) return;
    this.zgasPuste(); this.wyslijStan(); this.zapiszDane();
    if (this.deck.d) this.deck.pokaz(this.przyciski(), this.galki());
    if (this.state.companion) this.comp.pokaz(this.dlaCompanion());
  }
  // Na wizję: jedno zapytanie naraz, zawsze z najnowszym stanem
  async wyslijStan() {
    if (this.wysyla) return;
    const s = JSON.stringify(this.naAntenie()); if (s === this.wyslane) return;
    this.wysyla = true;
    try { await siec.stan(s); this.wyslane = s; } catch (e) { await new Promise((r) => setTimeout(r, 700)); }
    this.wysyla = false; this.wyslijStan();
  }
  doZapisu() { const s = this.state; return { sesje: s.sesje, wybrana: s.wybrana, zrodlo: s.zrodlo, zapytanie: s.zapytanie, wczytano: s.wczytano, partnerzy: s.partnerzy, wybor: s.wybor, kilka: s.kilka, coIle: s.coIle, grupyW: s.grupyW, coIleK: s.coIleK, coIleW: s.coIleW, u: s.u, moje: s.moje, auto: s.auto, tlo: s.tlo, napisy: s.napisy, napisyWybrane: true, znak: s.znak, ekran: s.ekran, wy: s.wy, sdPrzez: s.sdPrzez, zestaw: s.zestaw, osobaId: s.osoba.id, motyw: s.motyw, szablon: s.szablon }; }
  zapiszDane() {
    clearTimeout(this.doDysku);
    this.doDysku = setTimeout(async () => {
      const s = JSON.stringify(this.doZapisu()); if (s === this.zapisane) return;
      try { await siec.dane(s); this.zapisane = s; } catch (e) { if (this.state.lacze) this.setState({ kom: String(e.message) }); }
    }, 500);
  }

  /* ---------- dane pochodne ---------- */
  ses() { const s = this.state; return s.sesje.find((x) => x.key === s.wybrana) || s.sesje[0] || null; }
  osoby() { const x = this.ses(); return x ? x.ludzie.filter((p) => p.imie.trim()) : []; }
  partnerzy() { const s = this.state; return idy(s.wybor[(this.ses() || {}).key || '']).map((id) => this.sesyjne().find((p) => p.id === id)).filter(Boolean); }
  sesyjne() { return this.state.partnerzy.filter((p) => !p.wyd); } // logotypy dodane tylko do partnerów wydarzenia nie mieszają się z partnerami sesji
  wGrupie(g) { const s = this.state; return idy(s.grupyW[g]).map((id) => s.partnerzy.find((p) => p.id === id)).filter(Boolean); }
  tablica() { return GRUPY_W.flatMap(([g, napis]) => this.wGrupie(g).map((p) => ({ napis, nazwa: p.nazwa, plik: p.plik }))); }
  partner() { return this.partnerzy()[0] || null; }
  /** Od kiedy i od którego logo liczy się zmiana partnerów. Pokazanie paska zaczyna od pierwszego, zmiana wyboru od tego, które właśnie widać. */
  kolej(ekran, on, l, co) {
    const z = this.kol[ekran], pliki = l.map(slad), inne = !z || z.co !== co || z.pliki.join() !== pliki.join();
    if (inne || (on && !z.on)) this.kol[ekran] = { od: Date.now(), i: on && z && z.on ? Math.max(0, pliki.indexOf(z.pliki[kolejka(z.pliki.length, z.co, z).i])) : 0, on, pliki, co };
    else z.on = on;
    const { od, i } = this.kol[ekran]; return { od, i };
  }
  kilka() { return this.state.kilka || this.partnerzy().length > 1; }
  naAntenie() {
    const s = this.state, x = this.ses(), pp = this.partnerzy().map((y) => ({ nazwa: y.nazwa, plik: y.plik })), p = pp[0], i = x ? s.sesje.indexOf(x) : -1, d = i >= 0 ? s.sesje[i + 1] || x : null;
    const info = (y) => y ? { id: y.key, tytul: y.tytul, od: y.od, do: y.do, sala: y.sala, start: chwila(y.data, y.od), ludzie: y.ludzie.filter((o) => o.imie.trim()).map(czysta) } : null;
    const kolej = this.kolej('stream', s.pasek && !!p, pp, s.coIle), tablica = this.tablica(), kwadrat = s.kwadrat && tablica.length > 0, kolejK = this.kolej('streamK', kwadrat, tablica, s.coIleK);
    return { logo: s.logo, belka: s.belka, belkaDo: s.belka ? s.belkaDo : null, pasek: s.pasek && !!p, temat: s.temat && !!x, sklad: s.sklad && this.osoby().length > 0, nastepna: s.nastepna && !!x, osoba: czysta(s.osoba), partner: p || null, partnerzy: pp, coIle: s.coIle, kolej, kwadrat, tablica, coIleK: s.coIleK, kolejK, wstega: this.pasekL().zajete ? s.wstega : null,
      sesja: info(x), dalej: d ? { ...info(d), ludzie: [] } : null, szablon: s.szablon, uklad: s.u, znakLogo: s.znak ? { plik: s.znak.plik, uklad: s.znak.uklad } : null, napisy: s.napisy, ekran1: { wl: s.wy.ndi, ndi: s.wy.ndi, spout: false, w: 1920, h: 1080, tempo: s.wy.tempo, nazwa: s.wy.nazwa, alfa: true }, ekran2: this.ekran2() };
  }
  /* Drugi ekran (dioda): ta sama sesja, partner i osoba co na streamie, ale własne włączniki, położenie i rozmiar */
  jest() { const s = this.state, x = this.ses(); return { logo: true, belka: !!s.osoba.imie.trim(), pasek: !!this.partner(), temat: !!x, sklad: this.osoby().length > 0, kwadrat: this.tablica().length > 0, nastepna: !!x }; }
  ekran2() {
    const e = this.state.ekran, jest = this.jest(), zmiany = { uklad: e.u }, bezObrazu = e.tlo.rodzaj === 'obraz' && !e.tlo.plik;
    zmiany.wstega = null; // pasek partnerów jest tylko na streamie
    FLAGI.forEach((f) => { zmiany[f] = !!(e.ma[f] && e.on[f] && jest[f]); });
    zmiany.kolej = this.kolej('dioda', zmiany.pasek, this.partnerzy(), this.state.coIle); zmiany.kolejK = this.kolej('diodaK', zmiany.kwadrat, this.tablica(), this.state.coIleK);
    return { wl: e.wl, ndi: e.ndi, spout: e.spout, w: e.w, h: e.h, tempo: e.tempo, nazwa: e.nazwa, alfa: e.tlo.rodzaj === 'alfa' || bezObrazu, tlo: bezObrazu ? { rodzaj: 'alfa' } : { rodzaj: e.tlo.rodzaj, kolor: e.tlo.kolor, plik: e.tlo.plik }, okno: e.okno, zmiany };
  }
  diodaLista() {
    const e = this.state.ekran, jest = this.jest();
    return DIODA.filter((d) => e.ma[d.id]).map((d) => { const on = !!e.on[d.id], widac = on && jest[d.id]; return { ...d, on, widac, stan: !on ? 'Schowane' : !e.wl ? 'Dioda jest wyłączona' : widac ? 'Widoczne' : zDuzej(d.czeka), klik: () => this.przelaczE(d.id) }; });
  }
  przelaczE(id) {
    if (id === 'nastepna' && this.ses() && !this.state.ekran.on[id]) { const kom = this.przeszkoda(id); if (kom) return this.setState({ kom }); }
    this.setState((s) => ({ ekran: { ...s.ekran, on: { ...s.ekran.on, [id]: !s.ekran.on[id] } } }));
  }
  schowajDiode() { this.zE({ on: {} }); }
  /* Dla czego jest suwak albo pokrętło: „stream” czy „dioda” */
  naDiodzie() { const s = this.state; return s.widok === 'ekran' || (s.widok === 'deck' && s.sdStrona === 'dioda'); }
  std(co) { const e = this.state.ekran; return co === 'dioda' ? stdDiody(e.w, e.h) : STD; }
  u(co) { return co === 'dioda' ? this.state.ekran.u : this.state.u; }
  zapiszU(co, f) { this.setState((s) => co === 'dioda' ? { ekran: { ...s.ekran, u: f(s.ekran.u) } } : { u: f(s.u) }); }
  zakres(k, co) {
    if (k[1] === 's') return co === 'dioda' ? [30, 400, 2] : [30, 250, 2];
    const z = ZAKRES[k]; if (co !== 'dioda') return [...z, 10];
    const m = miara(this.state.ekran), max = { bx: m.w - 1160, by: m.h - 220, px: m.w - 620, py: m.h - 220, tx: m.w - 320, ty: m.h - 180, lx: m.w - 520, ly: m.h - 320, kx: m.w - 270, ky: m.h - 220, wy: m.h - 200 }[k]; return [z[0], Math.max(z[1], Math.floor(max / 10) * 10), 10];
  }
  grupyDiody() { const e = this.state.ekran.ma; return [e.pasek && 'p', e.temat && 't', e.sklad && 'l', e.kwadrat && 'k', (e.logo || e.belka) && 'b'].filter(Boolean); }
  zE(p) { this.setState((s) => ({ ekran: { ...s.ekran, ...p } })); }
  rozmiarE(w, h) {
    if (!(w >= 16 && h >= 16 && w <= 8192 && h <= 8192)) return this.setState({ kom: 'Szerokość i wysokość drugiego ekranu muszą być od 16 do 8192 pikseli.' });
    if (w * h > 4096 * 2304) return this.setState({ kom: 'Ten ekran jest za duży. Największy to 4096 × 2304 px albo inny kształt o tej samej liczbie pikseli.' });
    w = Math.round(w); h = Math.round(h);
    this.setState((s) => ({ kom: '', ekran: { ...s.ekran, w, h, u: rowne(s.ekran.u, stdDiody(s.ekran.w, s.ekran.h)) ? stdDiody(w, h) : s.ekran.u } }));
  }
  async tloE(e) {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const plik = await siec.wgraj(f, f.name); this.setState((s) => ({ ekran: { ...s.ekran, tlo: { ...s.ekran.tlo, rodzaj: 'obraz', plik, nazwa: f.name } } })); } catch (x) { this.setState({ kom: x.message }); }
  }
  // Okno na drugim monitorze. Chrome i Edge za pierwszym razem pytają o zgodę na zarządzanie oknami.
  async otworzOkno() {
    let gdzie = 'left=60,top=60,width=1280,height=720';
    try {
      if (window.getScreenDetails && screen.isExtended) { const d = await window.getScreenDetails(), m = d.screens.find((x) => x !== d.currentScreen); if (m) gdzie = `left=${m.left},top=${m.top},width=${m.width},height=${m.height},fullscreen`; }
    } catch (e) { /* bez zgody okno otworzy się tutaj i można je przeciągnąć */ }
    if (!window.open('/ekran2?okno', 'grafika-ekran2', 'popup,' + gdzie)) this.setState({ kom: 'Przeglądarka zablokowała nowe okno. Kliknij przycisk jeszcze raz.' });
  }
  opisWyjscia(o, co, st = this.state.stanE, wl = this.state.ekran.wl) {
    const nd = co === 'ndi';
    if (!wl) return ['var(--mu)', nd ? 'Do vMix, Resolume i innych komputerów w sieci.' : 'Do Resolume Arena na tym samym komputerze.'];
    if (st.rysuje === 'blad') return ['var(--zle)', st.opis];
    if (o.stan === 'brak') return ['var(--zle)', 'Na tym komputerze nie ma NDI. Zainstaluj darmowy NDI Runtime, a wyjście ruszy samo.'];
    if (o.stan === 'blad') return ['var(--zle)', o.opis];
    if (o.stan !== 'dziala' || st.rysuje !== 'dziala') return ['var(--uwaga)', 'Uruchamiam…'];
    if (nd) return ['var(--dobrze)', o.odbiorcy ? 'Działa. Liczba odbiorców: ' + o.odbiorcy + '.' : 'Działa. Nikt jeszcze nie odbiera.'];
    return ['var(--dobrze)', 'Działa jako „' + o.nazwa + '”' + (o.opis ? ', karta ' + o.opis : '') + '.'];
  }
  // Stream przez NDI: omija przeglądarkę w vMix
  widokNDI1(s) {
    const w = s.wy, o = s.stan1.ndi || {}, zw = (p) => this.setState((y) => ({ wy: { ...y.wy, ...p } })), [kolor, opis] = w.ndi ? this.opisWyjscia(o, 'ndi', s.stan1, true) : ['var(--mu)', 'Najpłynniejszy sposób: omija przeglądarkę w vMix. Możesz go używać zamiast okna Web Browser.'];
    return { ndi1On: w.ndi, ndi1Kolor: kolor, ndi1Opis: opis + (w.ndi && o.stan === 'dziala' ? ' W vMix wybierz Add Input, NDI / OMT, źródło „' + w.nazwa + '”.' : ''), ndi1Brak: w.ndi && o.stan === 'brak', ndi1Tempo: w.tempo, zNdi1Tempo: (e) => zw({ tempo: e.target.value }), ndi1Klik: () => zw({ ndi: !w.ndi }), ndi1Cls: w.ndi ? 'on' : '', ndi1Przycisk: w.ndi ? 'Wyłącz NDI' : 'Włącz NDI', ndi1Etykieta: (w.ndi ? 'Wyłącz' : 'Włącz') + ' NDI dla streamu' };
  }
  /* Aktualizacje: program sam je pobiera, ale instaluje dopiero po kliknięciu */
  async aktualizuj(co, inne) {
    this.setState({ kom: '' });
    // Przed ponownym uruchomieniem zapisujemy wszystko, łącznie z tym, co jest na antenie
    if (co === 'zainstaluj' || co === 'wroc') { clearTimeout(this.doDysku); await siec.dane(JSON.stringify(this.doZapisu())).catch(() => {}); }
    try { await siec.aktualizacja({ co, ...inne }); } catch (e) { this.setState({ kom: e.message }); }
  }
  widokAktualizacji(s, naAntenie) {
    const a = s.akt, inst = a.stan === 'instaluje', kiedy = a.sprawdzono ? new Date(a.sprawdzono).toLocaleString('pl-PL', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '';
    const opis = { sprawdzam: 'Sprawdzam…', aktualna: 'Masz najnowszą wersję.' + (kiedy ? ' Sprawdzono ' + kiedy + '.' : ''), jest: (a.opis ? a.opis + ' ' : '') + 'Jest nowa wersja ' + a.nowa + '.', pobieram: 'Pobieram wersję ' + a.nowa + ': ' + (a.procent || 0) + '%', gotowa: 'Wersja ' + a.nowa + ' jest pobrana i czeka na instalację.', instaluje: 'Instaluję. Panel odświeży się sam.', blad: 'Nie udało się sprawdzić aktualizacji. ' + a.opis }[a.stan] || (a.auto ? 'Program sprawdzi aktualizacje za chwilę.' : 'Nie sprawdzano jeszcze aktualizacji.');
    return {
      aktPasek: (a.stan === 'gotowa' && s.aktPozniej !== a.nowa) || inst, aktTytul: inst ? 'Instaluję nową wersję. Panel odświeży się sam.' : 'Wersja ' + a.nowa + ' jest gotowa do instalacji.', aktUwaga: inst ? '' : (naAntenie ? 'Teraz coś jest na antenie. ' : '') + 'Podczas instalacji grafika w vMix i na diodzie zniknie na kilka sekund, więc zrób to poza anteną.', aktMoze: !inst,
      aktOpis: opis, aktKolor: a.stan === 'blad' ? 'var(--zle)' : 'var(--mu)', aktAuto: !!a.auto, zAktAuto: (e) => { const auto = e.target.checked; this.setState((y) => ({ akt: { ...y.akt, auto } })); this.aktualizuj('auto', { auto }); }, aktZmiany: (/jest|pobieram|gotowa/.test(a.stan) && a.zmiany || []).map((t, i) => ({ key: i, t })), aktSaZmiany: /jest|pobieram|gotowa/.test(a.stan) && !!(a.zmiany || []).length,
      aktSprawdz: () => this.aktualizuj('sprawdz'), aktZajete: /sprawdzam|pobieram|instaluje/.test(a.stan), aktPobierz: () => this.aktualizuj('pobierz'), aktDoPobrania: a.stan === 'jest', aktInstaluj: () => this.aktualizuj('zainstaluj'), aktGotowa: a.stan === 'gotowa', aktPozniej: () => this.setState({ aktPozniej: a.nowa }),
      aktWroc: a.poprzednia ? 'Wróć do wersji ' + a.poprzednia : '', aktWrocKlik: () => this.aktualizuj('wroc')
    };
  }
  /* Szablony: gdy coś jest na antenie, wybór czeka jako szkic i widać go tylko tutaj, aż do „Zastosuj” */
  zmienSzablon(f, naAntenie) { this.setState((s) => { const n = f(s.szkic || s.szablon); return naAntenie || s.szkic ? { szkic: JSON.stringify(n) === JSON.stringify(s.szablon) ? null : n } : { szablon: n }; }); }
  widokSzablonow(s, st, naAntenie) {
    const w = s.szkic || s.szablon, sz = jakiSzablon(w), std = jakiSzablon({ id: sz.id }), osoba = this.osoby()[0], x = this.ses();
    const o = osoba ? czysta(osoba) : os('Anna Wiśniewska', 'Dyrektorka ds. energii', ''), ses = x && st.sesja.tytul ? st.sesja : { id: 'wzor', tytul: 'Tytuł sesji z agendy', od: '10:00', do: '10:45', sala: 'Sala główna', ludzie: [] }, lista = ses.ludzie.length ? ses : { ...ses, ludzie: [o] };
    const nic = { logo: false, belka: false, pasek: false, temat: false, sklad: false, kwadrat: false, nastepna: false, wstega: null, belkaDo: null }, baza = { ...st, ...nic, osoba: o, sesja: lista, dalej: st.dalej || { ...lista, start: null }, uklad: {} };
    const sceny = { grafiki: { belka: true, logo: true, temat: true, sklad: true, pasek: !!st.partner }, sama: { belka: true }, przerwa: { nastepna: true } };
    return {
      szNazwa: sz.nazwa, szCzeka: !!s.szkic, szCzekaOpis: (naAntenie ? 'Na antenie jest teraz' : 'Wybrany jest teraz') + ' „' + jakiSzablon(s.szablon).nazwa + '”. Zmianę widać tylko tutaj.', szZastosujTekst: naAntenie ? 'Zastosuj na antenie' : 'Zastosuj', szTagCls: s.szkic ? '' : naAntenie ? 'air' : '', szTag: s.szkic ? 'Podgląd' : 'Wybrany',
      szSt: { ...baza, szablon: w, ...sceny[s.scenaS] }, szSceny: [['grafiki', 'Wszystkie grafiki'], ['sama', 'Sama belka'], ['przerwa', 'Plansza na przerwę']].map(([key, nazwa]) => ({ key, nazwa, on: s.scenaS === key, cls: s.scenaS === key ? 'on' : '', klik: () => this.setState({ scenaS: key }) })),
      szZastosuj: () => this.setState((y) => y.szkic ? { szablon: y.szkic, szkic: null } : null), szRezygnuj: () => this.setState({ szkic: null }),
      szLista: SZABLONY.map((y) => ({ key: y.id, nazwa: y.nazwa, on: y.id === sz.id, wyb: y.id === sz.id ? 'wyb' : '', stan: y.id === s.szablon.id ? (naAntenie ? 'Na antenie' : 'Wybrany') : '', st: { ...baza, szablon: { ...w, id: y.id }, belka: true, uklad: { bs: y.id === 'lf' ? 145 : 190, by: y.id === 'pelna' ? 0 : 40 } }, klik: () => this.zmienSzablon((z) => ({ ...z, id: y.id }), naAntenie) })),
      szKoloryStale: sz.id === 'lf', szKolory: sz.id === 'lf' ? [] : [['c', 'Akcent'], ['b', 'Tło'], ['x', 'Tekst']].map(([k, nazwa]) => ({ key: k, id: 'kol-' + k, nazwa, v: sz[k], zmien: (e) => { const v = e.target.value; this.zmienSzablon((z) => ({ ...z, kolory: { ...z.kolory, [sz.id]: { ...(z.kolory || {})[sz.id], [k]: v } } }), naAntenie); } })),
      szWlasne: ['c', 'b', 'x'].some((k) => sz[k] !== std[k]), szPrzywroc: () => this.zmienSzablon((z) => { const kolory = { ...z.kolory }; delete kolory[sz.id]; return { ...z, kolory }; }, naAntenie)
    };
  }
  widokEkranu(s) {
    const e = s.ekran, wybor = (on) => ({ on, cls: on ? 'on' : '' }), wy = (co, tytul) => { const o = s.stanE[co] || {}, [kolor, opis] = e[co] ? this.opisWyjscia(o, co) : ['var(--mu)', co === 'ndi' ? 'Do vMix, Resolume i innych komputerów w sieci.' : 'Do Resolume Arena na tym samym komputerze.']; return { key: co, tytul, on: e[co], cls: e[co] ? 'on' : '', przycisk: e[co] ? 'Wyłącz' : 'Włącz', opis, kolor, brak: e.wl && e[co] && o.stan === 'brak', klik: () => this.zE({ [co]: !e[co] }), etykieta: (e[co] ? 'Wyłącz ' : 'Włącz ') + tytul }; };
    return {
      ek: e, ekPrzycisk: e.wl ? 'Wyłącz diodę' : 'Włącz diodę', ekCls: e.wl ? '' : 'pri', ekOpis: (e.wl ? 'Włączona, ' : 'Wyłączona, ') + e.w + ' × ' + e.h + ' px', ekWl: () => this.zE({ wl: !e.wl }), ekJest: e.wl,
      zW: (x) => this.rozmiarE(+x.target.value, e.h), zH: (x) => this.rozmiarE(e.w, +x.target.value),
      rozmiary: ROZMIARY.map(([w, h]) => ({ key: w + 'x' + h, opis: w + ' × ' + h, klik: () => this.rozmiarE(w, h), ...wybor(e.w === w && e.h === h) })),
      zTempo: (x) => this.zE({ tempo: x.target.value }), zNazwa: (x) => this.zE({ nazwa: x.target.value.trim() || EKRAN.nazwa }),
      wyjsciaE: [wy('ndi', 'NDI'), wy('spout', 'Spout')], zOkno: (x) => this.zE({ okno: x.target.value }), otworzOkno: () => this.otworzOkno(), oknoOpis: e.wl ? (s.okna ? 'Okno jest otwarte.' : '') : 'Najpierw włącz diodę.', oknoBrak: !e.wl,
      adres2: this.props.start.adres2, kopiuj2Tekst: s.skopiowane2 ? 'Skopiowano' : 'Kopiuj adres', kopiuj2: () => navigator.clipboard.writeText(this.props.start.adres2).then(() => { this.setState({ skopiowane2: true }); setTimeout(() => this.setState({ skopiowane2: false }), 2000); }, () => this.setState({ kom: 'Nie udało się skopiować. Zaznacz adres i skopiuj go ręcznie.' })),
      wyborDiody: DIODA.map((d) => { const x = this.diodaLista().find((y) => y.id === d.id); return { key: d.id, id: 'ma-' + d.id, tytul: d.tytul, ma: !!x, nie: !x, stan: x ? x.stan : 'Nieużywane na diodzie', uwaga: x && x.on && !x.widac ? x.stan : '', uzywaj: 'Używaj na diodzie: ' + d.tytul, on: !!(x && x.on), przycisk: !x ? '' : x.on ? 'Schowaj' : 'Pokaż', cls: x && x.on ? 'led' : '', etykieta: (x && x.on ? 'Schowaj z diody: ' : 'Pokaż na diodzie: ') + d.tytul, klik: () => this.przelaczE(d.id), uzyj: (ev) => { const v = ev.target.checked; this.setState((y) => ({ ekran: { ...y.ekran, ma: { ...y.ekran.ma, [d.id]: v }, on: { ...y.ekran.on, [d.id]: false } } })); } }; }),
      zTlo: (x) => this.zE({ tlo: { ...e.tlo, rodzaj: x.target.value } }), tloKolor: e.tlo.rodzaj === 'kolor', tloObraz: e.tlo.rodzaj === 'obraz', zKolor: (x) => this.zE({ tlo: { ...e.tlo, kolor: x.target.value } }), tloE: (x) => this.tloE(x), tloNazwa: e.tlo.nazwa ? 'Wybrany: ' + e.tlo.nazwa + '.' : 'Nie wybrano obrazu.', tloOpis: e.w + ' × ' + e.h
    };
  }
  naglowekEkranu(s) {
    const o = s.stanE, w = ['ndi', 'spout'].filter((k) => s.ekran[k]), zle = o.rysuje === 'blad' || w.some((k) => /brak|blad/.test((o[k] || {}).stan)), ok = w.length && !zle && o.rysuje === 'dziala' && w.every((k) => o[k].stan === 'dziala');
    const nazwy = w.map((k) => k === 'ndi' ? 'NDI' + (ok ? ' (' + o.ndi.odbiorcy + ')' : '') : 'Spout').concat(s.okna ? ['okno'] : []).join(', ');
    return { e2Kropka: zle ? 'zle' : ok || (!w.length && s.okna) ? 'ok' : '', e2Stan: 'Dioda: ' + (zle ? 'wymaga uwagi' : !nazwy ? 'nie ma wyjścia' : w.length && !ok ? 'uruchamiam' : nazwy) };
  }
  na(p) { const s = this.state; return s.belka && !!p.id && p.id === s.osoba.id; }
  inne(p) { return this.na(p) && JSON.stringify(czysta(p)) !== JSON.stringify(czysta(this.state.osoba)); }

  /* ---------- akcje ---------- */
  // Chwila zniknięcia jest też w stanie na żywo, więc po odświeżeniu panelu odliczanie trwa dalej
  odlicz(sek) { const ms = czasBelki(sek); this.setState({ belkaDo: ms ? Date.now() + ms : null }); this.zniknie(ms); }
  zniknie(ms) { clearTimeout(this.zegar); if (ms) this.zegar = setTimeout(() => this.setState({ belka: false }), ms); }
  wznowBelke() { const s = this.state, ms = s.belka ? resztaBelki(s.belkaDo, s.auto) : null; if (ms === 0) this.setState({ belka: false }); else if (ms) this.zniknie(ms); }
  /* Grafika bez treści gaśnie razem z włącznikiem. Inaczej weszłaby na antenę sama, gdy treść się pojawi. */
  zgasPuste() {
    const s = this.state, x = this.ses(), puste = { temat: !x, nastepna: !x, sklad: !this.osoby().length, pasek: !this.partner(), kwadrat: !this.tablica().length }, l = Object.keys(puste).filter((f) => s[f] && puste[f]);
    if (l.length) this.setState(Object.fromEntries(l.map((f) => [f, false])));
  }
  /** Dlaczego nie da się teraz pokazać grafiki. Pusty tekst: można. */
  przeszkoda(id) {
    const x = this.ses(); if (!/^(temat|sklad|nastepna)$/.test(id)) return '';
    if (!x) return 'Najpierw wczytaj agendę albo dodaj sesję ręcznie.';
    if (id === 'sklad' && !this.osoby().length) return 'W tej sesji nie ma jeszcze żadnych nazwisk.';
    return id === 'nastepna' && !jestNastepna(this.state.sesje, x.key) ? 'To ostatnia sesja. Nie ma następnej do pokazania.' : '';
  }
  przelacz(id) { const kom = this.state[id] ? '' : this.przeszkoda(id); if (kom) this.setState({ kom }); else this.setState((s) => ({ [id]: !s[id] })); }
  pokaz(p) { this.setState({ osoba: { ...czysta(p), id: p.id }, belka: true, nastepna: false, wstega: null }); this.odlicz(this.state.auto); }
  chowajBelke() { clearTimeout(this.zegar); this.setState({ belka: false }); }
  belka() {
    const s = this.state; if (s.belka) return this.chowajBelke();
    if (s.osoba.imie.trim()) return this.pokaz(s.osoba);
    const l = this.osoby(); if (l.length) this.pokaz(l[0]); else this.setState({ kom: 'Najpierw wybierz osobę z listy albo wpisz ją w „Osoba spoza listy”.' });
  }
  pasekPartnera() { if (!this.partner()) this.setState({ kom: 'Do tej sesji nie wybrano jeszcze logo partnera.' }); else this.setState((s) => ({ pasek: !s.pasek })); }
  // Jedno logo zastępuje poprzednie. Przy „kilka naraz” kliknięcie dodaje logo do kolejki albo z niej usuwa.
  wybierzPartnera(id, pokaz) {
    const k = (this.ses() || {}).key || '', kilka = this.kilka();
    this.setState((s) => { const l = idy(s.wybor[k]).filter((x) => s.partnerzy.some((p) => p.id === x && !p.wyd)), n = !kilka ? [id] : l.includes(id) ? l.filter((x) => x !== id) : [...l, id]; return { wybor: { ...s.wybor, [k]: n }, pasek: !n.length ? false : pokaz && n.includes(id) ? true : s.pasek }; });
  }
  zmienKilka(on) { const k = (this.ses() || {}).key || ''; this.setState((s) => ({ kilka: on, wybor: on ? s.wybor : { ...s.wybor, [k]: idy(s.wybor[k]).slice(0, 1) } })); }
  zmienCoIle(v, pole = 'coIle') { const n = Math.round(+v); if (n >= 2 && n <= 3600) this.setState({ [pole]: n, kom: '' }); else this.setState({ kom: 'Czas zmiany logotypów musi być od 2 do 3600 sekund.' }); }
  /* Partnerzy wydarzenia */
  kwadrat() { if (!this.tablica().length) this.setState({ kom: 'Najpierw dodaj logotypy w części „Partnerzy wydarzenia”.' }); else this.setState((s) => ({ kwadrat: !s.kwadrat })); }
  pasekL() { return przebieg(this.state.wstega, stronyPaska(this.tablica()).length); }
  // Logo LF (albo belka) schodzi, pasek przewija kategorie raz i sam znika. Wtedy logo LF wraca, a belka z osobą już nie.
  wstega() {
    if (this.pasekL().zajete) return this.setState({ wstega: null });
    if (!this.tablica().length) return this.setState({ kom: 'Najpierw dodaj logotypy w części „Partnerzy wydarzenia”.' });
    clearTimeout(this.zegar);
    this.setState((s) => { const od = Date.now(); return { wstega: { od, start: od + (s.belka ? 1350 : s.logo || s.kwadrat ? 750 : 0), co: s.coIleW }, logo: s.logo || s.belka, belka: false }; }, () => this.poPasku());
  }
  poPasku() { clearTimeout(this.koniecP); const p = this.pasekL(); if (p.zajete) this.koniecP = setTimeout(() => this.pasekL().zajete ? this.poPasku() : this.setState({ wstega: null }), p.koniec - Date.now() + 30); }
  doGrupy(g, ids, tylkoDodaj) { this.setState((s) => { const l = idy(s.grupyW[g]).filter((x) => s.partnerzy.some((p) => p.id === x)); return { grupyW: { ...s.grupyW, [g]: ids.reduce((a, id) => !a.includes(id) ? [...a, id] : tylkoDodaj ? a : a.filter((x) => x !== id), l) } }; }); }
  wUzyciu(s, id) { return GRUPY_W.some(([g]) => idy(s.grupyW[g]).includes(id)); }
  widokWydarzenia(s) {
    const g = s.grupaW, wyb = this.wGrupie(g), wolne = s.partnerzy.filter((p) => p.wyd && !this.wUzyciu(s, p.id));
    return {
      coIleK: s.coIleK, zCoIleK: (e) => this.zmienCoIle(e.target.value, 'coIleK'), coIleW: s.coIleW, zCoIleW: (e) => this.zmienCoIle(e.target.value, 'coIleW'), ilePasek: (() => { const n = stronyPaska(this.tablica()).length; return n ? 'Cały pasek trwa ' + n * s.coIleW + ' s.' : ''; })(), dodajLogoW: (e) => this.dodajLogo(e, g),
      grupyW: GRUPY_W.map(([id, napis]) => { const n = this.wGrupie(id).length, on = id === g; return { key: id, napis, on, ile: n ? n + (n === 1 ? ' logo' : n % 10 > 1 && n % 10 < 5 && (n < 10 || n > 20) ? ' logotypy' : ' logotypów') : 'puste', klik: () => this.setState({ grupaW: id }), cls: on ? 'on' : '' }; }),
      logaW: s.partnerzy.map((p) => { const i = wyb.indexOf(p); return { ...p, key: p.id, wybrany: i >= 0, nr: i >= 0 ? i + 1 : '', etykieta: 'W grupie: ' + p.nazwa, cls: i >= 0 ? 'on' : '', klik: () => this.doGrupy(g, [p.id]) }; }),
      jestWGrupie: wyb.length > 0, wyczyscGrupe: () => this.setState((y) => ({ grupyW: { ...y.grupyW, [g]: [] } })), akcjeW: wyb.length > 0 || wolne.length > 0,
      nieuzywaneTekst: wolne.length ? 'Usuń nieużywane logotypy (' + wolne.length + ')' : '', usunNieuzywane: () => this.setState((y) => ({ partnerzy: y.partnerzy.filter((p) => !p.wyd || this.wUzyciu(y, p.id)) }))
    };
  }
  schowajWszystko() { clearTimeout(this.zegar); this.setState({ wstega: null, ...Object.fromEntries(FLAGI.map((f) => [f, false])) }); }
  // Po przejściu na ostatnią sesję, która już trwa, plansza „Następna sesja” schodzi. Sama z siebie nie znika, bo sesje się opóźniają.
  bezZapowiedzi(s, sesje, key) {
    const byla = (s.sesje.find((x) => x.key === s.wybrana) || s.sesje[0] || {}).key;
    return key === byla || jestNastepna(sesje, key) ? {} : { nastepna: false, ekran: { ...s.ekran, on: { ...s.ekran.on, nastepna: false } } };
  }
  // Sesja bez partnera chowa pasek, żeby na wizji nie został partner poprzedniej
  naSesje(key) { this.setState((s) => ({ wybrana: key, dzienA: null, kurO: 0, strO: 0, ...this.bezZapowiedzi(s, s.sesje, key), pasek: s.pasek && idy(s.wybor[key]).some((id) => s.partnerzy.some((p) => p.id === id && !p.wyd)) })); }
  sesjaObok(d) { const s = this.state, i = s.sesje.indexOf(this.ses()); if (s.sesje.length) this.naSesje(s.sesje[(i + d + s.sesje.length) % s.sesje.length].key); }
  ustaw(co, k, v) { const z = this.zakres(k, co); this.zapiszU(co, (u) => ({ ...u, [k]: Math.min(z[1], Math.max(z[0], v)) })); }
  stop() { clearTimeout(this.pt); clearInterval(this.pi); }
  /* Sześć pokręteł to zawsze te same grafiki. Parametr (rozmiar, wysokość, w bok) wybiera klawisz albo dotknięcie paska. */
  spisGalek(str = this.state.sdStrona) {
    const co = str === 'dioda' ? 'dioda' : 'stream', z = this.state.zestaw, g = co === 'dioda' ? this.grupyDiody() : NA_GALKACH;
    return { co, l: NA_GALKACH.map((x) => g.includes(x) && x + z in STD ? x + z : '') };
  }
  innyZestaw() { this.setState((s) => ({ zestaw: ZESTAWY[(ZESTAWY.findIndex((z) => z[0] === s.zestaw) + 1) % ZESTAWY.length][0] })); }
  // Wszystkie rozmiary naraz, o tyle samo punktów procentowych
  wszystkie(co, d) { const g = co === 'dioda' ? this.grupyDiody() : NA_GALKACH; this.zapiszU(co, (u) => { const o = { ...u }; for (const x of g) { const z = this.zakres(x + 's', co); o[x + 's'] = Math.min(z[1], Math.max(z[0], o[x + 's'] + d)); } return o; }); }
  kreci(i, d) { const { co, l } = this.spisGalek(); this.krecK(co, l[i], d, i); }
  krecK(co, k, d, i) {
    const iloscO = this.osoby().length || 1; if (!k) return;
    this.setState((s) => {
      const obr = s.obr.map((x, n) => n === i ? x + 15 * d : x);
      if (k === 'partner' || k === 'osoba') { const f = k === 'partner' ? 'kurP' : 'kurO', n = k === 'partner' ? this.sesyjne().length || 1 : iloscO; return { obr, [f]: (((s[f] + d) % n) + n) % n }; }
      const z = this.zakres(k, co), f = (u) => ({ ...u, [k]: Math.min(z[1], Math.max(z[0], u[k] + z[2] * (ODWROTNIE.includes(k) ? -d : d))) });
      return co === 'dioda' ? { obr, ekran: { ...s.ekran, u: f(s.ekran.u) } } : { obr, u: f(s.u) };
    });
  }
  trzymaj(i, d) { return () => { this.stop(); this.kreci(i, d); if (this.spisGalek().l[i]) this.pt = setTimeout(() => { this.pi = setInterval(() => this.kreci(i, d), 55); }, 320); }; }

  /* ---------- agenda ---------- */
  /** Czy na streamie albo diodzie widać coś, co zależy od wybranej sesji */
  sesjaNaWizji() { const st = this.naAntenie(), jest = (x) => !!(x.temat || x.sklad || x.nastepna || x.pasek); return jest(st) || (st.ekran2.wl && jest(st.ekran2.zmiany)); }
  async wczytaj() {
    let adres = this.state.zrodlo.trim(); if (!adres) return;
    if (!/^https?:\/\//i.test(adres)) adres = 'https://' + adres;
    this.setState({ zrodlo: adres, czyta: 'Otwieram stronę…', bladAgendy: '' });
    try {
      const w = this.state.wczytano, tenSam = !!w && domena(w.adres) === domena(adres);
      const a = await pobierzAgende(adres, siec, tenSam ? this.state.zapytanie : null, (czyta) => this.setState({ czyta }));
      this.setState((s) => {
        const { sesje, wybrana, zostala } = odswiez(s.sesje, s.wybrana, a.sesje, tenSam, this.sesjaNaWizji());
        return { sesje, dzienA: null, zapytanie: a.zrodlo, wczytano: { adres, kiedy: Date.now() }, wybrana, ...this.bezZapowiedzi(s, sesje, wybrana), czyta: '', kurO: 0, strO: 0, ...(zostala ? { kom: 'Sesji „' + zostala.tytul + '” nie ma już w agendzie na stronie. Zostaje na liście, bo jest na wizji. Zniknie po odświeżeniu agendy, gdy ją schowasz.' } : {}) };
      });
    } catch (e) { this.setState({ czyta: '', bladAgendy: e.message }); }
  }
  zmienSesje(f) { const k = (this.ses() || {}).key; this.setState((s) => ({ sesje: s.sesje.map((x) => x.key === k ? f(x) : x) })); }
  lista(f) { this.zmienSesje((x) => ({ ...x, ludzie: f(x.ludzie), reczna: true })); }
  // Wklejenie kilku komórek z Excela wypełnia kolejne wiersze i kolumny
  wklej(i, kol) {
    return (e) => {
      const t = (e.clipboardData ? e.clipboardData.getData('text') : '').replace(/\r/g, '').replace(/\n+$/, ''); if (!/[\t\n]/.test(t)) return;
      e.preventDefault(); const K = ['imie', 'funkcja', 'firma'];
      this.lista((l) => {
        const o = l.slice();
        t.split('\n').filter((x) => x.trim()).forEach((w, n) => { const p = { ...(o[i + n] || { ...os(), id: nowyId() }) }; w.split('\t').forEach((v, c) => { if (K[kol + c]) p[K[kol + c]] = v.replace(/^"|"$/g, '').trim(); }); o[i + n] = p; });
        return o;
      });
    };
  }
  widokAgendy(s, x) {
    // Sesje jednego dnia, a przy szukaniu ze wszystkich dni naraz
    const q = s.szukaj.trim().toLowerCase(), daty = [...new Set(s.sesje.map((y) => y.data))], dz = daty.includes(s.dzienA) ? s.dzienA : x ? x.data : '';
    const pasuje = (y) => q ? (y.tytul + ' ' + y.sala + ' ' + y.ludzie.map((p) => p.imie + ' ' + p.firma).join(' ')).toLowerCase().includes(q) : y.data === dz;
    const dni = daty.map((d) => ({ key: d || 'bez', nazwa: krotko(d) || 'Bez daty', pelny: dzien(d), on: !q && d === dz, cls: !q && d === dz ? 'on' : '', klik: () => this.setState({ dzienA: d, szukaj: '' }) }));
    const listaSesji = s.sesje.filter(pasuje).map((y) => ({ key: y.key, od: y.od, tytul: y.tytul || 'Sesja bez tytułu', wybrana: y === x, cls: y === x ? 'on' : '', opis: [q && krotko(y.data), y.sala, ileOsob(y.ludzie.filter((p) => p.imie.trim()).length)].filter(Boolean).join(', ') + (y.wlasna ? ', dodana ręcznie' : y.reczna ? ', poprawione' : ''), klik: () => this.naSesje(y.key) }));
    const pole = (i, k) => (e) => { const v = e.target.value; this.lista((l) => l.map((p, n) => n === i ? { ...p, [k]: v } : p)); };
    const zamien = (a, b) => () => this.lista((l) => { const w = l.slice(); [w[a], w[b]] = [w[b], w[a]]; return w; });
    const wl = (k) => (e) => { const v = e.target.value; this.zmienSesje((y) => ({ ...y, [k]: v })); if (k !== 'tytul' && k !== 'sala') this.setState((st) => ({ sesje: ukladaj(st.sesje) })); };
    const w = s.wczytano, l = x ? x.ludzie : [], razem = s.sesje.reduce((n, y) => n + y.ludzie.filter((p) => p.imie.trim()).length, 0);
    return {
      zrodlo: s.zrodlo, zmienZrodlo: (e) => this.setState({ zrodlo: e.target.value }), czyta: !!s.czyta, wczytajTekst: s.czyta || (w && domena(w.adres) === domena(s.zrodlo) ? 'Odśwież agendę' : 'Wczytaj agendę'), wczytaj: () => this.wczytaj(),
      odczyt: s.bladAgendy || (w ? domena(w.adres) + ': ' + ileSesji(s.sesje.length) + ', ' + ileOsob(razem) + '. Odczyt ' + new Date(w.kiedy).toLocaleString('pl-PL', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) + '.' : 'Może to być agenda dowolnego wydarzenia.'), odczytKolor: s.bladAgendy ? 'var(--zle)' : 'var(--mu)',
      szukaj: s.szukaj, zmienSzukaj: (e) => this.setState({ szukaj: e.target.value }), dni, listaSesji, nicNiePasuje: !!q && !listaSesji.length,
      dodajSesje: () => { const key = 'w-' + nowyId(), d = new Date(); this.setState((st) => { const sesje = ukladaj(st.sesje.concat({ key, tytul: 'Nowa sesja', data: (x && x.data) || new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10), od: '12:00', do: '', sala: '', web: [], ludzie: [], reczna: true, wlasna: true })); return { sesje, szukaj: '', dzienA: null, wybrana: key, ...this.bezZapowiedzi(st, sesje, key) }; }); },
      jestSesja: !!x, wlasnaSesja: !!(x && x.wlasna), zs: { tytul: wl('tytul'), data: wl('data'), od: wl('od'), do: wl('do'), sala: wl('sala') },
      usunSesje: () => this.setState((st) => { const sesje = st.sesje.filter((y) => y !== x), wybrana = najblizsza(sesje); return { sesje, dzienA: null, wybrana, ...this.bezZapowiedzi(st, sesje, wybrana) }; }),
      sesjaOpis: x ? [dzien(x.data), [x.od, x.do].filter(Boolean).join('–'), x.sala].filter(Boolean).join(', ') : '',
      poprawiona: !!(x && x.reczna && !x.wlasna && !x.nowaWeb && podpis(x.web || []) !== podpis(x.ludzie)), nowaWeb: !!(x && x.nowaWeb), webLista: x && x.web.length ? 'Są na niej teraz: ' + x.web.map((p) => p.imie).join(', ') + '.' : 'Nie ma na niej teraz żadnych nazwisk.',
      bezNazwiskAgenda: x && x.wlasna ? 'Dodaj pierwszą osobę przyciskiem poniżej.' : 'Na stronie nie ma jeszcze nazwisk do tej sesji. Pojawią się po odświeżeniu agendy, gdy organizator je doda. Możesz też wpisać je ręcznie.',
      zeStrony: () => this.zmienSesje((y) => ({ ...y, ludzie: zWeb(y.key, y.web), reczna: false, nowaWeb: false })), zostawMoja: () => this.zmienSesje((y) => ({ ...y, nowaWeb: false })),
      dodajOsobe: () => this.lista((a) => a.concat({ ...os(), id: nowyId() })),
      wiersze: l.map((p, i) => ({ ...p, key: p.id, id1: 'o1-' + p.id, id2: 'o2-' + p.id, id3: 'o3-' + p.id, e1: 'Imię i nazwisko, osoba ' + (i + 1), e2: 'Funkcja, osoba ' + (i + 1), e3: 'Firma, osoba ' + (i + 1),
        zImie: pole(i, 'imie'), zFunkcja: pole(i, 'funkcja'), zFirma: pole(i, 'firma'), wImie: this.wklej(i, 0), wFunkcja: this.wklej(i, 1), wFirma: this.wklej(i, 2), pierwszy: i === 0, ostatni: i === l.length - 1,
        wyzej: zamien(i, i - 1), nizej: zamien(i, i + 1), usun: () => this.lista((a) => a.filter((y) => y.id !== p.id)) }))
    };
  }

  /* ---------- logotypy ---------- */
  async dodajLogo(e, grupa) {
    const pliki = [...(e.target.files || [])]; e.target.value = ''; const uwagi = [], dodane = []; let ost = null;
    for (const f of pliki) {
      try {
        const o = await przygotujPartnera(f), plik = await siec.wgraj(o.blob, 'logo.png'), id = plik.split('/').pop();
        if (o.uwaga) uwagi.push(o.uwaga); ost = id; dodane.push(id);
        this.setState((s) => ({ partnerzy: s.partnerzy.some((p) => p.id === id) ? s.partnerzy.map((p) => p.id === id && p.wyd && !grupa ? { ...p, wyd: false } : p) : s.partnerzy.concat({ id, nazwa: o.nazwa, plik, ...(grupa ? { wyd: true } : {}) }) }));
      } catch (x) { uwagi.push(x.message); }
    }
    if (grupa) this.doGrupy(grupa, [...new Set(dodane)], true); else if (this.kilka()) { const juz = this.partnerzy().map((p) => p.id); [...new Set(dodane)].filter((id) => !juz.includes(id)).forEach((id) => this.wybierzPartnera(id, false)); } else if (ost && pliki.length === 1) this.wybierzPartnera(ost, false);
    this.setState({ kom: uwagi.join(' ') });
  }
  async wgrajZnak(e) {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const o = await przygotujZnak(f), plik = await siec.wgraj(o.blob, 'znak.png'); this.setState({ znak: { plik, uklad: o.uklad, nazwa: o.nazwa }, kom: o.uwaga }); } catch (x) { this.setState({ kom: x.message }); }
  }

  /* ---------- Stream Deck ---------- */
  przyciski(str = this.state.sdStrona) {
    const s = this.state, x = this.ses(), partner = this.partner(), wybrani = this.partnerzy(), osoby = this.osoby(), on = this.naAntenie();
    const B = BARWY[s.motyw], p = (tytul, klik, wl, { rodz = wl ? 'air' : '', ...inne } = {}) => ({ tytul, klik, px: Math.max(10, Math.min(15, Math.floor(190 / Math.max(...tytul.split(' ').map((w) => w.length), 1)))), etykieta: tytul, ...barwa(rodz, s.motyw), ...inne });
    const mini = (a, b, c, d) => ({ r: [a, b, c, d], mx: a, my: b, mw: c, mh: d });
    const wolny = { id: 'wolny', wolny: true, tytul: '', px: 13, klik: () => {}, etykieta: 'Wolny przycisk', ...barwa('empty', s.motyw) };
    // Do 9 pozycji w rzędzie; gdy jest ich więcej, ostatni przycisk przewija dalej
    const rzad = (l, str, pole, nr) => {
      if (l.length > 9) { const n = Math.ceil(l.length / 8), i = Math.min(str, n - 1); l = l.slice(i * 8, i * 8 + 8); while (l.length < 8) l.push(wolny); l.push(p('Dalej', () => this.setState({ [pole]: (i + 1) % n }), false, { pod: (i + 1) + ' z ' + n, rodz: 'nav', etykieta: 'Kolejne pozycje' })); }
      return l.concat(Array(9).fill(wolny)).slice(0, 9).map((k, i) => ({ ...k, id: nr + (i + 1) }));
    };
    const przel = (id) => () => this.przelacz(id), zlote = { rodz: 'on' }, dioda = this.diodaLista(), pusty9 = Array(9).fill(wolny), rzad9 = (l) => l.concat(pusty9).slice(0, 9);
    const MINI = { logo: mini(3, 13, 7, 7), belka: mini(3, 14, 24, 6), pasek: mini(23, 0, 14, 5), temat: mini(3, 2, 20, 5), sklad: mini(25, 5, 12, 13), kwadrat: mini(31, 14, 6, 6), wstega: mini(0, 19, 40, 4), nastepna: mini(0, 0, 40, 23) };
    // air: widać na streamie, led: widać na diodzie, on: wybrane. Kolory zależą od motywu.
    const kDiody = (d, duzy) => p(d.krotko, d.klik, false, { ...(d.on ? { rodz: 'led' } : {}), ...(duzy ? MINI[d.id] : {}), id: (duzy ? 'd-' : 'dm-') + d.id, pod: d.on && !d.widac ? 'czeka' : duzy ? '' : 'na diodzie', etykieta: (d.on ? 'Schowaj z diody: ' : 'Pokaż na diodzie: ') + d.tytul });
    const zDiody = p('Schowaj', () => this.schowajDiode(), false, { id: 'd-schowaj', pod: 'z diody', rodz: 'white', etykieta: 'Schowaj wszystko z diody' }), wlacz = p('Włącz diodę', () => this.zE({ wl: true }), false, { ...zlote, id: 'd-wlacz' });
    const strony = STRONY.map(([id, n]) => p(n, () => this.setState({ sdStrona: id }), false, { ...(str === id ? { rodz: 'white' } : { rodz: 'nav' }), id: str + ':' + id, etykieta: 'Strona: ' + n }));
    const sesjaL = p('Sesja', () => this.sesjaObok(-1), false, { id: 'sesja-poprzednia', pod: 'poprzednia', etykieta: 'Poprzednia sesja' }), sesjaP = p('Sesja', () => this.sesjaObok(1), false, { id: 'sesja-nastepna', pod: 'następna', etykieta: 'Następna sesja' });
    const partnerzy = (pokaz) => rzad(this.sesyjne().map((y) => p('', () => this.wybierzPartnera(y.id, pokaz), false, { plik: y.plik, etykieta: 'Partner: ' + y.nazwa, rodz: 'white', ...(!wybrani.includes(y) ? {} : pokaz && on.pasek ? { obw: B.ramkaAir, obwCls: 'obw-air' } : { obw: B.ac, obwCls: 'obw-on' }) })), s.strP, 'strP', pokaz ? 'partner' : 'wybor');
    const ukladanie = (co) => {
      const u = this.u(co), std = this.std(co), o = co === 'dioda' ? 'ud-' : 'us-', moje = co === 'dioda' ? s.ekran.moje : s.moje, razy = (f) => { const o = { ...std }; for (const k of ['bs', 'ps', 'ts', 'ls', 'ks', 'ws']) { const z = this.zakres(k, co); o[k] = Math.min(z[1], Math.max(z[0], Math.round(std[k] * f / 2) * 2)); } return o; };
      return [['Standard', std], co === 'dioda' ? ['Duża lista', duzaLista(s.ekran.w, s.ekran.h)] : ['Nad napisami', { ...std, by: 130 }], ['Mniejsze', razy(0.8)]].map(([n, y], i) => p(n, () => this.zapiszU(co, () => ({ ...y })), false, { ...(rowne(u, y) ? zlote : {}), id: o + (i + 1) })).concat([
        p('Moje', () => { if (moje) this.zapiszU(co, () => ({ ...std, ...moje })); }, false, { id: o + 'moje', pod: moje ? 'wczytaj' : 'puste', ...(moje && rowne(u, { ...std, ...moje }) ? zlote : {}) }), p('Zapisz', () => { if (co === 'dioda') this.zE({ moje: { ...u } }); else this.setState({ moje: { ...u } }); }, false, { id: o + 'zapisz', pod: 'jako Moje' }),
        ...ZESTAWY.map(([z, n]) => p(n, () => this.setState({ zestaw: z }), false, { id: o + 'z' + z, pod: 'pokrętła', ...(s.zestaw === z ? zlote : { rodz: 'nav' }), etykieta: 'Pokrętła ustawiają: ' + n }))]);
    };
    const znika = p('Belka znika', () => this.zmienAuto(AUTO[(AUTO.indexOf(s.auto) + 1) % AUTO.length]), false, { id: 'znika', pod: s.auto === '0' ? 'nie sama' : 'po ' + s.auto + ' s', etykieta: 'Belka znika sama: ' + (s.auto === '0' ? 'nie' : 'po ' + s.auto + ' s') });
    const naraz = (co) => [['mniej', -5, '−5%'], ['wiecej', 5, '+5%']].map(([id, d, pod]) => p('Wszystko', () => this.wszystkie(co, d), false, { id: (co === 'dioda' ? 'ud-' : 'us-') + id, pod, etykieta: 'Rozmiar wszystkich grafik ' + (co === 'dioda' ? 'na diodzie' : 'na streamie') + ': ' + pod }));
    const strona = {
      stream: () => [
        p('Logo', przel('logo'), s.logo, { ...MINI.logo, id: 'logo' }), p('Belka', () => this.belka(), s.belka, { ...MINI.belka, id: 'belka' }), p('Partner', () => this.pasekPartnera(), on.pasek, { ...MINI.pasek, id: 'pasek' }),
        p('Tytuł', przel('temat'), on.temat, { ...MINI.temat, id: 'temat' }), p('Lista', przel('sklad'), on.sklad, { ...MINI.sklad, id: 'sklad' }), p('Przerwa', przel('nastepna'), on.nastepna, { ...MINI.nastepna, id: 'nastepna' }), sesjaL, sesjaP,
        p('Schowaj', () => this.schowajWszystko(), false, { id: 'schowaj', pod: 'ze streamu', rodz: 'white', etykieta: 'Schowaj wszystko ze streamu' })
      ].concat(
        rzad(osoby.map((o) => { const c = czysc(o.imie.trim()); return p(nazwisko(o.imie).split('-')[0], () => { if (this.na(o) && !this.inne(o)) this.chowajBelke(); else this.pokaz(o); }, this.na(o), { pod: c.length > 1 ? c[0] : '', etykieta: (this.na(o) ? 'Schowaj: ' : 'Pokaż: ') + o.imie }); }), s.strO, 'strO', 'osoba'),
        partnerzy(true), strony.concat(s.ekran.wl ? dioda.slice(0, 3).map((d) => kDiody(d, false)).concat(Array(3).fill(wolny)).slice(0, 3) : [wlacz, wolny, wolny], [p('Partnerzy', () => this.kwadrat(), on.kwadrat, { ...MINI.kwadrat, id: 'kwadrat', pod: on.tablica.length ? '' : 'brak logo', etykieta: 'Płytka partnerów' }), p('Pasek', () => this.wstega(), !!on.wstega, { ...MINI.wstega, id: 'wstega', pod: on.tablica.length ? 'partnerów' : 'brak logo', etykieta: 'Pasek partnerów' })])),
      dioda: () => rzad9(dioda.map((d) => kDiody(d, true)).concat(Array(6).fill(wolny)).slice(0, 6).concat([sesjaL, sesjaP, zDiody])).concat(rzad9(ukladanie('dioda')), partnerzy(false), rzad9(strony.concat(dioda.slice(6).map((d) => kDiody(d, true)), naraz('dioda'), s.ekran.wl ? [] : [wlacz]))),
      sesje: () => {
        const ile = s.sesje.length, stron = ile > 27 ? Math.ceil(ile / 26) : 1, i = Math.min(s.strS, stron - 1), od = stron > 1 ? i * 26 : 0, dni = [...new Set(s.sesje.map((y) => y.data))];
        const l = s.sesje.slice(od, od + (stron > 1 ? 26 : 27)).map((y) => p(y.od || '–', () => this.naSesje(y.key), false, { pod: krotko(y.data), opis: y.tytul, etykieta: 'Sesja: ' + [krotko(y.data), y.od, y.tytul].filter(Boolean).join(' '), ...(y === x ? zlote : { rodz: dni.indexOf(y.data) % 2 ? 'nav' : '' }) }));
        while (l.length < 27) l.push(wolny); if (stron > 1) l[26] = p('Dalej', () => this.setState({ strS: (i + 1) % stron }), false, { pod: (i + 1) + ' z ' + stron, rodz: 'nav', etykieta: 'Kolejne sesje' });
        return l.map((k, i) => ({ ...k, id: 'ses' + (i + 1) })).concat(rzad9(strony));
      },
      uklad: () => rzad9(ukladanie('stream').concat([znika])).concat(rzad9(naraz('stream')), pusty9, rzad9(strony))
    };
    return strona[str]().map((k, i) => ({ ...k, key: i }));
  }
  /* Bitfocus Companion: wszystkie strony naraz. Każdy klawisz i każde pokrętło ma stałą nazwę, więc można je też położyć na własnej stronie w Companion. */
  dlaCompanion() {
    const k = {}, g = {}, strony = {}, galki = {}, nazwa = (co, x) => !x ? '' : /partner|osoba/.test(x) ? 'g-' + x : 'g-' + (co === 'dioda' ? 'd-' : 's-') + x;
    for (const [str] of STRONY) {
      strony[str] = this.przyciski(str).map((x) => { if (x.id !== 'wolny') k[x.id] = x; return x.id; });
      const { co, l } = this.spisGalek(str); galki[str] = Array.from({ length: 6 }, (_, i) => nazwa(co, l[i]));
    }
    for (const co of ['stream', 'dioda']) for (const x of Object.keys(STD)) g[nazwa(co, x)] = this.galka(co, x);
    for (const x of ['partner', 'osoba']) g['g-' + x] = this.galka('stream', x);
    return { strona: this.state.sdStrona, strony, galki, k, g };
  }
  polecenie(x) {
    if (this.state.pasywny || this.state.zamkniety || !x) return;
    const id = String(x.id || '');
    if (x.typ === 'dotyk') return this.innyZestaw();
    if (x.typ === 'klawisz') {
      for (const str of [x.strona, ...STRONY.map((y) => y[0])]) { if (!STRONY.some((y) => y[0] === str)) continue; const p = this.przyciski(str).find((y) => y.id === id); if (p) return p.klik(); }
    } else if (x.typ === 'ustaw') { // pokaż albo schowaj, bez przełączania tego, co już jest dobrze
      const d = x.ekran === 'dioda', on = d ? (this.state.ekran.ma[id] && this.state.ekran.on[id]) : id === 'wstega' ? this.pasekL().zajete : this.naAntenie()[id]; if (!!on !== !!x.on) this.polecenie({ typ: 'klawisz', id: d ? 'd-' + id : id });
    } else if (id.startsWith('g-')) {
      const m = /^g-(?:(s|d)-)?(\w+)$/.exec(id); if (!m || (m[1] ? !(m[2] in STD) : !/^(partner|osoba)$/.test(m[2]))) return; const co = m[1] === 'd' ? 'dioda' : 'stream';
      if (x.typ === 'obrot') this.krecK(co, m[2], Math.max(-60, Math.min(60, Math.round(+x.ile || 0))));
      else if (x.typ === 'wcisk') this.galka(co, m[2]).wcisnij();
    }
  }
  zmienPrzez(v) { if (v === this.state.sdPrzez) return; this.setState({ sdPrzez: v }); if (v === 'companion') this.deck.rozlacz(); else this.deck.wroc(); }
  galka(co, k) { return { ...this.galkaDane(co, k), ac: BARWY[this.state.motyw].ac, mu: BARWY[this.state.motyw].mu }; }
  galkaDane(co, k) {
    const s = this.state, osoby = this.osoby(), o = osoby[s.kurO] || osoby[0], ses = this.sesyjne(), par = ses[s.kurP] || ses[0], u = this.u(co), std = this.std(co);
      if (k === 'partner') return { nazwa: 'Wybór partnera', wart: par ? par.nazwa : 'brak logo', proc: par ? 100 * (ses.indexOf(par) + 1) / ses.length : 0, wcisnij: () => { if (par) this.wybierzPartnera(par.id, true); }, opisWcisk: par ? 'Pokaż partnera: ' + par.nazwa : 'Brak logo', mniej: 'Poprzedni partner', wiecej: 'Następny partner' };
      if (k === 'osoba') return { nazwa: 'Wybór osoby', wart: o ? nazwisko(o.imie) : 'brak nazwisk', proc: o ? 100 * (osoby.indexOf(o) + 1) / osoby.length : 0, wcisnij: () => { if (o) this.pokaz(o); }, opisWcisk: o ? 'Pokaż: ' + o.imie : 'Brak nazwisk', mniej: 'Poprzednia osoba', wiecej: 'Następna osoba' };
      if (!k) return { nazwa: '', wart: '', proc: 0, wcisnij: () => {}, opisWcisk: 'Wolne pokrętło', mniej: 'Wolne pokrętło, w lewo', wiecej: 'Wolne pokrętło, w prawo' };
      const z = this.zakres(k, co), n = GRUPY[k[0]] + { x: ' w bok', y: ' wysokość', s: ' rozmiar' }[k[1]], [a, b] = { x: ['w lewo', 'w prawo'], y: ['niżej', 'wyżej'], s: ['mniejszy', 'większy'] }[k[1]];
      return { nazwa: n, wart: jakTekst(k, u[k]), proc: 100 * (ODWROTNIE.includes(k) ? z[1] - u[k] : u[k] - z[0]) / (z[1] - z[0]), wcisnij: () => this.ustaw(co, k, std[k]), opisWcisk: n + ': przywróć domyślne', mniej: n + ': ' + a, wiecej: n + ': ' + b };
  }
  galki() {
    const s = this.state, { co, l } = this.spisGalek();
    return Array.from({ length: 6 }, (_, i) => this.galka(co, l[i])).map((d, i) => ({ ...d, key: i, kat: s.obr[i], wolne: !l[i], lewoStart: this.trzymaj(i, -1), prawoStart: this.trzymaj(i, 1), lewo: (e) => { if (!e.detail) this.kreci(i, -1); }, prawo: (e) => { if (!e.detail) this.kreci(i, 1); } }));
  }
  zmienAuto(v) { this.setState({ auto: v }); if (this.state.belka) this.odlicz(v); }

  /* ---------- widok ---------- */
  /** Który ekran ustawiają suwaki w Sterowaniu. Grafika nieużywana na diodzie ma tylko ustawienia streamu. */
  wyjscieW() { const s = this.state; return s.wyj === 'dioda' && s.ekran.ma[s.wyb] ? 'dioda' : 'stream'; }
  /** Pokaż albo schowaj na streamie: jedna droga dla miniatur, kafli i dużego przycisku */
  naStream(id) { this.wybierzG(id, 'stream'); if (id === 'belka') this.belka(); else if (id === 'pasek') this.pasekPartnera(); else if (id === 'kwadrat') this.kwadrat(); else if (id === 'wstega') this.wstega(); else this.przelacz(id); }
  naDiode(id) { this.wybierzG(id, 'dioda'); this.przelaczE(id); }
  wybierzG(wyb, wyj) { this.setState((s) => ({ wyb, wyj, odPodgladu: s.wyb === wyb ? s.odPodgladu : Date.now() })); }
  /** Stan streamu razem z grafiką, która dopiero czeka. Służy tylko do narysowania podglądu: nie trafia do state ani do programu. */
  przygotowane(st) {
    const s = this.state, id = s.wyb, osoba = s.osoba.imie.trim() ? st.osoba : czysta(this.osoby()[0] || os());
    if (this.wyjscieW() === 'dioda') return { ...st, osoba, ekran2: { ...st.ekran2, zmiany: { ...st.ekran2.zmiany, [id]: this.gotowa(id) } } };
    if (!this.gotowa(id) || (id !== 'logo' && st[id])) return st;
    if (id === 'belka') return { ...st, osoba, belka: true, nastepna: false, wstega: null };
    if (id === 'wstega') return { ...st, belka: false, wstega: { od: s.odPodgladu, start: s.odPodgladu, co: 86400 } };
    return { ...st, [id]: true };
  }
  gotowa(id) { return id === 'wstega' ? this.tablica().length > 0 : id === 'belka' ? !!this.state.osoba.imie.trim() || this.osoby().length > 0 : !!this.jest()[id]; }
  widokSterowania(s, st, nazwyP) {
    const wl = (id) => id === 'logo' ? s.logo : !!st[id], dioda = this.diodaLista(), co = this.wyjscieW(), osoba = s.osoba.imie.trim();
    const stanS = (id) => { const on = wl(id); return id === 'logo' ? (on && st.wstega ? 'Wróci po pasku' : on ? 'Widoczne' : s.belka ? 'Zejdzie z belką' : 'Schowane') : id === 'belka' ? (on ? osoba : osoba ? 'Schowane, ' + osoba : 'Wybierz osobę') : id === 'pasek' ? (on ? nazwyP : nazwyP ? 'Schowane, ' + nazwyP : 'Wybierz logo') : on ? 'Widoczne' : 'Schowane'; };
    const pole = (ekran) => (k) => {
      const d = ekran === 'dioda' ? dioda.find((y) => y.id === k.id) : null, brak = ekran === 'dioda' && !d, on = ekran === 'dioda' ? !!(d && d.on) : wl(k.id), [x, y, w, h] = k.m, sel = s.wyb === k.id && co === ekran;
      return { key: k.id, nazwa: k.nazwa, opis: k.opis, x, y, w, h, brak, on, sel, stan: brak ? (k.id === 'wstega' ? 'Tylko na streamie' : 'Nieużywane na diodzie') : d ? d.stan : stanS(k.id), etykieta: ekran === 'dioda' ? (on ? 'Schowaj z diody: ' : 'Pokaż na diodzie: ') + k.nazwa : (on ? 'Schowaj: ' : 'Pokaż: ') + k.nazwa,
        cls: (brak ? 'none' : on ? (ekran === 'dioda' ? 'led' : 'air') : '') + (sel ? ' sel' : ''), wybierz: () => this.wybierzG(k.id, ekran), klik: () => ekran === 'dioda' ? this.naDiode(k.id) : this.naStream(k.id) };
    };
    const S = KAFLE.map(pole('stream')), D = KAFLE.map(pole('dioda')), ile = (l) => { const n = l.filter((c) => c.on).length; return n ? 'Widoczne: ' + n : 'Pusto'; }, nr = KAFLE.findIndex((k) => k.id === s.wyb), k = KAFLE[nr], a = S[nr], b = D[nr], i = s.sesje.indexOf(this.ses());
    return {
      rzedy: [{ key: 's', nazwa: 'Stream', rodz: 'air', ile: ile(S), schowaj: () => this.schowajWszystko(), schowajOpis: 'Schowaj wszystko ze streamu', pusto: !S.some((c) => c.on), pola: S }, { key: 'd', nazwa: 'Dioda', rodz: 'led', ile: s.ekran.wl ? ile(D) : 'Wyłączona', schowaj: () => this.schowajDiode(), schowajOpis: 'Schowaj wszystko z diody', pusto: !D.some((c) => c.on), pola: D }],
      wybNazwa: k.u ? GRUPY_DLUGO[k.u] : k.nazwa, bezSuwakow: !k.u, suwakiW: k.u ? this.suwaki(co, k.u) : [], domyslnaTa: () => this.zapiszU(co, (u) => ({ ...u, ...Object.fromEntries(Object.keys(STD).filter((x) => x[0] === k.u).map((x) => [x, this.std(co)[x]])) })),
      doS: { on: co === 'stream', cls: co === 'stream' ? 'on' : '', klik: () => this.wybierzG(s.wyb, 'stream') }, doD: { on: co === 'dioda', cls: co === 'dioda' ? 'on' : '', brak: b.brak, klik: () => this.wybierzG(s.wyb, 'dioda') },
      prepNazwa: k.nazwa, prepCo: co, prepTlo: co === 'dioda' ? 'alfa' : s.tlo, stPrep: s.motyw === 'vmix' ? this.przygotowane(st) : null, prepStan: co === 'dioda' ? (b.on ? 'jest na diodzie' : this.gotowa(s.wyb) ? 'gotowe na diodę' : 'brak treści') : a.on ? 'jest na streamie' : this.gotowa(s.wyb) ? 'gotowe do pokazania' : 'brak treści',
      takeS: { cls: a.on ? 'air' : 'pri', tekst: a.on ? 'Schowaj' : 'Pokaż', etykieta: (a.on ? 'Schowaj ze streamu: ' : 'Pokaż na streamie: ') + k.nazwa, klik: a.klik }, takeD: { cls: b.on ? 'led' : '', tekst: b.on ? 'Schowaj z diody' : 'Pokaż na diodzie', brak: b.brak, klik: b.klik },
      kafle: KAFLE.map((g, n) => { const x = S[n], y = D[n], sel = g.id === s.wyb; return { ...x, nr: n + 1, nazwa: g.id === 'belka' && osoba ? 'Belka: ' + osoba : g.nazwa, podglad: 'Do podglądu: ' + g.nazwa, sel: sel ? 'sel' : '', hd: x.on ? 'air' : sel ? 'prep' : y.on ? 'led' : '', wybierz: () => this.wybierzG(g.id, 'stream'), cS: x.on ? 'air' : '', onS: x.on, kS: x.klik, eS: x.etykieta, sS: x.stan, cD: y.on ? 'led' : '', onD: y.on, kD: y.klik, bD: y.brak, eD: y.etykieta, sD: y.stan }; }),
      dalsze: s.sesje.slice(i + 1, i + 5).map((y) => ({ key: y.key, od: y.od || '–', tytul: y.tytul || 'Sesja bez tytułu', klik: () => this.naSesje(y.key) })), saDalsze: i >= 0 && i < s.sesje.length - 1,
      jestTabP: s.zakladka === 'sesja', jestTabG: s.zakladka !== 'sesja', tabP: s.zakladka === 'sesja' ? 'on' : '', tabG: s.zakladka !== 'sesja' ? 'on' : '', doTabP: () => this.setState({ zakladka: 'sesja' }), doTabG: () => this.setState({ zakladka: 'wydarzenie' }), kolumnyGrup: s.motyw === 'vmix' ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)', autoTutaj: s.motyw !== 'vmix'
    };
  }
  suwaki(co, g) {
    const uk = this.u(co);
    return [['s', 'Rozmiar'], ['y', 'Wysokość'], ['x', 'W bok']].filter(([j]) => g + j in STD).map(([j, n]) => {
      const k = g + j, z = this.zakres(k, co), o = ODWROTNIE.includes(k), min = o ? -z[1] : z[0], max = o ? -z[0] : z[1], wart = znakP(k, uk[k]);
      return { key: k, id: 'u-' + k, nazwa: n, pelna: GRUPY_DLUGO[g] + ': ' + n, jedn: j === 's' ? '%' : 'px', min, max, krok: j === 's' ? 1 : 2, wart, proc: Math.max(0, Math.min(100, 100 * (wart - min) / (max - min))).toFixed(1), zmien: (e) => { const v = Math.round(+e.target.value); if (e.target.value !== '' && !isNaN(v)) this.ustaw(co, k, znakP(k, v)); else this.forceUpdate(); } };
    });
  }
  renderVals() {
    const s = this.state, x = this.ses(), osoby = this.osoby(), partner = this.partner(), st = this.naAntenie(), panel = s.widok === 'panel', deck = s.widok === 'deck', agenda = s.widok === 'agenda', ekran = s.widok === 'ekran', ust = s.widok === 'ust', wybrani = this.partnerzy(), kilka = this.kilka(), nazwyP = wybrani.map((p) => p.nazwa).join(', '), naE = this.naDiodzie(), co2 = panel ? this.wyjscieW() : naE ? 'dioda' : 'stream', odbiera = s.wyjscia || (s.wy.ndi && (s.stan1.ndi || {}).odbiorcy);
    // Co widać na ekranie, słowami
    const lista = (pod) => ((pod.logo || pod.belka) && !pod.wstega ? ['Logo'] : []).concat(pod.belka ? ['Belka: ' + st.osoba.imie] : [], pod.pasek ? [(wybrani.length > 1 ? 'Partnerzy: ' : 'Partner: ') + nazwyP] : [], KAFLE.slice(3).filter((d) => pod[d.id]).map((d) => d.nazwa)).join(', ');
    const wS = lista(st), wD = lista(stanEkranu(st)), jestD = s.ekran.wl && !!wD;
    const naS = { tagS: wS ? 'air' : '', naS: 'Na streamie', liveS: wS || 'Pusto', ramkaS: wS ? 'ramka-air' : 'ramka-pusta' }, naD = { tagD: jestD ? 'led' : '', naD: s.ekran.wl ? 'Na diodzie' : 'Dioda wyłączona', liveD: wD || 'Pusto', ramkaD: jestD ? 'ramka-led' : 'ramka-pusta' };
    const wid = (w) => () => this.setState({ widok: w }), zakl = (key, nazwa) => ({ key, nazwa, on: s.widok === key, cls: s.widok === key ? 'on' : '', klik: wid(key) });
    const wpisz = (k) => (e) => { const v = e.target.value; this.setState((y) => ({ r: { ...y.r, [k]: v } })); }, zn = (k) => (e) => { const v = e.target.value; this.setState((y) => ({ napisy: { ...y.napisy, [k]: v } })); };
    const pol = s.sd === 'polaczony', nap = (l) => Object.keys(NAPISY).every((k) => s.napisy[k] === l[k]) ? 'on' : '', pusto = !st.wstega && !FLAGI.some((f) => st[f]), podglad = { ...st, logo: false, belka: false, pasek: false, temat: false, sklad: false, kwadrat: false, nastepna: false, wstega: null };
    const v = {
      st, znakCss: '.znak{background-repeat:no-repeat;background-image:url("' + (s.znak ? s.znak.plik : LOGO) + '")}',
      motyw: s.motyw, motywy: MOTYWY.map(([key, nazwa, kolor]) => ({ key, nazwa, kolor, on: s.motyw === key, cls: s.motyw === key ? 'on' : '', wyb: s.motyw === key ? 'wyb' : '', klik: () => this.setState({ motyw: key }) })),
      zakladki: [zakl('panel', 'Sterowanie'), zakl('agenda', 'Agenda'), zakl('szablony', 'Szablony'), zakl('deck', 'Stream Deck + XL'), zakl('ekran', 'Dioda')], ust, ustCls: ust ? 'on' : '', doUstawien: wid('ust'), doEkranu: wid('ekran'), doPanelu: wid('panel'), doAgendy: wid('agenda'),
      vmixKropka: !s.lacze ? 'zle' : odbiera ? 'ok' : '', vmixStan: s.zamkniety ? 'Program zamknięty' : !s.lacze ? 'Program nie działa. Uruchom LowerBird' : odbiera ? 'vMix odbiera grafikę' + (s.wyjscia ? '' : ' przez NDI') : 'vMix niepodłączony',
      pasywny: s.pasywny, przejmij: () => location.reload(), kom: s.kom, zamknijKom: () => this.setState({ kom: '' }),
      ...naS, ...naD, ...(naE ? { ramkaM: naD.ramkaD, tagM: naD.tagD, naM: naD.naD, liveM: naD.liveD } : { ramkaM: naS.ramkaS, tagM: naS.tagS, naM: naS.naS, liveM: naS.liveS }), co2, tloM: naE ? 'alfa' : s.tlo,
      bezDiody: !s.ekran.wl, diodaPusta: !this.diodaLista().some((d) => d.on), schowajDiode: () => this.schowajDiode(), pusto, schowajWszystko: () => this.schowajWszystko(), poprzedniaSesja: () => this.sesjaObok(-1), nastepnaSesja: () => this.sesjaObok(1),
      polozenieTytul: naE ? 'Położenie i rozmiar na diodzie' : 'Położenie i rozmiar na streamie',
      ekranWNaglowku: s.ekran.wl, ...this.naglowekEkranu(s), ...(ekran ? this.widokEkranu(s) : {}), ...(s.widok === 'szablony' ? this.widokSzablonow(s, st, !pusto || jestD) : {}), ...(panel ? this.widokSterowania(s, st, nazwyP) : {}),
      adresWyjscia: this.props.start.adres, wersja: this.props.start.wersja, folder: this.props.start.folder,
      ...this.widokNDI1(s), ...this.widokAktualizacji(s, !pusto),
      kopiujTekst: s.skopiowane ? 'Skopiowano' : 'Kopiuj adres', kopiuj: () => { navigator.clipboard.writeText(this.props.start.adres).then(() => { this.setState({ skopiowane: true }); setTimeout(() => this.setState({ skopiowane: false }), 2000); }, () => this.setState({ kom: 'Nie udało się skopiować. Zaznacz adres i skopiuj go ręcznie.' })); },
      znakOpis: !s.znak ? 'Teraz jest wersja zastępcza z przybliżonym ptakiem. Wgraj oryginał „Stacked” (PNG, co najmniej 2400 px szerokości, bez przycinania), a animacja zostanie taka sama.' : s.znak.uklad === 'czesci' ? s.znak.nazwa + '. Rozpoznane jako „Stacked”, działa pełna animacja z ptakiem.' : s.znak.nazwa + '. Inne proporcje niż „Stacked”, więc logo pokazuje się w całości, bez animacji liter i ptaka.',
      znakWlasny: !!s.znak, znakDomyslny: () => this.setState({ znak: null }), wgrajZnak: (e) => this.wgrajZnak(e),
      pola: [['partner', 'Pasek partnera'], ['sklad', 'Lista panelistów'], ['nastepna', 'Plansza na przerwę'], ['za', 'Nad odliczaniem'], ['start', 'Zamiast odliczania']].map(([k, nazwa], i) => ({ key: k, id: 'n' + (i + 1), nazwa, v: s.napisy[k], zmien: zn(k) })), clsPL: nap(NAPISY), clsEN: nap(NAPISY_EN), poPolsku: () => this.setState({ napisy: { ...NAPISY } }), poAngielsku: () => this.setState({ napisy: { ...NAPISY_EN } }),
      zamknijProgram: async () => { this.setState({ zamkniety: true }); if (this.es) this.es.close(); clearTimeout(this.doDysku); await siec.dane(JSON.stringify(this.doZapisu())).catch(() => {}); await this.deck.rozlacz(); await siec.koniec().catch(() => {}); this.setState({ lacze: false }); },

      ...(agenda ? this.widokAgendy(s, x) : {}), sesja: x || {}, brakSesji: !s.sesje.length, wybrana: x ? x.key : '', zmienSesje: (e) => this.naSesje(e.target.value),
      stTytul: { ...podglad, temat: !!x, sklad: osoby.length > 0 }, stBelka: { ...podglad, logo: true, belka: osoby.length > 0, osoba: czysta(osoby[0] || os()) },
      sesje: s.sesje.length ? s.sesje.map((y) => ({ key: y.key, opis: [krotko(y.data), y.od].filter(Boolean).join(', ') + '  ' + y.tytul })) : [{ key: '', opis: 'Agenda nie jest jeszcze wczytana' }],
      bezNazwisk: !osoby.length, bezNazwiskTekst: x ? 'Ta sesja nie ma jeszcze nazwisk. Dopisz je w Agendzie albo pokaż osobę spoza listy.' : 'Wczytaj agendę, a pojawią się tu prelegenci. Możesz też od razu wpisać osobę spoza listy.',
      auto: s.auto, zmienAuto: (e) => this.zmienAuto(e.target.value), tlo: s.tlo, zmienTlo: (e) => this.setState({ tlo: e.target.value }), gesto: osoby.length > 3 ? 'gesto' : '',
      ludzie: osoby.map((p) => { const on = this.na(p), inne = this.inne(p); return { ...p, key: p.id, opis: [p.funkcja, p.firma].filter((y) => y.trim()).join(', '), wiersz: on ? 'on' : '', cls: on && !inne ? 'air' : 'pri', przycisk: inne ? 'Podmień' : on ? 'Schowaj' : 'Pokaż', etykieta: (inne ? 'Podmień: ' : on ? 'Schowaj: ' : 'Pokaż: ') + p.imie, klik: () => { if (on && !inne) this.chowajBelke(); else this.pokaz(p); } }; }),
      formularz: s.formularz, formularzZamkniety: !s.formularz, r: s.r, otworzFormularz: () => this.setState({ formularz: true }), zamknijFormularz: () => this.setState({ formularz: false }), wpiszImie: wpisz('imie'), wpiszFunkcje: wpisz('funkcja'), wpiszFirme: wpisz('firma'), pokazReczna: () => { if (s.r.imie.trim()) this.pokaz({ ...s.r, id: 'spoza-listy' }); },
      ...(panel ? this.widokWydarzenia(s) : {}),
      partnerOpis: !this.sesyjne().length ? 'Dodaj logotypy partnerów: poziome, PNG z przezroczystym tłem, najlepiej 1320 × 364 px. Puste marginesy przytną się same.' : kilka ? 'Zaznacz logotypy w takiej kolejności, w jakiej mają się pokazywać.' : 'Wybór zapisuje się przy sesji.',
      partnerzy: this.sesyjne().map((p) => { const on = wybrani.includes(p); return { ...p, key: p.id, wybrany: on, cls: on ? 'on' : '', nr: kilka && on ? wybrani.indexOf(p) + 1 : '', klik: () => this.wybierzPartnera(p.id, false) }; }), dodajLogo: (e) => this.dodajLogo(e), bezPartnera: !partner, kilka, zKilka: (e) => this.zmienKilka(e.target.checked), coIle: s.coIle, zCoIle: (e) => this.zmienCoIle(e.target.value), usunLogoTekst: wybrani.length > 1 ? 'Usuń zaznaczone logotypy z listy (' + wybrani.length + ')' : 'Usuń wybrane logo z listy',
      odepnijPartnera: () => { const k = x ? x.key : ''; this.setState((y) => { const wybor = { ...y.wybor }; delete wybor[k]; return { wybor, pasek: false }; }); },
      usunPartnera: () => this.setState((y) => ({ partnerzy: y.partnerzy.flatMap((p) => !wybrani.includes(p) ? [p] : this.wUzyciu(y, p.id) ? [{ ...p, wyd: true }] : []), pasek: false, kurP: 0 })),
      grupy: (naE ? this.grupyDiody() : NA_GALKACH).map((g) => ({ key: g, tytul: GRUPY_DLUGO[g], suwaki: this.suwaki(co2, g), bezBoku: !(g + 'x' in STD) })), mniejWszystko: () => this.wszystkie(co2, -5), wiecejWszystko: () => this.wszystkie(co2, 5), domyslne: () => this.zapiszU(co2, () => ({ ...this.std(co2) })),
      zestawy: ZESTAWY.map(([z, n]) => ({ key: z, nazwa: n, on: s.zestaw === z, cls: s.zestaw === z ? 'on' : '', klik: () => this.setState({ zestaw: z }) })), innyZestaw: () => this.innyZestaw(),
      przyciski: deck ? this.przyciski() : [], pokretla: deck ? this.galki() : [], stop: this.stop, legenda: s.motyw === 'vmix' ? 'Zielony klawisz to stream, fioletowy to dioda.' : 'Czerwony klawisz to stream, niebieski to dioda.',
      ...(s.sdPrzez === 'companion' ? { sdKropka: s.companion ? 'ok' : '', sdStan: s.companion ? 'Companion połączony' : 'Companion nie jest jeszcze połączony', sdOpis: s.companion ? 'Klawisze i pokrętła rysuje ten panel, więc zostaw go otwartego.' : 'Moduł i gotowa strona są w folderze „Companion” obok programu. Kroki opisuje plik CZYTAJ - COMPANION.txt.' } : {
        sdKropka: pol ? 'ok' : s.sd === 'blad' ? 'zle' : '', sdStan: pol ? s.sdNazwa + ' połączony' : s.sd === 'blad' ? s.sdBlad : s.sd === 'niemozliwy' ? 'Ta przeglądarka nie obsługuje Stream Decka' : 'Podłącz Stream Deck do USB i kliknij Połącz',
        sdOpis: pol ? 'Bez aplikacji Elgato. Następnym razem połączy się sam po otwarciu panelu.' + (s.sdCzas ? ' Ostatnia zmiana strony: ' + s.sdCzas : '') : s.sd === 'niemozliwy' ? 'Otwórz panel w Chrome albo Edge.' : 'Zamknij aplikację Elgato, jeśli działa. Przeglądarka zapyta o zgodę tylko za pierwszym razem.' }),
      przezPanel: s.sdPrzez === 'panel', przezComp: s.sdPrzez === 'companion', clsPrzezP: s.sdPrzez === 'panel' ? 'on' : '', clsPrzezC: s.sdPrzez === 'companion' ? 'on' : '', doPaneluSD: () => this.zmienPrzez('panel'), doCompanion: () => this.zmienPrzez('companion'),
      sdBrak: s.sd === 'niemozliwy', sdPrzycisk: pol ? 'Rozłącz' : 'Połącz', sdCls: pol ? '' : 'pri', sdPolacz: () => { if (pol) this.deck.rozlacz(); else this.deck.polacz(); }
    };
    v.wyborTla = tplTlo(v); v.wyborAuto = tplAuto(v);
    if (panel) { v.partnerSesji = tplPartner(v); v.boczna = tplBoczna(v); }
    v.tresc = h(Fragment, { key: s.widok + (panel && s.motyw === 'vmix' ? '-vmix' : '') }, (ust ? tplUstawienia : s.widok === 'szablony' ? tplSzablony : agenda ? tplAgenda : deck ? tplDeck : ekran ? tplDioda : s.motyw === 'vmix' ? tplVmix : tplSterowanie)(v));
    return v;
  }
}
