import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'fs';
import { kompiluj } from './kompiluj.mjs';
const szablony = { name: 'szablony', setup(b) { b.onLoad({ filter: /\.tpl\.html$/ }, (a) => ({ loader: 'js', contents: `import { h, Fragment } from 'preact';\n${/(Grafika|Belka)\.tpl\.html$/.test(a.path) ? '' : "import { Kadr } from './Kadr.js';\nimport { Pole } from './Pole.js';\n"}export default ${kompiluj(readFileSync(a.path, 'utf8'))};` })); } };
const o = await build({ entryPoints: ['src/main.js'], bundle: true, format: 'iife', target: 'chrome88', write: false, plugins: [szablony], charset: 'utf8', legalComments: 'none', define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'warning' });
const js = o.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const f = (p) => 'data:font/woff2;base64,' + readFileSync('node_modules/' + p).toString('base64');
const EXT = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';
const LAT = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const krój = (n, w, a, b) => `@font-face{font-family:${n};font-weight:${w};src:url(${f(a)}) format("woff2");unicode-range:${LAT}}\n@font-face{font-family:${n};font-weight:${w};src:url(${f(b)}) format("woff2");unicode-range:${EXT}}`;
const L = '@fontsource/lato/files/lato-', J = '@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-';
const css = [krój('Lato', 700, L + 'latin-700-normal.woff2', L + 'latin-ext-700-normal.woff2'), krój('Lato', 900, L + 'latin-900-normal.woff2', L + 'latin-ext-900-normal.woff2'), krój('Jakarta', '200 800', J + 'latin-wght-normal.woff2', J + 'latin-ext-wght-normal.woff2')].join('\n');
// Styl panelu: kroje Barlow wchodzą do pliku, żeby panel działał bez internetu
const stylPanelu = (readFileSync('src/ui.css', 'utf8') + readFileSync('src/ui-dodatki.css', 'utf8')).replace(/url\(\.\/fonts\/([\w-]+\.woff2)\)/g, (_, n) => 'url(data:font/woff2;base64,' + readFileSync('src/fonts/' + n).toString('base64') + ')');
// Ikona programu: okno i pasek zadań biorą wersję na małe rozmiary, nagłówek panelu dużą
const ikona = (n) => 'data:image/svg+xml;base64,' + readFileSync('src/' + n).toString('base64');
const html = `<!doctype html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>LowerBird</title>
<link rel="icon" href="${ikona('ikona-mala.svg')}">
<style>
${css}
${readFileSync('src/panel.css', 'utf8')}
html.wyjscie,html.wyjscie body{background:transparent;overflow:hidden}
html.wyjscie #app{width:1920px;height:1080px;transform-origin:0 0}
html.okno{cursor:none}html.okno.mysz{cursor:default}
#rada{position:fixed;left:50%;bottom:32px;transform:translateX(-50%);padding:12px 20px;border-radius:4px;background:#20273f;color:#fff;font:600 16px/1.4 Jakarta,system-ui,sans-serif}
#dysk{max-width:560px;margin:12vh auto;padding:36px;background:#fff;border:1px solid #d3d8e2;color:#20273f;font:500 17px/1.5 Jakarta,system-ui,sans-serif}
#dysk h1{margin:0 0 10px;font-size:28px;line-height:1.2}
</style>
<style id="styl-panelu" media="not all">
/* Barlow: Copyright 2017 The Barlow Project Authors, SIL Open Font License 1.1 (openfontlicense.org) */
${stylPanelu}
.ikona-programu{width:44px;height:44px;flex:none;background:url(${ikona('ikona.svg')}) center/contain no-repeat}
</style>
</head>
<body>
<div id="app"></div>
<div id="rada" hidden>Kliknij dwa razy, żeby włączyć lub wyłączyć pełny ekran</div>
<div id="dysk" hidden><h1>Uruchom program</h1><p style="margin:0">Kliknij dwa razy plik <strong>LowerBird.exe</strong> (po automatycznej aktualizacji nadal nazywa się Grafika vMix.exe) w tym samym folderze. Ta strona sama przejdzie do panelu, gdy program ruszy.</p></div>
<script>
${js}
</script>
</body>
</html>
`.replaceAll("'Plus Jakarta Sans'", 'Jakarta');
writeFileSync('serwer/index.html', html);
console.log('index.html', Math.round(html.length / 1024), 'KB');
