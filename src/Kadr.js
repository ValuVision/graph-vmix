// Podgląd w panelu: prawdziwy stream albo dioda, przeskalowane do miejsca w układzie. Nic nie wysyła na wyjścia.
import { h, Component } from 'preact';
import { Ekran, Stream } from './ekran.js';

const p = (d, fill) => h('path', { d, fill });
const scena = () => h('svg', { 'aria-hidden': 'true', viewBox: '0 0 1920 1080', preserveAspectRatio: 'xMidYMid slice', style: 'position:absolute;inset:0;width:100%;height:100%;display:block' },
  h('rect', { width: 1920, height: 1080, fill: '#26314d' }), h('rect', { x: 150, y: 90, width: 1620, height: 610, fill: '#31406a' }), h('rect', { x: 190, y: 130, width: 1540, height: 530, fill: '#3c4e80' }),
  p('M190 660 L820 130 H1240 L560 660Z', '#48609a'), h('rect', { y: 760, width: 1920, height: 320, fill: '#1a2238' }), h('ellipse', { cx: 960, cy: 850, rx: 820, ry: 100, fill: '#222c48' }),
  p('M520 820 V560 q0-60 60-60 h200 q60 0 60 60 V820Z', '#8b93a8'), p('M560 820 q-10-250 120-262 q130 12 120 262Z', '#10151f'), h('circle', { cx: 680, cy: 478, r: 66, fill: '#b98f77' }), p('M612 470 q4-78 70-78 q66 0 68 78 q-30-36-68-36 t-70 36Z', '#10151f'),
  p('M1080 820 V560 q0-60 60-60 h200 q60 0 60 60 V820Z', '#8b93a8'), p('M1120 820 q-10-250 120-262 q130 12 120 262Z', '#2b2f45'), h('circle', { cx: 1240, cy: 478, r: 66, fill: '#caa088' }), p('M1168 520 q-14-130 72-130 t74 130 q-14-10-20-62 q-60 0-104-22 q-2 60-22 84Z', '#10151f'));

/** st: stan jak na antenie, co: stream albo dioda, tlo: kamera, alfa albo czarne. Kadr ma zawsze 16:9, ekran o innych proporcjach mieści się w nim cały. kadruj: na całą szerokość, widać dół kadru. */
export class Kadr extends Component {
  constructor(p) {
    super(p); this.state = { w: 0, h: 0 };
    this.ref = (el) => {
      if (this.ro) { this.ro.disconnect(); this.ro = null; } if (!el) return;
      const mierz = () => { const w = el.clientWidth, h = el.clientHeight; if (w && (Math.abs(w - this.state.w) > .4 || Math.abs(h - this.state.h) > .4)) this.setState({ w, h }); };
      this.ro = new ResizeObserver(mierz); this.ro.observe(el); mierz();
    };
  }
  render({ st, co, tlo, opis, kadruj }, { w, h: wys }) {
    const e = (st && st.ekran2) || {}, dioda = co === 'dioda', W = dioda ? e.w || 1920 : 1920, H = dioda ? e.h || 1080 : 1080, k = kadruj ? w / W : Math.min(w / W, wys / H);
    return h('div', { ref: this.ref, class: 'kadr', role: 'img', 'aria-label': opis || (dioda ? 'Podgląd diody' : 'Podgląd streamu') },
      w > 0 && h('div', { class: 'kadr-ekran' + (tlo === 'alfa' ? ' szachy' : ''), style: { left: (w - W * k) / 2 + 'px', top: (wys - H * k) / 2 + 'px', width: W * k + 'px', height: H * k + 'px' } },
        tlo === 'kamera' && scena(),
        // „antena” odcina grafiki od stylu panelu, żeby podgląd był taki sam jak wyjście
        h('div', { class: 'antena', style: { position: 'absolute', left: 0, top: 0, transformOrigin: '0 0', transform: 'scale(' + k + ')' } }, dioda ? h(Ekran, { st, spokojnie: true }) : h(Stream, { st }))));
  }
}
