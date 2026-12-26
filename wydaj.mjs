// Buduje program, moduł Companion i całe wydanie: folder „wydanie” dla automatycznych aktualizacji oraz ZIP dla ludzi.
// Użycie: node wydaj.mjs "Pierwsza zmiana" "Druga zmiana"
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const tu = path.dirname(new URL(import.meta.url).pathname), w = (...a) => path.join(tu, ...a), zmiany = process.argv.slice(2);
const wersja = /var wersja = "(\d+\.\d+\.\d+)"/.exec(fs.readFileSync(w('serwer/main.go'), 'utf8'))[1], modul = JSON.parse(fs.readFileSync(w('companion-module/package.json'))).version;
if (JSON.parse(fs.readFileSync(w('package.json'))).version !== wersja || !fs.readFileSync(w('exe.mjs'), 'utf8').includes('(' + wersja.split('.').join(', ') + ', 0')) throw new Error('Numer wersji musi być taki sam w serwer/main.go, package.json i exe.mjs: ' + wersja);
if (!zmiany.length) throw new Error('Podaj, co się zmieniło. Te zdania zobaczy użytkownik w panelu.');
const uruchom = (cmd, arg, gdzie = tu, env = {}) => execFileSync(cmd, arg, { cwd: gdzie, stdio: 'inherit', env: { ...process.env, ...env } });

const B = w('budowa'); fs.rmSync(B, { recursive: true, force: true }); fs.mkdirSync(B);
uruchom('node', ['zbuduj.mjs']);
uruchom('go', ['build', '-trimpath', '-buildvcs=false', '-ldflags', '-s -w -H=windowsgui', '-o', path.join(B, 'surowy.exe'), '.'], w('serwer'), { GOOS: 'windows', GOARCH: 'amd64', CGO_ENABLED: '0' });
const P = path.join(B, 'Grafika vMix', 'Program'), C = path.join(P, 'Companion'); fs.mkdirSync(C, { recursive: true });
uruchom('node', ['exe.mjs', path.join(B, 'surowy.exe'), path.join(P, 'Grafika vMix.exe')]);
fs.copyFileSync(w('serwer/index.html'), path.join(P, 'index.html'));
uruchom('npx', ['companion-module-build'], w('companion-module'));
fs.copyFileSync(w('companion-module', 'valuvision-grafika-vmix-' + modul + '.tgz'), path.join(C, 'valuvision-grafika-vmix-' + modul + '.tgz'));
uruchom('node', ['strona.mjs', path.join(C, 'Grafika vMix - strona Stream Deck XL.companionconfig')], w('companion-module'));
// Notatnik w Windows: BOM i końce linii CRLF
for (const [z, d] of [['CZYTAJ NAJPIERW.txt', P], ['CZYTAJ - COMPANION.txt', C]]) fs.writeFileSync(path.join(d, z), '\ufeff' + fs.readFileSync(w('instrukcja', z), 'utf8').replace(/\r?\n/g, '\r\n'));

const W = w('wydanie'); fs.rmSync(W, { recursive: true, force: true }); fs.cpSync(P, W, { recursive: true });
const Z = w('pobierz'); fs.rmSync(Z, { recursive: true, force: true }); fs.mkdirSync(Z);
uruchom('zip', ['-q', '-r', '-9', path.join(Z, 'Grafika-vMix.zip'), 'Grafika vMix'], B);

// Najpierw commit z plikami, potem wersja.json z adresami przypiętymi do tego commita: pod takim adresem plik nigdy się nie zmieni.
const git = (...a) => execFileSync('git', a, { cwd: tu, encoding: 'utf8' }).trim();
git('add', '-A'); git('commit', '-m', 'Wersja ' + wersja + ': program i kod');
const commit = git('rev-parse', 'HEAD'), adres = 'https://raw.githubusercontent.com/ValuVision/graph-vmix/' + commit + '/wydanie/';
const pliki = fs.readdirSync(W, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.relative(W, path.join(f.parentPath, f.name)).split(path.sep).join('/')).sort((a, b) => (b.endsWith('.exe') - a.endsWith('.exe')) || (a < b ? -1 : 1));
const opis = { wersja, data: new Date().toISOString().slice(0, 10), zmiany, pliki: pliki.map((n) => { const b = fs.readFileSync(path.join(W, n)); return { nazwa: n, adres: adres + n.split('/').map(encodeURIComponent).join('/'), sha256: createHash('sha256').update(b).digest('hex'), rozmiar: b.length, ...(n === 'Grafika vMix.exe' ? { program: true } : {}) }; }) };
fs.writeFileSync(path.join(W, 'wersja.json'), JSON.stringify(opis, null, 2) + '\n');
git('add', '-A'); git('commit', '-m', 'Wersja ' + wersja + ': opis aktualizacji');
console.log('Wydanie ' + wersja + ' gotowe: ' + pliki.length + ' plików, ZIP ' + Math.round(fs.statSync(path.join(Z, 'Grafika-vMix.zip')).size / 1024) + ' KB. Zostało: git push origin main');
