// Bitfocus Companion: panel rysuje klawisze i pokrętła, program przekazuje je modułowi, a moduł odsyła naciśnięcia
import { klawisz, segment, obraz } from './deck.js';

const KLUCZ = (p) => JSON.stringify([p.tytul, p.pod, p.opis, p.grad, p.kolor, p.obw, p.r, p.plik]), GALKA = (g) => JSON.stringify([g.nazwa, g.wart, Math.round(g.proc), g.ac]);
// Oddaje sterowanie przeglądarce między porcjami. Bez setTimeout, bo w zasłoniętym oknie Chrome go spowalnia.
const oddech = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });

export class Companion {
  constructor(wyslij) { this.wyslij = wyslij; this.ile = 0; this.dane = null; this.byly = new Map(); this.gotowe = new Map(); this.uklad = ''; this.praca = false; }
  odNowa() { this.byly.clear(); this.uklad = ''; this.maluj(); }
  /** dane: { strona, strony: { stream: [id klawiszy] }, galki: { stream: [id pokręteł] }, k: { id: klawisz }, g: { id: pokrętło } } */
  pokaz(dane) { this.dane = dane; this.maluj(); }
  narysuj(id, p, galka) {
    const o = !galka && p.plik ? obraz(p.plik, () => { this.byly.delete(id); this.maluj(); }) : null, s = galka ? 'g' + GALKA(p) : 'k' + KLUCZ(p) + !!o;
    let g = this.gotowe.get(s); if (g) { this.gotowe.delete(s); this.gotowe.set(s, g); return g; }
    const c = galka ? segment(p, 200, 100, 1) : klawisz(p, 112, 112, o);
    g = { o: c.toDataURL('image/png').slice(22), t: galka ? p.nazwa + '\n' + p.wart : [p.tytul, p.pod].filter(Boolean).join('\n'), tlo: galka ? '#000000' : p.tlo, kol: galka ? '#ffffff' : p.kolor };
    this.gotowe.set(s, g); if (this.gotowe.size > 900) this.gotowe.delete(this.gotowe.keys().next().value);
    return g;
  }
  async maluj() {
    if (this.praca || !this.ile || !this.dane) return;
    this.praca = true;
    try {
      for (let zmiana = true; zmiana && this.ile;) {
        zmiana = false; const d = this.dane, uklad = JSON.stringify([d.strona, d.strony, d.galki]), paczka = {}; let n = 0, t0 = performance.now();
        // Najpierw to, co widać na otwartej stronie
        const pierwsze = new Set([...(d.strony[d.strona] || []), ...(d.galki[d.strona] || [])]), wszystkie = [...Object.keys(d.k), ...Object.keys(d.g)].sort((a, b) => pierwsze.has(b) - pierwsze.has(a));
        for (const id of wszystkie) {
          const galka = !d.k[id], p = d.k[id] || d.g[id], s = galka ? GALKA(p) : KLUCZ(p) + (p.plik ? !!obraz(p.plik, () => this.maluj()) : '');
          if (this.byly.get(id) === s) continue;
          this.byly.set(id, s); paczka[id] = this.narysuj(id, p, galka); n++;
          if (n >= 12 && (n >= 48 || performance.now() - t0 > 10)) { zmiana = true; break; }
        }
        if (n || uklad !== this.uklad) { this.uklad = uklad; await this.wyslij(JSON.stringify({ strona: d.strona, strony: d.strony, galki: d.galki, wyglad: paczka })); }
        if (zmiana) await oddech(); else if (d !== this.dane) zmiana = true;
      }
    } catch (e) { this.byly.clear(); this.uklad = ''; } // program chwilowo nie odpowiada; po powrocie połączenia wyślemy całość
    this.praca = false;
  }
}
