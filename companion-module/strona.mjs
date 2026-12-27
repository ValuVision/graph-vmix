// Gotowa strona dla Stream Deck + XL w formacie eksportu Companion (wersja 9: czytają ją Companion 4.2 i 5)
import fs from 'node:fs'
const P = 'grafika-vmix', BIALY = 16777215; let n = 0
const id = () => 'gv' + String(++n).padStart(4, '0')
const akcja = (definitionId, options) => ({ type: 'action', id: id(), definitionId, connectionId: P, options, upgradeIndex: -1 })
const odczyt = (definitionId, options) => ({ type: 'feedback', id: id(), definitionId, connectionId: P, options, isInverted: false, upgradeIndex: -1 })
const guzik = (text, feedbacks, down, obrot, size = 'auto') => ({
	type: 'button',
	style: { text, textExpression: false, size, png64: null, alignment: 'center:center', pngalignment: 'center:center', color: BIALY, bgcolor: 0, show_topbar: false },
	options: { rotaryActions: !!obrot, stepProgression: 'auto' },
	feedbacks,
	steps: { 0: { action_sets: { down, up: [], ...(obrot ? { rotate_left: obrot('lewo'), rotate_right: obrot('prawo') } : {}) }, options: { runWhileHeld: [] } } },
	localVariables: [],
})
const controls = { 0: {}, 1: {}, 2: {}, 3: {}, 4: {}, 5: {} }
// Grafika zajmuje kolumny 1-7. Kolumny 8 i 9 zostają puste we wszystkich 4 rzędach: tam stoją klawisze innych programów
for (let i = 0; i < 28; i++) controls[Math.floor(i / 7)][i % 7] = guzik('', [odczyt('siedem_klawisz', { nr: i + 1, tryb: 'obraz' })], [akcja('siedem_klawisz', { nr: i + 1 })])
// Sześć pokręteł stoi pod kolumnami 1, 3, 4, 6, 7 i 9: tak widzi je Companion
;[0, 2, 3, 5, 6, 8].forEach((k, i) => {
	const nr = i + 1, obrot = (kier) => [akcja('strona_pokretlo', { nr, kier, ile: '$(this:delta)' })]
	controls[4][k] = guzik('', [odczyt('strona_pokretlo', { nr })], [akcja('strona_pasek', { nr })], obrot)
	controls[5][k] = guzik('Pokrętło ' + nr, [], [akcja('strona_pokretlo_wcisnij', { nr })], obrot, '14')
})
const plik = {
	version: 9,
	type: 'page',
	companionBuild: '4.2.6',
	page: { name: 'Grafika vMix', controls, gridSize: { minColumn: 0, maxColumn: 8, minRow: 0, maxRow: 5 } },
	instances: { [P]: { label: 'grafika', moduleId: 'valuvision-grafika-vmix', moduleVersionId: JSON.parse(fs.readFileSync(new URL('package.json', import.meta.url))).version, updatePolicy: 'manual', lastUpgradeIndex: -1, sortOrder: 0 } },
	connectionCollections: [],
	oldPageNumber: 1,
}
fs.writeFileSync(process.argv[2], JSON.stringify(plik, null, '\t') + '\n')
