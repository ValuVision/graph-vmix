import { h, render } from 'preact';
import { Panel } from './Panel.js';
import { Grafika } from './Grafika.js';
import { siec } from './siec.js';
import { Ekran, createRef } from './ekran.js';
import { Malarz } from './maluj.js';

const korzen = document.getElementById('app');
const fonty = () => Promise.race([Promise.all(['900 68px Lato', '700 31px Lato', '700 16px Jakarta'].map((f) => document.fonts.load(f, 'Aaąłż09'))), new Promise((r) => setTimeout(r, 4000))]).catch(() => {});

// Klawisze Stream Decka rysujemy na płótnie, więc ich krój musi być gotowy przed pierwszym obrazem
const fontyPanelu = () => Promise.race([Promise.all([400, 500, 600, 700].map((w) => document.fonts.load(w + ' 16px Barlow', 'Aaąłż09'))), new Promise((r) => setTimeout(r, 4000))]).catch(() => {});

// Po aktualizacji programu otwarte wyjścia same wczytują nową wersję
const pilnujWersji = () => { let wersja = null; return async (ok) => { if (!ok) return; const v = await siec.start().then((x) => x.wersja).catch(() => null); if (wersja && v && v !== wersja) location.reload(); wersja = v || wersja; }; };

async function wyjscie() {
  document.documentElement.className = 'wyjscie';
  await fonty();
  const skaluj = () => { korzen.style.transform = 'scale(' + innerWidth / 1920 + ')'; }; addEventListener('resize', skaluj); skaluj();
  siec.sluchaj('wyjscie', '', { stan: (s) => render(h(Grafika, { zawsze: true, ...(s || {}) }), korzen), lacze: pilnujWersji() });
}

// Drugi ekran w oknie na monitorze (?okno) albo jako Web Browser w vMix
async function ekran2() {
  const okno = new URLSearchParams(location.search).has('okno'), body = document.body.style;
  document.documentElement.className = 'wyjscie'; document.title = 'Grafika vMix: ekran 2';
  if (okno) document.documentElement.classList.add('okno');
  await fonty();
  let e = {}; const pelny = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {});
  const skaluj = () => {
    const W = e.w || 1920, H = e.h || 1080, piksele = okno && e.okno === 'piksele', k = !okno ? innerWidth / W : piksele ? 1 / devicePixelRatio : Math.min(innerWidth / W, innerHeight / H);
    const x = okno && !piksele ? (innerWidth - W * k) / 2 : 0, y = okno && !piksele ? (innerHeight - H * k) / 2 : 0;
    Object.assign(korzen.style, { width: W + 'px', height: H + 'px', transform: `translate(${x}px,${y}px) scale(${k})` });
  };
  addEventListener('resize', skaluj);
  if (okno) {
    body.background = '#000'; const rada = document.getElementById('rada'); let t;
    addEventListener('dblclick', pelny); addEventListener('keydown', (x) => { if (x.key === 'f' || x.key === 'F' || x.key === 'Enter') pelny(); });
    addEventListener('mousemove', () => { document.documentElement.classList.add('mysz'); rada.hidden = !!document.fullscreenElement; clearTimeout(t); t = setTimeout(() => { document.documentElement.classList.remove('mysz'); rada.hidden = true; }, 2500); });
    const swiec = () => { if (document.visibilityState === 'visible' && navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); }; swiec(); document.addEventListener('visibilitychange', swiec);
  }
  siec.sluchaj('ekran2', '', { stan: (s) => { e = (s && s.ekran2) || {}; skaluj(); render(e.wl ? h(Ekran, { st: s }) : null, korzen); }, lacze: pilnujWersji() });
}

// Jednakowe piksele z rzędu zapisuje jako jedną liczbę i kolor: czysta grafika maleje kilkadziesiąt razy
function spakuj(a, o, d) {
  const n = a.length; let i = 0;
  while (i < n) {
    let v = a[i], j = i + 1; while (j < n && a[j] === v) j++;
    if (j - i >= 3) { o[d++] = 0x80000000 + (j - i); o[d++] = v; i = j; continue; }
    const pocz = i, gl = d++;
    while (i < n) { v = a[i]; if (i + 2 < n && a[i + 1] === v && a[i + 2] === v) break; o[d++] = v; i++; }
    o[gl] = i - pocz;
  }
  return d;
}

// Rysowanie dla NDI i Spout w ukrytej przeglądarce: tylko zmienione fragmenty idą do programu jako piksele
async function rysuj(nr) {
  document.documentElement.className = 'wyjscie'; await fonty();
  const pole = 'ekran' + nr, malarz = new Malarz(), g = createRef(), TEMPO = { 25: 25, '29.97': 30000 / 1001, 30: 30, 50: 50, '59.94': 60000 / 1001, 60: 60 }, zegar = { t: 0 };
  let bufor = new Uint32Array(0), e = {}, wyslano = 0, n = 0, tempo = 0; const pomiar = globalThis.pomiar = { malarz, klatek: 0, maluje: 0, wysyla: 0, bajtow: 0 };
  let zerwane = 0, wToku = 0, ja = '/klatka' + nr + '?k=' + (new URLSearchParams(location.search).get('k') || '');
  siec.sluchaj('rysuj' + nr, '', { lacze: (ok) => { zerwane = ok ? 0 : zerwane || performance.now(); }, stan: (s) => { e = (s && s[pole]) || {}; korzen.style.width = (e.w || 1920) + 'px'; korzen.style.height = (e.h || 1080) + 'px'; render(e.wl ? h(Ekran, { st: s, pole, zegar, grafika: g }) : null, korzen); } });
  for (;;) {
    // Każda klatka ma swój numer i dokładny czas animacji, więc ruch jest równy nawet wtedy, gdy przeglądarka się spóźni
    const kl = TEMPO[e.tempo] || 50; if (kl !== tempo) { tempo = kl; n = Math.ceil(performance.now() * kl / 1000); }
    n++; const pora = n * 1000 / kl, teraz = performance.now(); if (pora < teraz - 80) { n = Math.ceil(teraz * kl / 1000); continue; }
    if (pora > teraz) await new Promise((r) => setTimeout(r, pora - teraz)); else await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
    if (zerwane && teraz - zerwane > 8000) { location.replace('about:blank'); return; } // program zniknął
    zegar.t = n / kl; if (!e.wl || !korzen.firstElementChild) continue;
    if (g.current) { g.current.tyk(); await Promise.resolve(); }
    const W = e.w, H = e.h, t0 = performance.now(), brud = malarz.klatka(korzen.firstElementChild, W, H);
    if (!brud.length && t0 - wyslano < 1000) continue;
    let ile = 4 + 4 * brud.length; for (const b of brud) ile += 2 + Math.ceil((b[2] - b[0]) * (b[3] - b[1]) * 1.5);
    if (bufor.length < ile) bufor = new Uint32Array(ile);
    bufor[0] = W; bufor[1] = H; bufor[2] = brud.length; bufor[3] = n % 0x7fffffff; brud.forEach((b, i) => { bufor[4 + 4 * i] = b[0]; bufor[5 + 4 * i] = b[1]; bufor[6 + 4 * i] = b[2] - b[0]; bufor[7 + 4 * i] = b[3] - b[1]; });
    let d = 4 + 4 * brud.length; for (const b of brud) d = spakuj(new Uint32Array(malarz.x.getImageData(b[0], b[1], b[2] - b[0], b[3] - b[1]).data.buffer), bufor, d);
    const t1 = performance.now(); wyslano = t1; if (brud.length) { pomiar.klatek++; pomiar.maluje += t1 - t0; pomiar.bajtow += d * 4; }
    const poszlo = fetch(ja, { method: 'POST', body: bufor.slice(0, d) }).then((r) => r.status, () => 0).then((ok) => { wToku--; if (brud.length) pomiar.wysyla += performance.now() - t1; if (ok === 410) location.replace('about:blank'); else if (ok !== 204) malarz.przed = null; });
    if (++wToku) await poszlo; // po kolei, bo każda klatka zmienia tylko fragment poprzedniej
  }
}
async function panel() {
  document.getElementById('styl-panelu').media = 'all'; // na wyjściach ten styl jest wyłączony
  const [start] = await Promise.all([siec.start(), fonty(), fontyPanelu()]);
  render(h(Panel, { start }), korzen);
}
// Plik otwarty wprost z dysku: przechodzimy do działającego programu albo mówimy, co uruchomić
async function zDysku() {
  const cel = 'http://127.0.0.1:8790/';
  const jest = () => fetch(cel + 'zyje', { mode: 'no-cors', cache: 'no-store' }).then(() => true, () => false);
  if (await jest()) { location.replace(cel); return; }
  document.getElementById('dysk').hidden = false;
  setInterval(async () => { if (await jest()) location.replace(cel); }, 1500);
}
(location.protocol === 'file:' ? zDysku() : ({ '/wyjscie': wyjscie, '/ekran2': ekran2, '/rysuj1': () => rysuj(1), '/rysuj2': () => rysuj(2) }[location.pathname] || panel)()).catch((e) => { korzen.textContent = 'Nie udało się uruchomić panelu: ' + e.message; });
