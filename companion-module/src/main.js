import { InstanceBase, InstanceStatus, combineRgb, runEntrypoint } from '@companion-module/base'
import { Polaczenie } from './polaczenie.js'
import { FLAGI, GRUPY, GRUPY_POKRETEL, KLAWISZE, POKRETLA, STRONY } from './lista.js'
import { uklad7 } from './uklad.js'

const kolor = (h) => (/^#[0-9a-f]{6}$/i.test(h || '') ? combineRgb(parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)) : 0)
const CZARNY = { text: '', bgcolor: 0, color: combineRgb(255, 255, 255) }
// Przezroczysty punkt: czyści obraz, który klawisz pokazywał wcześniej
const PUSTY = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4XmNgYGBgAAAABQABGWkDzwAAAABJRU5ErkJggg=='

class Grafika extends InstanceBase {
	async init(config) {
		this.config = config
		this.strona = 'stream'
		this.strony = {}
		this.galki = {}
		this.wyglad = {}
		this.widoki = {}
		this.siodemka = { klawisze: [], dalej: {} }
		this.stan = null
		this.czeka = new Map()
		this.p = new Polaczenie({
			zdarzenie: (n, x) => this.zdarzenie(n, x),
			zerwane: (t) => {
				this.panele = 0
				this.updateStatus(InstanceStatus.Disconnected, t)
				this.checkFeedbacks('dziala')
			},
			blad: (e) => this.log('error', String((e && e.stack) || e)),
		})
		this.setActionDefinitions(this.akcje())
		this.setFeedbackDefinitions(this.odczyty())
		this.setVariableDefinitions(this.zmienne())
		this.setPresetDefinitions(this.gotowe())
		this.polacz()
	}
	async destroy() {
		this.p.koniec()
	}
	async configUpdated(config) {
		this.config = config
		this.polacz()
	}
	polacz() {
		this.updateStatus(InstanceStatus.Connecting)
		this.p.start(this.config.host || '127.0.0.1', Number(this.config.port) || 8790)
	}
	getConfigFields() {
		return [
			{ type: 'static-text', id: 'info', width: 12, label: 'Grafika vMix', value: 'Program musi działać na tym samym komputerze co Companion, z otwartym panelem. W panelu, w zakładce „Stream Deck + XL”, wybierz „Bitfocus Companion”.' },
			{ type: 'textinput', id: 'host', label: 'Adres', width: 6, default: '127.0.0.1' },
			{ type: 'number', id: 'port', label: 'Port', width: 3, default: 8790, min: 1, max: 65535 },
			{ type: 'dropdown', id: 'pasek', label: 'Pasek nad pokrętłami', width: 12, default: 'obraz', choices: [{ id: 'obraz', label: 'obraz (Companion 5 i nowszy)' }, { id: 'tekst', label: 'tekst (Companion 4)' }] },
		]
	}

	/* ---------- to, co przychodzi z programu ---------- */
	zdarzenie(n, x) {
		if (n === 'program') {
			this.panele = x.panele
			if (x.panele) this.updateStatus(InstanceStatus.Ok)
			else this.updateStatus(InstanceStatus.UnknownWarning, 'Otwórz panel programu Grafika vMix')
			this.checkFeedbacks('dziala')
		} else if (n === 'stan') {
			// Nowa sesja to nowa lista osób, więc oglądamy ją od początku
			const sesja = JSON.stringify([(x.sesja || {}).tytul, (x.sesja || {}).od])
			if (sesja !== this.bylaSesja) this.widoki.osoba = 0
			this.bylaSesja = sesja
			this.stan = x
			this.odswiez(new Set())
			this.checkFeedbacks('na_wizji')
			this.przepiszZmienne()
		} else if (n === 'wyglad') {
			const zmiana = new Set(Object.keys(x.wyglad || {})), byla = this.strona, uklad = JSON.stringify([this.strony, this.galki])
			Object.assign(this.wyglad, x.wyglad)
			this.strony = x.strony || this.strony
			this.galki = x.galki || this.galki
			// Zakładkę naciśniętą przed chwilą pokazujemy od razu, a program potwierdza ją po ułamku sekundy
			if (x.strona && (!this.nacisnieta || x.strona === this.nacisnieta || Date.now() - this.kiedy > 1500)) {
				this.strona = x.strona
				this.nacisnieta = ''
			}
			if (byla !== this.strona) this.przepiszZmienne()
			this.odswiez(byla !== this.strona || uklad !== JSON.stringify([this.strony, this.galki]) ? null : zmiana)
		}
	}
	// Przerysowuje tylko klawisze, których wygląd się zmienił
	odswiez(zmiana) {
		const l = [], byl = this.siodemka
		this.siodemka = uklad7(this.strona, this.strony, this.wyglad, this.widoki)
		// „Dalej” ma kolor zakładek, które nie są otwarte
		const z = this.wyglad[this.siodemka.klawisze.find((x) => x.includes(':') && !x.endsWith(':' + this.strona))] || {}
		this.siodemka.barwa = { color: kolor(z.kol || '#ffffff'), bgcolor: kolor(z.tlo) }
		const przebarwione = JSON.stringify(this.siodemka.barwa) !== JSON.stringify(byl.barwa)
		const inny = (nr) => { const id = this.siodemka.klawisze[nr - 1]; return id !== byl.klawisze[nr - 1] || (przebarwione && !!this.siodemka.dalej[id]) || JSON.stringify(this.siodemka.dalej[id]) !== JSON.stringify(byl.dalej[id]) }
		for (const [id, f] of this.czeka) {
			if (!zmiana || zmiana.has(this.idOdczytu(f)) || (f.typ === 'siedem_klawisz' && inny(f.nr))) l.push(id)
		}
		if (l.length) this.checkFeedbacksById(...l)
	}
	idOdczytu(f) {
		if (f.typ === 'strona_klawisz') return this.idKlawisza(f.nr)
		if (f.typ === 'siedem_klawisz') return this.id7(f.nr)
		if (f.typ === 'strona_pokretlo') return this.idPokretla(f.nr)
		return f.co
	}
	idKlawisza(nr) {
		return (this.strony[this.strona] || [])[nr - 1] || ''
	}
	id7(nr) {
		return this.siodemka.klawisze[nr - 1] || ''
	}
	nacisnij7(id) {
		const d = this.siodemka.dalej[id]
		if (!d) return this.nacisnij(id)
		this.widoki[d.id] = d.nastepny
		this.odswiez(new Set())
		if (d.panel) return this.nacisnij(d.panel)
	}
	pokaz7(id, tryb) {
		const d = this.siodemka.dalej[id]
		if (!d) return this.pokaz(id, tryb)
		return { text: 'Dalej' + (d.opis ? '\n' + d.opis : ''), size: '18', ...this.siodemka.barwa, png64: PUSTY }
	}
	idPokretla(nr) {
		return (this.galki[this.strona] || [])[nr - 1] || ''
	}

	/* ---------- to, co wychodzi do programu ---------- */
	nacisnij(id) {
		if (!id || id === 'wolny') return
		const s = id.split(':')
		if (s[1] && this.strony[s[1]]) {
			this.strona = this.nacisnieta = s[1]
			this.kiedy = Date.now()
			this.odswiez(null)
		}
		return this.p.wyslij({ typ: 'klawisz', id, strona: this.strona })
	}
	// Szybkie kręcenie: kolejne ząbki dodają się do siebie, dopóki poprzednie polecenie jest w drodze
	krec(id, ile) {
		if (!id) return
		this.obroty = this.obroty || new Map()
		const trwa = this.obroty.has(id)
		this.obroty.set(id, (this.obroty.get(id) || 0) + ile)
		if (!trwa) this.wyslijObrot(id)
	}
	async wyslijObrot(id) {
		while (this.obroty.get(id)) {
			const ile = this.obroty.get(id)
			this.obroty.set(id, 0)
			await this.p.wyslij({ typ: 'obrot', id, ile })
		}
		this.obroty.delete(id)
	}

	// Companion 5 przy szybkim kręceniu łączy kilka ząbków w jedno zdarzenie i podaje ich liczbę w $(this:delta).
	// Companion 4 zgłasza każdy ząbek osobno i nie zna tej zmiennej, wtedy liczymy jeden.
	async zabki(a, k) {
		const n = Math.abs(Number(await k.parseVariablesInString(String(a.options.ile ?? '1')).catch(() => 1)))
		return (n >= 1 ? Math.min(60, Math.round(n)) : 1) * (a.options.kier === 'lewo' ? -1 : 1)
	}

	/* ---------- definicje ---------- */
	akcje() {
		const nr = (max) => ({ type: 'number', id: 'nr', label: 'Numer', default: 1, min: 1, max }), co = (choices) => ({ type: 'dropdown', id: 'co', label: 'Co', default: choices[0].id, choices, minChoicesForSearch: 5 })
		const zabki = [{ type: 'dropdown', id: 'kier', label: 'W którą stronę', default: 'prawo', choices: [{ id: 'prawo', label: 'w prawo' }, { id: 'lewo', label: 'w lewo' }] }, { type: 'textinput', id: 'ile', label: 'O ile ząbków', tooltip: '$(this:delta) to tyle, o ile obrócono pokrętło. Do zwykłego klawisza wpisz liczbę.', default: '$(this:delta)', useVariables: { local: true } }]
		return {
			klawisz: { name: 'Naciśnij klawisz Grafiki', options: [co(KLAWISZE)], callback: (a) => this.nacisnij(a.options.co) },
			ustaw: {
				name: 'Pokaż albo schowaj grafikę',
				options: [{ type: 'dropdown', id: 'ekran', label: 'Gdzie', default: 'stream', choices: [{ id: 'stream', label: 'Stream' }, { id: 'dioda', label: 'Dioda' }] }, co(FLAGI), { type: 'dropdown', id: 'on', label: 'Co zrobić', default: 'tak', choices: [{ id: 'tak', label: 'Pokaż' }, { id: 'nie', label: 'Schowaj' }] }],
				callback: (a) => this.p.wyslij({ typ: 'ustaw', ekran: a.options.ekran, id: a.options.co, on: a.options.on === 'tak' }),
			},
			pokretlo: { name: 'Obróć pokrętło Grafiki', options: [co(POKRETLA), ...zabki], callback: async (a, k) => this.krec(a.options.co, await this.zabki(a, k)) },
			pokretlo_wcisnij: { name: 'Wciśnij pokrętło Grafiki', options: [co(POKRETLA)], callback: (a) => this.p.wyslij({ typ: 'wcisk', id: a.options.co }) },
			strona_klawisz: { name: 'Gotowa strona: naciśnij klawisz nr', options: [nr(36)], callback: (a) => this.nacisnij(this.idKlawisza(a.options.nr)) },
			siedem_klawisz: { name: 'Strona na 7 kolumn: naciśnij klawisz nr', options: [nr(28)], callback: (a) => this.nacisnij7(this.id7(a.options.nr)) },
			strona_pokretlo: { name: 'Gotowa strona: obróć pokrętło nr', options: [nr(6), ...zabki], callback: async (a, k) => this.krec(this.idPokretla(a.options.nr), await this.zabki(a, k)) },
			strona_pokretlo_wcisnij: { name: 'Gotowa strona: wciśnij pokrętło nr', options: [nr(6)], callback: (a) => this.p.wyslij({ typ: 'wcisk', id: this.idPokretla(a.options.nr) }) },
			strona_pasek: { name: 'Gotowa strona: dotknij paska (rozmiar, wysokość, w bok)', options: [nr(6)], callback: (a) => this.p.wyslij({ typ: 'dotyk', id: this.idPokretla(a.options.nr) }) },
		}
	}
	pokaz(id, tryb, wlasny) {
		const w = this.wyglad[id]
		if (!w) return { ...CZARNY, png64: PUSTY, ...(wlasny && id !== 'wolny' ? { text: wlasny, color: combineRgb(135, 145, 170), size: '14' } : {}) }
		if (tryb === 'tekst') return { text: w.t, size: 'auto', color: kolor(w.kol), bgcolor: kolor(w.tlo), png64: w.t ? PUSTY : w.o }
		return { text: '', color: kolor(w.kol), bgcolor: kolor(w.tlo), png64: w.o }
	}
	odczyty() {
		const tryb = { type: 'dropdown', id: 'tryb', label: 'Jak pokazać', default: 'obraz', choices: [{ id: 'obraz', label: 'tak jak w panelu Grafiki' }, { id: 'tekst', label: 'tekst i kolor' }] }
		const spis = (typ, f) => ({ subscribe: f, unsubscribe: (x) => this.czeka.delete(x.id) }), zapisz = (x, typ) => this.czeka.set(x.id, { typ, nr: Number(x.options.nr), co: x.options.co })
		const wyglad = (typ, name, options, id, jak, rysuj) => ({ type: 'advanced', name, options, affectedProperties: ['text', 'size', 'color', 'bgcolor', 'png64'], ...spis(typ, (x) => zapisz(x, typ)), callback: (x) => { zapisz(x, typ); return rysuj ? rysuj(id(x), jak(x)) : this.pokaz(id(x), jak(x), (KLAWISZE.concat(POKRETLA).find((k) => k.id === x.options.co) || {}).label) } })
		const nr = (max) => ({ type: 'number', id: 'nr', label: 'Numer', default: 1, min: 1, max }), co = (choices) => ({ type: 'dropdown', id: 'co', label: 'Co', default: choices[0].id, choices, minChoicesForSearch: 5 })
		const pasek = () => (this.config.pasek === 'tekst' ? 'tekst' : 'obraz')
		return {
			klawisz: wyglad('klawisz', 'Wygląd klawisza Grafiki', [co(KLAWISZE), tryb], (x) => x.options.co, (x) => x.options.tryb),
			pokretlo: wyglad('pokretlo', 'Wygląd pokrętła Grafiki', [co(POKRETLA)], (x) => x.options.co, pasek),
			strona_klawisz: wyglad('strona_klawisz', 'Gotowa strona: wygląd klawisza nr', [nr(36), tryb], (x) => this.idKlawisza(Number(x.options.nr)), (x) => x.options.tryb),
			siedem_klawisz: wyglad('siedem_klawisz', 'Strona na 7 kolumn: wygląd klawisza nr', [nr(28), tryb], (x) => this.id7(Number(x.options.nr)), (x) => x.options.tryb, (id, t) => this.pokaz7(id, t)),
			strona_pokretlo: wyglad('strona_pokretlo', 'Gotowa strona: wygląd pokrętła nr', [nr(6)], (x) => this.idPokretla(Number(x.options.nr)), pasek),
			na_wizji: {
				type: 'boolean',
				name: 'Grafika jest widoczna',
				options: [{ type: 'dropdown', id: 'ekran', label: 'Gdzie', default: 'stream', choices: [{ id: 'stream', label: 'Stream' }, { id: 'dioda', label: 'Dioda' }] }, co(FLAGI)],
				defaultStyle: { bgcolor: combineRgb(210, 23, 50), color: combineRgb(255, 255, 255) },
				callback: (x) => !!this.zrodlo(x.options.ekran)[x.options.co],
			},
			dziala: { type: 'boolean', name: 'Program działa i ma otwarty panel', options: [], defaultStyle: { bgcolor: combineRgb(31, 138, 91) }, callback: () => !!this.panele },
		}
	}
	zrodlo(ekran) {
		const s = this.stan || {}, d = s.ekran2 || {}
		return ekran === 'dioda' ? (d.wl ? d.zmiany || {} : {}) : s
	}
	zmienne() {
		const l = [['sesja_tytul', 'Tytuł sesji'], ['sesja_od', 'Początek sesji'], ['sesja_do', 'Koniec sesji'], ['sesja_sala', 'Sala'], ['nastepna_tytul', 'Tytuł następnej sesji'], ['nastepna_od', 'Początek następnej sesji'], ['osoba', 'Osoba na belce'], ['osoba_funkcja', 'Funkcja osoby na belce'], ['osoba_firma', 'Firma osoby na belce'], ['partner', 'Partner sesji'], ['strona', 'Otwarta strona Grafiki']]
		for (let i = 1; i <= 12; i++) l.push(['panelista_' + i, 'Panelista ' + i])
		return l.map(([variableId, name]) => ({ variableId, name }))
	}
	przepiszZmienne() {
		const s = this.stan || {}, x = s.sesja || {}, d = s.dalej || {}, o = s.osoba || {}, v = { sesja_tytul: x.tytul, sesja_od: x.od, sesja_do: x.do, sesja_sala: x.sala, nastepna_tytul: d.tytul, nastepna_od: d.od, osoba: o.imie, osoba_funkcja: o.funkcja, osoba_firma: o.firma, partner: (s.partnerzy || []).map((p) => p.nazwa).join(', ') }
		for (let i = 1; i <= 12; i++) v['panelista_' + i] = ((x.ludzie || [])[i - 1] || {}).imie
		for (const k of Object.keys(v)) v[k] = v[k] || ''
		v.strona = (STRONY.find((y) => y[0] === this.strona) || ['', ''])[1]
		this.setVariableValues(v)
	}
	gotowe() {
		const o = {}, styl = { text: '', size: 'auto', color: combineRgb(255, 255, 255), bgcolor: 0, show_topbar: false }
		for (const [category, l] of GRUPY) {
			for (const [id, name] of l) o[id] = { type: 'button', category, name, style: { ...styl, text: name }, steps: [{ down: [{ actionId: 'klawisz', options: { co: id } }], up: [] }], feedbacks: [{ feedbackId: 'klawisz', options: { co: id, tryb: 'obraz' } }] }
		}
		for (const [category, l] of GRUPY_POKRETEL) {
			for (const { id, label } of l) {
				const obrot = (kier) => [{ actionId: 'pokretlo', options: { co: id, kier, ile: '$(this:delta)' } }]
				o[id] = { type: 'button', category, name: label, options: { rotaryActions: true }, style: { ...styl, text: label }, steps: [{ down: [{ actionId: 'pokretlo_wcisnij', options: { co: id } }], up: [], rotate_left: obrot('lewo'), rotate_right: obrot('prawo') }], feedbacks: [{ feedbackId: 'pokretlo', options: { co: id } }] }
			}
		}
		return o
	}
}

runEntrypoint(Grafika, [])
