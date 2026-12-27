// Stream Deck + XL podłączony wprost do przeglądarki (WebHID), bez aplikacji Elgato
import { getStreamDecks as znaneUrzadzenia, requestStreamDecks as zapytajOUrzadzenia } from '@elgato-stream-deck/webhid';

// Kodowanie JPEG od ręki. Biblioteka robi to przez toBlob, a Chrome odkłada toBlob na „wolną chwilę”:
// przy obciążonym komputerze każdy klawisz czekał wtedy nawet sekundę.
const koder = document.createElement('canvas'), kx = koder.getContext('2d', { willReadFrequently: true });
const naBajty = (t) => { const b = atob(t.slice(t.indexOf(',') + 1)), o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; };
async function encodeJPEG(dane, w, h) {
  if (koder.width !== w || koder.height !== h) { koder.width = w; koder.height = h; }
  kx.putImageData(new ImageData(new Uint8ClampedArray(dane.buffer, dane.byteOffset, w * h * 4), w, h), 0, 0);
  return naBajty(koder.toDataURL('image/jpeg', 0.9));
}
const getStreamDecks = () => znaneUrzadzenia({ encodeJPEG }), requestStreamDecks = () => zapytajOUrzadzenia({ encodeJPEG });

const KROJ = '"Barlow", system-ui, sans-serif';
const plotno = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const obrazy = new Map();
export const obraz = (src, gdy) => {
  let o = obrazy.get(src);
  if (!o) { const i = new Image(); o = { i, ok: false }; obrazy.set(src, o); i.onload = () => { o.ok = true; gdy(); }; i.src = src; }
  return o.ok ? o.i : null;
};
function dopasuj(x, t, waga, px, max, min = 9) { for (; px > min; px--) { x.font = `${waga} ${px}px ${KROJ}`; if (x.measureText(t).width <= max) break; } x.font = `${waga} ${px}px ${KROJ}`; return px; }

export class Deck {
  constructor(na) { this.na = na; this.d = null; this.bylo = []; this.pasek = []; this.chce = null; this.zajety = false; this.wylaczony = false; this.gotowe = new Map(); }
  get mozliwy() { return 'hid' in navigator; }

  async start(czekaj) {
    this.wylaczony = !!czekaj;
    if (!this.mozliwy) { this.na.stan('niemozliwy'); return; }
    navigator.hid.addEventListener('connect', () => { if (!this.d && !this.wylaczony) this.sprobuj(); });
    navigator.hid.addEventListener('disconnect', (e) => { if (this.d && e.device === this.d.hid.device) this.odlaczony(); });
    if (!czekaj) await this.sprobuj();
  }
  async wroc() { this.wylaczony = false; await this.sprobuj(); }
  async sprobuj() { try { const l = await getStreamDecks(); if (l.length) await this.przyjmij(l); else this.na.stan('brak'); } catch (e) { this.na.stan('blad', opis(e)); } }
  async polacz() {
    this.wylaczony = false;
    try {
      const znane = await getStreamDecks().catch(() => []);
      const l = znane.length ? znane : await requestStreamDecks();
      if (l.length) await this.przyjmij(l);
    } catch (e) { this.na.stan('blad', opis(e)); }
  }
  async przyjmij(l) {
    const d = l.find((x) => x.modelInfo.id === 'plus-xl') || l[0];
    for (const x of l) if (x !== d) x.close().catch(() => {});
    this.d = d; this.bylo = []; this.pasek = []; this.gotowe.clear();
    // Pakiety jednego obrazu idą razem, a nie każdy po potwierdzeniu poprzedniego. Kolejność pilnuje system.
    const u = d.hid; if (u && u.reportQueue) { u.reportQueue.concurrency = 2; u.sendReports = (l) => u.reportQueue.add(() => Promise.all(l.map((b) => u.device.sendReport(b[0], b.subarray(1))))); }
    this.klawisze = d.modelInfo.controls.filter((c) => c.type === 'button').sort((a, b) => a.row - b.row || a.column - b.column);
    this.kolejnosc = this.klawisze.filter((k) => k.feedbackType === 'lcd').sort((a, b) => (b.row === 3 && b.column < 4) - (a.row === 3 && a.column < 4) || a.row - b.row || a.column - b.column);
    this.lcd = d.modelInfo.controls.find((c) => c.type === 'lcd-segment' && c.drawRegions);
    // Na mniejszych modelach pokazujemy tyle kolumn, ile się zmieści
    d.on('down', (c) => { if (c.type === 'button') this.na.klawisz(c.row * 9 + c.column); else this.na.wcisk(c.index); });
    d.on('rotate', (c, ile) => this.na.obrot(c.index, ile));
    d.on('lcdShortPress', (c, p) => this.na.wcisk(Math.floor(p.x / (c.pixelSize.width / 6)), true));
    d.on('error', () => this.odlaczony());
    this.na.stan('polaczony', d.modelInfo.name);
    try { await d.clearPanel(); await d.setBrightness(85); } catch (e) { /* rysowanie i tak spróbuje */ }
    this.maluj();
  }
  odlaczony() { const d = this.d; this.d = null; if (d) { d.removeAllListeners(); d.close().catch(() => {}); } this.na.stan('brak'); }
  async rozlacz() { this.wylaczony = true; const d = this.d; this.d = null; if (d) { d.removeAllListeners(); try { await d.resetToLogo(); } catch (e) { /* */ } await d.close().catch(() => {}); } this.na.stan('brak'); }

  /** Przyjmuje te same dane, z których rysuje się podgląd w panelu */
  pokaz(przyciski, pokretla) { this.chce = [przyciski, pokretla]; this.maluj(); }
  /* Gotowe pakiety trzymamy w pamięci: powrót na stronę, która już była, nie wymaga rysowania ani kodowania */
  async wyslij(klucz, przygotuj) {
    let g = this.gotowe.get(klucz); const t = performance.now();
    if (g) this.gotowe.delete(klucz); else g = await przygotuj();
    this.gotowe.set(klucz, g); if (this.gotowe.size > 700) this.gotowe.delete(this.gotowe.keys().next().value);
    const c = this.czas, t1 = performance.now(); c.ile++; c.rysuje += t1 - t; c.pakiety += g.do_not_touch.length;
    this.wToku.push(this.d.sendPreparedBuffer(g)); if (this.wToku.length > 2) await this.wToku.shift();
    c.wysyla += performance.now() - t1;
  }
  async maluj() {
    if (this.zajety || !this.d || !this.chce) return;
    this.zajety = true; const start = performance.now(); this.czas = { ile: 0, rysuje: 0, wysyla: 0, pakiety: 0 }; this.wToku = [];
    try {
      let praca = true;
      while (praca && this.d) {
        praca = false;
        // Najpierw zakładki stron z dolnego rzędu, potem od góry, na końcu pasek nad pokrętłami
        for (const k of this.kolejnosc) {
          const p = this.chce[0][k.row * 9 + k.column]; if (!p) continue;
          const o = p.plik ? obraz(p.plik, () => this.maluj()) : null, s = JSON.stringify([p.tytul, p.pod, p.opis, p.grad, p.kolor, p.obw, p.r, p.plik, !!o]);
          if (this.bylo[k.index] === s) continue;
          this.bylo[k.index] = s; praca = true;
          await this.wyslij(k.index + s, () => { const { width: w, height: h } = k.pixelSize; return this.d.prepareFillKeyBuffer(k.index, klawisz(p, w, h, o).getContext('2d').getImageData(0, 0, w, h).data, { format: 'rgba' }); });
        }
        for (let i = 0; this.lcd && i < 6; i++) {
          const g = this.chce[1][i], s = JSON.stringify([g.nazwa, g.wart, Math.round(g.proc), g.ac]);
          if (this.pasek[i] === s) continue;
          this.pasek[i] = s; praca = true;
          await this.wyslij('p' + i + s, () => { const w = this.lcd.pixelSize.width / 6, h = this.lcd.pixelSize.height; return this.d.prepareFillLcdRegion(this.lcd.id, i * w, 0, new Uint8Array(segment(g, w, h, i).getContext('2d').getImageData(0, 0, w, h).data.buffer), { format: 'rgba', width: w, height: h }); });
        }
      }
      await Promise.all(this.wToku);
      if (this.czas.ile > 8 && this.na.czas) this.na.czas({ ...this.czas, razem: performance.now() - start });
    } catch (e) { this.wToku.forEach((x) => x.catch(() => {})); if (this.d) this.na.stan('blad', opis(e)); this.d = null; }
    this.zajety = false;
  }
}

const opis = (e) => /open the device|NotAllowed|Failed to open/i.test(String(e && (e.message || e.name))) ? 'Urządzenie jest zajęte. Zamknij aplikację Elgato Stream Deck i spróbuj ponownie.' : 'Nie udało się połączyć: ' + (e && e.message ? e.message : e);

export function klawisz(p, w, h, img) {
  const c = plotno(w, h), x = c.getContext('2d', { willReadFrequently: true }), s = w / 80;
  const cien = x.createLinearGradient(0, 0, 0, h), n = p.grad.length; p.grad.forEach((k, i) => cien.addColorStop(n > 2 && i === 1 ? 0.45 : i / (n - 1), k));
  x.fillStyle = cien; x.fillRect(0, 0, w, h);
  // Wybrane logo: kolorowa ramka z ciemną linią od środka, tło zostaje białe
  if (p.obw) { const a = 5 * s, b = 8 * s; x.fillStyle = p.obw; x.fillRect(0, 0, w, h); x.fillStyle = '#111'; x.fillRect(a, a, w - 2 * a, h - 2 * a); x.fillStyle = cien; x.fillRect(b, b, w - 2 * b, h - 2 * b); }
  x.textAlign = 'center'; x.textBaseline = 'middle';
  if (img) { const m = Math.min((w - 22 * s) / img.width, (h - 22 * s) / img.height); x.imageSmoothingQuality = 'high'; x.drawImage(img, (w - img.width * m) / 2, (h - img.height * m) / 2, img.width * m, img.height * m); return c; }
  const linie = [], max = w - 6 * s;
  // Dłuższy tytuł z kilku słów łamiemy, pojedyncze długie słowo zmniejszamy
  const sl = (p.tytul || '').split(' ').filter(Boolean); let px = Math.round(14 * s);
  for (const t of sl) px = Math.min(px, dopasuj(x, t, 700, Math.round(14 * s), max));
  x.font = `700 ${px}px ${KROJ}`;
  for (const t of sl) { const o = linie[linie.length - 1]; if (o && x.measureText(o + ' ' + t).width <= max) linie[linie.length - 1] = o + ' ' + t; else linie.push(t); }
  const lh = px * 1.2, pod = p.pod ? 15 * s : 0, mini = p.r ? 30 * s : 0, drobne = p.opis ? wiersze(x, p.opis, max, 10 * s, 2) : [], dol = drobne.length * 12 * s + (drobne.length ? 5 * s : 0); x.font = `700 ${px}px ${KROJ}`; let y = (h - (mini + linie.length * lh + (p.pod ? 4 * s + pod : 0) + dol)) / 2;
  if (p.r) { const mx = (w - 44 * s) / 2; x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(mx, y, 44 * s, 25 * s); x.fillStyle = '#fff'; const [a, b, e, f] = p.r; x.fillRect(mx + a * 1.1 * s, y + b * 1.087 * s, e * 1.1 * s, f * 1.087 * s); y += mini; }
  x.fillStyle = p.kolor;
  for (const l of linie) { x.fillText(l, w / 2, y + lh / 2); y += lh; }
  if (p.pod) { dopasuj(x, p.pod, 600, Math.round(12.5 * s), max); x.globalAlpha = 0.86; x.fillText(p.pod, w / 2, y + 4 * s + pod / 2); x.globalAlpha = 1; y += 4 * s + pod; }
  if (drobne.length) { x.font = `600 ${10 * s}px ${KROJ}`; drobne.forEach((t, i) => x.fillText(t, w / 2, y + 5 * s + (i + 0.5) * 12 * s)); }
  return c;
}
// Długi opis w najwyżej kilku wierszach, z wielokropkiem
function wiersze(x, t, max, px, ile) {
  x.font = `600 ${px}px ${KROJ}`; const l = [];
  for (const s of t.split(' ')) { const o = l[l.length - 1]; if (o && x.measureText(o + ' ' + s).width <= max) l[l.length - 1] = o + ' ' + s; else l.push(s); }
  const skroc = (o) => { while (o && x.measureText(o + '…').width > max) o = o.slice(0, -1); return o.trimEnd() + '…'; };
  const o = l.slice(0, ile).map((v) => x.measureText(v).width > max ? skroc(v) : v); if (l.length > ile) o[ile - 1] = skroc(l[ile - 1]); return o;
}
export function segment(g, w, h, i) {
  const c = plotno(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
  if (i) { x.fillStyle = '#333'; x.fillRect(0, 12, 1, h - 24); }
  x.textBaseline = 'middle'; x.textAlign = 'left';
  x.fillStyle = g.mu; dopasuj(x, g.nazwa, 600, 19, w - 26); x.fillText(g.nazwa, 14, 24);
  x.fillStyle = '#fff'; dopasuj(x, g.wart, 700, 27, w - 26, 13); x.fillText(g.wart, 14, 54);
  x.fillStyle = '#333'; x.fillRect(14, 78, w - 28, 7); x.fillStyle = g.ac; x.fillRect(14, 78, (w - 28) * Math.max(0, Math.min(100, g.proc)) / 100, 7);
  return c;
}
