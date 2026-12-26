// Wszystkie klawisze i pokrętła programu Grafika vMix: stałe nazwy, takie same jak w panelu
const ile = (n, id, tytul) => Array.from({ length: n }, (_, i) => [id + (i + 1), tytul + ' ' + (i + 1)])
const GRAFIKI_DIODY = [['pasek', 'Partner sesji'], ['temat', 'Tytuł sesji'], ['sklad', 'Lista panelistów'], ['kwadrat', 'Płytka partnerów'], ['logo', 'Logo'], ['belka', 'Belka'], ['nastepna', 'Następna sesja']]
const UKLADY = [['1', 'Standard'], ['2', ''], ['3', 'Mniejsze'], ['moje', 'Moje'], ['zapisz', 'Zapisz jako Moje'], ['zs', 'Pokrętła ustawiają rozmiar'], ['zy', 'Pokrętła ustawiają wysokość'], ['zx', 'Pokrętła ustawiają położenie w bok'], ['mniej', 'Wszystkie grafiki −5%'], ['wiecej', 'Wszystkie grafiki +5%']]

export const GRUPY = [
	['Stream: grafiki', [['logo', 'Logo'], ['belka', 'Belka'], ['pasek', 'Partner sesji'], ['temat', 'Tytuł sesji'], ['sklad', 'Lista panelistów'], ['nastepna', 'Przerwa (następna sesja)'], ['kwadrat', 'Partnerzy (płytka)'], ['wstega', 'Pasek partnerów'], ['schowaj', 'Schowaj wszystko ze streamu'], ['znika', 'Belka znika sama po…']]],
	['Paneliści', ile(9, 'osoba', 'Panelista')],
	['Partnerzy sesji: pokaż', ile(9, 'partner', 'Pokaż partnera')],
	['Partnerzy sesji: tylko wybierz', ile(9, 'wybor', 'Wybierz partnera')],
	['Dioda: grafiki', [...GRAFIKI_DIODY.map(([id, t]) => ['d-' + id, 'Dioda: ' + t]), ['d-schowaj', 'Schowaj wszystko z diody'], ['d-wlacz', 'Włącz diodę']]],
	['Sesje', [['sesja-poprzednia', 'Poprzednia sesja'], ['sesja-nastepna', 'Następna sesja'], ...ile(27, 'ses', 'Sesja z agendy')]],
	['Układ streamu', UKLADY.map(([id, t]) => ['us-' + id, 'Stream: ' + (t || 'Nad napisami')])],
	['Układ diody', UKLADY.map(([id, t]) => ['ud-' + id, 'Dioda: ' + (t || 'Duża lista')])],
]
export const KLAWISZE = GRUPY.flatMap(([, l]) => l).map(([id, label]) => ({ id, label }))

const CO = [['b', 'Logo i belka'], ['p', 'Partner sesji'], ['t', 'Tytuł sesji'], ['l', 'Lista panelistów'], ['k', 'Płytka partnerów'], ['w', 'Pasek partnerów']], JAK = [['y', 'wysokość'], ['s', 'rozmiar'], ['x', 'w bok']]
// Pasek partnerów jest tylko na streamie i zawsze ma całą szerokość
const pokretla = (e, nazwa) => CO.filter(([c]) => c !== 'w' || e === 's').flatMap(([c, t]) => JAK.filter(([j]) => c !== 'w' || j !== 'x').map(([j, u]) => ({ id: `g-${e}-${c}${j}`, label: `${nazwa}: ${t}, ${u}` })))
export const POKRETLA = [{ id: 'g-partner', label: 'Wybór partnera sesji' }, { id: 'g-osoba', label: 'Wybór osoby' }, ...pokretla('s', 'Stream'), ...pokretla('d', 'Dioda')]
export const GRUPY_POKRETEL = [['Pokrętła: wybór', POKRETLA.slice(0, 2)], ['Pokrętła: stream', POKRETLA.filter((p) => p.id.startsWith('g-s-'))], ['Pokrętła: dioda', POKRETLA.filter((p) => p.id.startsWith('g-d-'))]]
export const FLAGI = [...GRAFIKI_DIODY.map(([id, label]) => ({ id, label })), { id: 'wstega', label: 'Pasek partnerów (tylko stream)' }]
export const STRONY = [['stream', 'Stream'], ['dioda', 'Dioda'], ['sesje', 'Sesje'], ['uklad', 'Układ streamu']]
