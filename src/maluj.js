// Przerysowuje gotowy układ HTML na płótno, bo NDI i Spout potrzebują pikseli.
// Obsługuje dokładnie to, czego używają grafiki: przesunięcia i skalę, przycięcia, zaokrąglenia, jednolitą ramkę, cień, gradient, obrazy i tekst.
const liczby = (s) => (s.match(/-?[\d.]+(e-?\d+)?(px|%)?/g) || []);
const dl = (t, baza, s) => t.endsWith('%') ? parseFloat(t) / 100 * baza : parseFloat(t) * s;
const widoczny = (k) => k && k !== 'transparent' && !/^rgba\([^)]*,\s*0\)$/.test(k);
const przetnij = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
const pusty = (p) => p[2] <= p[0] || p[3] <= p[1];
const z2 = (v) => Math.round(v * 100) / 100;
// Za duże zaokrąglenia zmniejsza jak przeglądarka: wszystkie w tej samej proporcji
const zmiesc = ([a, b, c, d], w, h) => { const f = Math.min(1, w / Math.max(a + b, 1e-6), w / Math.max(c + d, 1e-6), h / Math.max(b + c, 1e-6), h / Math.max(a + d, 1e-6)); return [a, b, c, d].map((v) => v * f); };

export class Malarz {
  constructor() {
    this.p = document.createElement('canvas'); this.x = this.p.getContext('2d', { willReadFrequently: true });
    this.m = document.createElement('canvas').getContext('2d');
    this.obrazy = new Map(); this.kawalki = new Map(); this.teksty = new WeakMap(); this.przed = null;
  }
  rozmiar(w, h) { if (this.p.width !== w || this.p.height !== h) { this.p.width = w; this.p.height = h; this.przed = null; } }

  /** Zwraca prostokąty, które zmieniły się od poprzedniej klatki, już narysowane */
  klatka(korzen, w, h) {
    this.rozmiar(w, h); this.l = []; this.kadr = [0, 0, w, h];
    this.o = korzen.getBoundingClientRect();
    this.wejdz(korzen, 1, 1, this.kadr, null);
    const brud = this.roznice(this.l, this.przed); this.przed = this.l;
    for (const r of brud) this.rysuj(r);
    if (this.kawalki.size > 80) this.kawalki.clear();
    return brud;
  }

  /* ---------- spis rzeczy do narysowania ---------- */
  dodaj(klucz, pole, klip, wielokat, a, f) {
    const b = przetnij(pole, klip); if (pusty(b) || a <= 0) return;
    this.l.push({ k: klucz + '|' + klip.map(z2) + '|' + (wielokat ? wielokat.map(z2) : '') + '|' + z2(a), b, klip, wielokat, a, f });
  }
  wejdz(el, s, a, klip, wiel) {
    const c = getComputedStyle(el); if (c.display === 'none' || c.visibility === 'hidden') return;
    if (c.transform !== 'none') s *= parseFloat(liczby(c.transform)[0]);
    a *= +c.opacity; if (a <= 0) return;
    const q = el.getBoundingClientRect(), x = q.left - this.o.left, y = q.top - this.o.top, w = q.width, h = q.height, r = [x, y, x + w, y + h], rk = r.map(z2).join();
    const cp = c.clipPath;
    if (cp.startsWith('inset')) {
      const n = liczby(cp), g = n[0], p = n[1] ?? g, d = n[2] ?? g, lw = n[3] ?? p;
      klip = przetnij(klip, [x + dl(lw, w, s), y + dl(g, h, s), x + w - dl(p, w, s), y + h - dl(d, h, s)]);
    } else if (cp.startsWith('polygon')) { const n = liczby(cp); wiel = n.map((t, i) => i % 2 ? y + dl(t, h, s) : x + dl(t, w, s)); }
    if (pusty(klip)) return;
    if (c.boxShadow !== 'none') {
      const kol = c.boxShadow.match(/rgba?\([^)]*\)/)[0], n = liczby(c.boxShadow.replace(kol, '')).map((t) => parseFloat(t) * s), z = n[2] * 1.5 + 2;
      this.dodaj('cień' + rk + kol + n, [r[0] + n[0] - z, r[1] + n[1] - z, r[2] + n[0] + z, r[3] + n[1] + z], klip, wiel, a, (t) => {
        t.beginPath(); t.rect(-1e4, -1e4, 3e4, 3e4); t.rect(x, y, w, h); t.clip('evenodd');
        t.shadowColor = kol; t.shadowBlur = n[2]; t.shadowOffsetX = n[0] + 2e4; t.shadowOffsetY = n[1]; t.fillStyle = '#000'; t.fillRect(x - 2e4, y, w, h);
      });
    }
    const kolor = c.backgroundColor, tlo = c.backgroundImage, rogi = [c.borderTopLeftRadius, c.borderTopRightRadius, c.borderBottomRightRadius, c.borderBottomLeftRadius].map((v) => (parseFloat(v) || 0) * s), okragle = rogi.some((v) => v > 0), ramka = (parseFloat(c.borderTopWidth) || 0) * s;
    const pole = (t, b = 0) => { if (okragle) t.roundRect(x + b, y + b, w - 2 * b, h - 2 * b, zmiesc(rogi, w, h).map((v) => Math.max(0, v - b))); else t.rect(x + b, y + b, w - 2 * b, h - 2 * b); };
    if (widoczny(kolor)) this.dodaj('tło' + rk + kolor + (okragle ? rogi.map(z2) : ''), r, klip, wiel, a, (t) => { t.fillStyle = kolor; if (!okragle) return t.fillRect(x, y, w, h); t.beginPath(); pole(t); t.fill(); });
    if (tlo.startsWith('linear-gradient')) this.dodaj('gradient' + rk + tlo, r, klip, wiel, a, (t) => { t.fillStyle = this.gradient(t, tlo, x, y, w, h, s); t.fillRect(x, y, w, h); });
    else if (tlo.startsWith('url(')) this.obraz(tlo.slice(5, -2), c.backgroundSize, c.backgroundPosition, r, s, klip, wiel, a);
    if (ramka > 0) { const kr = c.borderTopColor; this.dodaj('ramka' + rk + kr + z2(ramka) + rogi.map(z2), r, klip, wiel, a, (t) => { t.fillStyle = kr; t.beginPath(); pole(t); pole(t, ramka); t.fill('evenodd'); }); }
    if (el.tagName === 'IMG') { if (el.src) this.obraz(el.src, c.objectFit, c.objectPosition, r, s, klip, wiel, a); return; }
    if (c.overflowX !== 'visible') { klip = przetnij(klip, r); if (pusty(klip)) return; }
    for (const n of el.childNodes) {
      if (n.nodeType === 1) { if (n.tagName !== 'STYLE') this.wejdz(n, s, a, klip, wiel); } else if (n.nodeType === 3 && n.data.trim()) this.tekst(n, el, c, r, s, klip, wiel, a);
    }
  }
  gradient(t, g, x, y, w, h, s) {
    const bok = g.includes('90deg'), d = bok ? w : h, o = bok ? t.createLinearGradient(x, 0, x + w, 0) : t.createLinearGradient(0, y, 0, y + h);
    for (const m of g.matchAll(/(rgba?\([^)]*\))\s*([\d.]+(?:px|%))/g)) o.addColorStop(Math.min(1, Math.max(0, dl(m[2], d, s) / d)), m[1]);
    return o;
  }
  /* Obraz przycięty do elementu: raz przeskalowany z oryginału, potem tylko kopiowany */
  obraz(url, rozmiar, poz, r, s, klip, wiel, a) {
    let o = this.obrazy.get(url); if (!o) { o = new Image(); o.src = url; this.obrazy.set(url, o); }
    if (!o.complete || !o.naturalWidth) return;
    const w = r[2] - r[0], h = r[3] - r[1]; let iw = o.naturalWidth, ih = o.naturalHeight;
    if (rozmiar === 'contain' || rozmiar === 'cover') { const f = Math[rozmiar === 'cover' ? 'max' : 'min'](w / iw, h / ih); iw *= f; ih *= f; } else if (/px/.test(rozmiar)) { const n = liczby(rozmiar); iw = parseFloat(n[0]) * s; ih = parseFloat(n[1] ?? n[0]) * s; } else { iw = w; ih = h; }
    const p = liczby(poz), px = dl(p[0], w - iw, s), py = dl(p[1] ?? '50%', h - ih, s);
    this.dodaj('obraz' + (url.length > 200 ? url.length : url) + r.map(z2) + z2(iw) + ',' + z2(px) + ',' + z2(py), r, klip, wiel, a, (t) => {
      const k = [url, z2(w), z2(h), z2(iw), z2(px), z2(py)].join('|'); let kaw = this.kawalki.get(k);
      if (!kaw) {
        const f = w * h > 1e6 ? 1 : 2; kaw = document.createElement('canvas'); kaw.width = Math.max(1, Math.ceil(w * f)); kaw.height = Math.max(1, Math.ceil(h * f));
        const c = kaw.getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.setTransform(kaw.width / w, 0, 0, kaw.height / h, 0, 0); c.drawImage(o, px, py, iw, ih); this.kawalki.set(k, kaw);
      }
      t.imageSmoothingQuality = 'medium'; t.drawImage(kaw, r[0], r[1], w, h);
    });
  }
  /* Tekst: podział na wiersze bierzemy z przeglądarki, raz na każdą zmianę treści */
  tekst(n, el, c, r, s, klip, wiel, a) {
    const krój = c.fontWeight + ' ' + c.fontSize + ' ' + c.fontFamily, odst = c.letterSpacing === 'normal' ? '0px' : c.letterSpacing, klucz = n.data + '|' + krój + '|' + odst + '|' + Math.round((r[2] - r[0]) / s * 4);
    let w = this.teksty.get(n);
    if (!w || w.klucz !== klucz) { w = { klucz, l: this.wiersze(n, el, c, krój, odst, r, s) }; this.teksty.set(n, w); }
    const kol = c.color, cien = c.textShadow !== 'none' ? c.textShadow : '', kc = cien && cien.match(/rgba?\([^)]*\)/)[0], nc = cien ? liczby(cien.replace(kc, '')).map((t) => parseFloat(t) * s) : [0, 0, 0], zc = cien ? nc[2] * 1.5 + Math.abs(nc[1]) + 2 : 0;
    for (const o of w.l) {
      const x = r[0] + o.x * s, y = r[1] + o.y * s;
      this.dodaj('tekst' + o.t + '|' + krój + kol + z2(x) + ',' + z2(y) + ',' + z2(s) + cien, [x - 4 * s - zc, y - 4 * s - zc, x + (o.w + 8) * s + zc, y + (o.h + 4) * s + zc], klip, wiel, a, (t) => {
        t.setTransform(s, 0, 0, s, x, y + o.b * s); t.font = krój; t.letterSpacing = odst; t.fontKerning = 'normal'; t.fillStyle = kol; t.textBaseline = 'alphabetic'; if (cien) { t.shadowColor = kc; t.shadowOffsetX = nc[0]; t.shadowOffsetY = nc[1]; t.shadowBlur = nc[2]; } t.fillText(o.t, 0, 0);
      });
    }
  }
  wiersze(n, el, c, krój, odst, r, s) {
    const z = document.createRange(), d = n.data, l = []; let gora = null;
    for (let i = 0; i < d.length; i++) {
      z.setStart(n, i); z.setEnd(n, i + 1); const q = z.getClientRects()[0]; if (!q || (!q.width && /\s/.test(d[i]))) { if (l.length) l[l.length - 1].t += ' '; continue; }
      if (gora === null || Math.abs(q.top - gora) > q.height * 0.4) { gora = q.top; l.push({ t: '', x: (q.left - this.o.left - r[0]) / s, y: (q.top - this.o.top - r[1]) / s, h: q.height / s }); }
      l[l.length - 1].t += d[i];
    }
    const m = this.m; m.font = krój; m.letterSpacing = odst; const met = m.measureText('Ag'), ile = parseInt(c.webkitLineClamp, 10), szer = (r[2] - r[0]) / s;
    if (ile && l.length > ile) { l.length = ile; const o = l[ile - 1]; o.t = o.t.trimEnd(); while (o.t && m.measureText(o.t + '…').width > szer) o.t = o.t.slice(0, -1).trimEnd(); o.t += '…'; }
    return l.map((o) => { const t = o.t.replace(/\s+/g, ' ').trimEnd(); return { ...o, t, b: Math.round(met.fontBoundingBoxAscent), w: m.measureText(t).width }; });
  }

  /* ---------- co się zmieniło ---------- */
  roznice(n, p) {
    const [, , W, H] = this.kadr; if (!p) return [[0, 0, W, H]];
    const licz = new Map(); p.forEach((o) => licz.set(o.k, (licz.get(o.k) || 0) + 1));
    const zm = []; n.forEach((o) => { const i = licz.get(o.k); if (i) licz.set(o.k, i - 1); else zm.push(o.b); });
    p.forEach((o) => { const i = licz.get(o.k); if (i) { licz.set(o.k, i - 1); zm.push(o.b); } });
    let l = zm.map((b) => [Math.max(0, Math.floor(b[0]) - 1), Math.max(0, Math.floor(b[1]) - 1), Math.min(W, Math.ceil(b[2]) + 1), Math.min(H, Math.ceil(b[3]) + 1)]).filter((b) => !pusty(b));
    for (let bylo = true; bylo;) { // łączy zachodzące na siebie
      bylo = false; const o = [];
      for (const b of l) { const c = o.find((q) => b[0] <= q[2] && q[0] <= b[2] && b[1] <= q[3] && q[1] <= b[3]); if (c) { c[0] = Math.min(c[0], b[0]); c[1] = Math.min(c[1], b[1]); c[2] = Math.max(c[2], b[2]); c[3] = Math.max(c[3], b[3]); bylo = true; } else o.push(b.slice()); }
      l = o;
    }
    return l;
  }
  rysuj(R) {
    const t = this.x; t.save(); t.beginPath(); t.rect(R[0], R[1], R[2] - R[0], R[3] - R[1]); t.clip(); t.clearRect(R[0], R[1], R[2] - R[0], R[3] - R[1]);
    for (const o of this.l) {
      if (pusty(przetnij(o.b, R))) continue;
      t.save(); t.beginPath(); t.rect(o.klip[0], o.klip[1], o.klip[2] - o.klip[0], o.klip[3] - o.klip[1]); t.clip();
      if (o.wielokat) { t.beginPath(); for (let i = 0; i < o.wielokat.length; i += 2) t[i ? 'lineTo' : 'moveTo'](o.wielokat[i], o.wielokat[i + 1]); t.closePath(); t.clip(); }
      t.globalAlpha = o.a; o.f(t); t.restore();
    }
    t.restore();
  }
}
