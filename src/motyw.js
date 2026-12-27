// Trzy motywy panelu. Te same wartości są w ui.css (pilnuje tego testy/motyw.test.mjs), a tutaj służą do rysowania
// klawiszy na płótnie: obrazy dla Stream Decka i Companion nie znają CSS.
export const MOTYWY = [['resolume', 'Resolume', '#7af5c9'], ['pixera', 'Pixera', '#ffdf01'], ['vmix', 'vMix', '#5aa7ee']];
const CZERWONY = ['#e5243f', '#9c0a22'], NIEBIESKI = ['#1c79bf', '#0b4a7d'];
export const BARWY = {
  resolume: { ac: '#7af5c9', on: ['#a4ffe0', '#7af5c9', '#4ccf9f'], at: '#06231a', air: CZERWONY, led: NIEBIESKI, ramkaAir: '#ff3b52', mu: '#a9aeab' },
  pixera: { ac: '#ffdf01', on: ['#fff06a', '#ffdf01', '#e6b400'], at: '#1c1700', air: CZERWONY, led: NIEBIESKI, ramkaAir: '#ff3b52', mu: '#adadad' },
  vmix: { ac: '#5aa7ee', on: ['#2f78c4', '#174f8c'], at: '#ffffff', air: ['#1c8037', '#0d5321'], led: ['#8748c2', '#52268a'], ramkaAir: '#3ccb63', mu: '#a5adb5' }
};
export const jakiMotyw = (m) => Object.hasOwn(BARWY, m) ? m : 'resolume';
/** Wygląd klawisza według znaczenia: '' zwykły, air na streamie, led na diodzie, on wybrany, nav strony, white, empty.
 *  tlo to jeden kolor dla Companion w trybie „tekst”, grad to pełne cieniowanie. */
export function barwa(rodz, motyw) {
  const b = BARWY[jakiMotyw(motyw)], g = { air: b.air, led: b.led, on: b.on, nav: ['#646864', '#3a3d3a'], white: ['#ffffff', '#cfd3d1'], empty: ['#060606', '#060606'] }[rodz] || ['#444644', '#232524'];
  return { rodz: rodz || '', grad: g, tlo: g.length > 2 ? g[1] : g[0], kolor: rodz === 'on' ? b.at : rodz === 'white' ? '#111111' : '#ffffff' };
}
