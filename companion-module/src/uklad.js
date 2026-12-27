// Strona na 7 kolumn: klawisze Grafiki w kolumnach 1-7, a kolumny 8 i 9 zostają wolne dla innych programów.
// Panel układa swoje strony na 9 kolumn, więc tutaj te same klawisze trafiają na 28 miejsc.
const DALEJ = /^Dalej\n\d+ z \d+$/, po = (n, id) => Array.from({ length: n }, (_, i) => id + (i + 1)), wolne = (n) => Array(n).fill('wolny')
const dopelnij = (l, n) => l.concat(wolne(n)).slice(0, n)
const pusty = (w) => !w || (!w.t && /^#(060606|000000)$/.test(w.tlo))

/** Lista dłuższa niż miejsce dostaje na końcu klawisz „Dalej”. Gdy panel sam dzieli ją na części, ten klawisz przewija też panel. */
export function porcja(ids, wyglad, miejsc, widok = 0) {
	const panel = DALEJ.test((wyglad[ids[ids.length - 1]] || {}).t || '') ? ids[ids.length - 1] : '', l = ids.filter((id) => id !== panel && !pusty(wyglad[id]))
	if (!panel && l.length <= miejsc) return { l: dopelnij(l, miejsc), dalej: null }
	const n = miejsc - 1, stron = Math.max(1, Math.ceil(l.length / n)), i = widok < stron ? widok : 0, koniec = i + 1 >= stron
	return { l: dopelnij(l.slice(i * n, i * n + n), n).concat('dalej'), dalej: { nastepny: koniec ? 0 : i + 1, panel: koniec ? panel : '', opis: panel ? '' : i + 1 + ' z ' + stron } }
}

/** Zwraca 28 nazw klawiszy otwartej strony, rzędami po 7, oraz opis klawisza „dalej” dla list, które go mają */
export function uklad7(strona, strony, wyglad, widoki = {}) {
	const s = strony[strona], dalej = {}
	if (!s) return { klawisze: Array(28).fill(''), dalej }
	const lista = (id, ile, miejsc) => {
		const p = porcja(po(ile, id), wyglad, miejsc, widoki[id])
		if (p.dalej) dalej['dalej-' + id] = { id, ...p.dalej }
		return p.l.map((x) => (x === 'dalej' ? 'dalej-' + id : x))
	}
	const zakladki = dopelnij(s.filter((id) => id.includes(':')), 4), sesja = ['sesja-poprzednia', 'sesja-nastepna'], u = (o) => ['1', '2', '3', 'moje', 'zapisz', 'mniej', 'wiecej'].map((x) => o + x)
	const klawisze = {
		stream: () => ['logo', 'belka', 'pasek', 'temat', 'sklad', 'nastepna', 'schowaj', ...lista('osoba', 9, 7), ...lista('partner', 9, 6), 'kwadrat', ...zakladki, ...sesja, 'wstega'],
		// Parametr pokręteł wybiera dotknięcie paska albo strona „Układ streamu”, dlatego tych trzech klawiszy tu nie ma
		dioda: () => [...dopelnij(s.filter((id) => /^d-(?!schowaj$|wlacz$)/.test(id)), 7), ...u('ud-'), ...lista('wybor', 9, 7), ...zakladki, ...sesja, s.includes('d-wlacz') ? 'd-wlacz' : 'd-schowaj'],
		sesje: () => [...lista('ses', 27, 21), ...zakladki, ...wolne(3)],
		uklad: () => [...u('us-'), 'us-zs', 'us-zy', 'us-zx', ...wolne(3), 'znika', ...wolne(7), ...zakladki, ...wolne(3)],
	}[strona]
	return { klawisze: klawisze ? klawisze() : Array(28).fill(''), dalej }
}
