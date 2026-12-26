// Przygotowanie logotypów: przycięcie pustych marginesów, zmniejszenie, zapis jako PNG
const wczytaj = (plik) => new Promise((ok, no) => {
  const u = URL.createObjectURL(plik), i = new Image();
  i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(u), 5000); };
  i.onerror = () => { URL.revokeObjectURL(u); no(new Error('Nie udało się otworzyć obrazu „' + plik.name + '”.')); };
  i.src = u;
});
const plotno = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const naPng = (c) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Nie udało się przetworzyć obrazu.'))), 'image/png'));

function rysuj(i, maxW, maxH, powieksz) {
  const w0 = i.naturalWidth || 1000, h0 = i.naturalHeight || 1000, s = Math.min(maxW / w0, maxH / h0, powieksz ? 1e9 : 1), c = plotno(w0 * s, h0 * s), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height);
  return c;
}
// Ramka z treścią. Tło to przezroczystość albo biel (tylko gdy biel jest w rogach obrazu).
function ramka(c) {
  const { width: w, height: h } = c, d = c.getContext('2d').getImageData(0, 0, w, h).data;
  const px = (x, y) => (y * w + x) * 4, rogi = [px(0, 0), px(w - 1, 0), px(0, h - 1), px(w - 1, h - 1)];
  const alfa = rogi.some((p) => d[p + 3] < 20), biel = !alfa && rogi.every((p) => d[p] > 245 && d[p + 1] > 245 && d[p + 2] > 245);
  let x0 = w, y0 = h, x1 = -1, y1 = -1, jasne = 0, ile = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = px(x, y), a = d[p + 3], min = Math.min(d[p], d[p + 1], d[p + 2]);
    if (alfa ? a < 12 : biel && min > 244) continue;
    if (a > 128) { ile++; if (min > 225) jasne++; }
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { pusty: x1 < 0, x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1, tlo: !alfa && !biel, jasne: ile ? jasne / ile : 0 };
}

export async function przygotujPartnera(plik) {
  const i = await wczytaj(plik), svg = /svg/.test(plik.type) || /\.svg$/i.test(plik.name);
  const c = rysuj(i, svg ? 2400 : 3000, svg ? 1200 : 3000, svg), r = ramka(c);
  if (r.pusty) throw new Error('Obraz „' + plik.name + '” jest pusty.');
  // Miejsce na pasku to 330 x 91 px; zapisujemy do 4 razy więcej, żeby było ostro także po powiększeniu
  const s = Math.min(1320 / r.w, 364 / r.h, 1), o = plotno(r.w * s, r.h * s), x = o.getContext('2d');
  x.imageSmoothingQuality = 'high'; x.drawImage(c, r.x0, r.y0, r.w, r.h, 0, 0, o.width, o.height);
  const pokaz = Math.min(330 / r.w, 91 / r.h), uwagi = [];
  if (r.jasne > 0.9 && !r.tlo) uwagi.push('jest prawie białe, więc na białym pasku będzie niewidoczne. Potrzebna jest wersja ciemna lub kolorowa');
  if (r.tlo) uwagi.push('ma własne tło, które będzie widać na pasku. Lepszy będzie PNG z przezroczystym tłem');
  if (pokaz > 1 / 1.4) uwagi.push('jest małe (' + r.w + ' × ' + r.h + ' px bez marginesów) i może być nieostre');
  return { blob: await naPng(o), nazwa: plik.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Logo', uwaga: uwagi.length ? 'Logo „' + plik.name + '” ' + uwagi.join('. Poza tym ') + '.' : '' };
}

const PROP = 5387 / 4496;
export async function przygotujZnak(plik) {
  const i = await wczytaj(plik), prop = (i.naturalWidth || 1) / (i.naturalHeight || 1), czesci = Math.abs(prop / PROP - 1) < 0.015, svg = /svg/.test(plik.type) || /\.svg$/i.test(plik.name);
  let c = rysuj(i, 2700, 2700, svg);
  const r = ramka(c), mala = i.naturalWidth < 800 && !svg;
  if (r.pusty) throw new Error('Obraz „' + plik.name + '” jest pusty.');
  if (!czesci) { const o = plotno(r.w, r.h); o.getContext('2d').drawImage(c, r.x0, r.y0, r.w, r.h, 0, 0, r.w, r.h); c = o; }
  return { blob: await naPng(c), nazwa: plik.name, uklad: czesci ? 'czesci' : 'caly', uwaga: mala ? 'Logo ma tylko ' + i.naturalWidth + ' px szerokości i może być nieostre. Najlepiej co najmniej 1600 px.' : '' };
}
