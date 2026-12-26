// Drugi ekran: ten sam widok w panelu, w oknie na monitorze i przy rysowaniu dla NDI i Spout
import { h, createRef } from 'preact';
import { Grafika, miara } from './Grafika.js';

/** Co pokazuje drugi ekran: stan z anteny z jego własnymi wyjątkami i położeniem */
export const stanEkranu = (st, pole = 'ekran2') => { const e = (st && st[pole]) || {}; return { ...st, ...(e.zmiany || {}), ekran: { w: e.w || 1920, h: e.h || 1080 } }; };
export const tloEkranu = (t) => !t || t.rodzaj === 'alfa' ? {} : t.rodzaj === 'obraz' && t.plik ? { backgroundColor: '#000', backgroundImage: 'url("' + t.plik + '")', backgroundSize: 'cover', backgroundPosition: '50% 50%', backgroundRepeat: 'no-repeat' } : { backgroundColor: t.kolor || '#000' };

export function Ekran({ st, pole = 'ekran2', zegar, grafika, spokojnie }) {
  const s = stanEkranu(st, pole), e = (st && st[pole]) || {}, m = miara(s.ekran);
  return h('div', { style: { position: 'relative', width: m.W + 'px', height: m.H + 'px', overflow: 'hidden', ...tloEkranu(e.tlo) } },
    h('div', { style: { position: 'absolute', left: 0, top: 0, width: m.w + 'px', height: m.h + 'px', transformOrigin: '0 0', transform: 'scale(' + m.k + ')' } },
      h(Grafika, { ...s, zawsze: !spokojnie, zegar, ref: grafika })));
}
/** Podgląd streamu w panelu: dostaje cały stan, więc zawsze pokazuje to samo co vMix */
export const Stream = ({ st }) => h(Grafika, st);
export { createRef };
