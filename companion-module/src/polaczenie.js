// Połączenie z programem: strumień zdarzeń (SSE) i polecenia
import http from 'node:http'

export class Polaczenie {
	constructor(na) {
		this.na = na
		this.stop = true
	}
	start(host, port) {
		this.koniec()
		this.host = host
		this.port = port
		this.stop = false
		this.agent = new http.Agent({ keepAlive: true, maxSockets: 2 })
		this.lacz()
	}
	koniec() {
		this.stop = true
		clearTimeout(this.znow)
		clearTimeout(this.cisza)
		if (this.zadanie) this.zadanie.destroy()
		if (this.agent) this.agent.destroy()
		this.zadanie = this.agent = null
	}
	// Program przyjmuje tylko zapytania z tego komputera, pod własnym adresem
	naglowki() {
		return { Host: `127.0.0.1:${this.port}`, Origin: `http://127.0.0.1:${this.port}` }
	}
	lacz() {
		if (this.stop) return
		let bylo = false
		const zerwane = (powod) => {
			if (bylo || z !== this.zadanie) return
			bylo = true
			clearTimeout(this.cisza)
			z.destroy()
			if (this.stop) return
			this.na.zerwane(powod)
			this.znow = setTimeout(() => this.lacz(), 1500)
		}
		const czuwaj = () => {
			clearTimeout(this.cisza)
			this.cisza = setTimeout(() => zerwane('Program nie odpowiada'), 25000) // program odzywa się co 10 s
		}
		const z = (this.zadanie = http.get({ host: this.host, port: this.port, path: '/zdarzenia?rola=companion&id=', headers: this.naglowki(), agent: false }, (o) => {
			if (o.statusCode !== 200) return zerwane('Program odpowiedział błędem ' + o.statusCode)
			o.setEncoding('utf8')
			let bufor = ''
			czuwaj()
			o.on('data', (t) => {
				czuwaj()
				bufor += t
				for (let i; (i = bufor.indexOf('\n\n')) >= 0; ) {
					const ramka = bufor.slice(0, i)
					bufor = bufor.slice(i + 2)
					const n = ramka.indexOf('\ndata: ')
					if (!ramka.startsWith('event: ') || n < 0) continue
					try {
						this.na.zdarzenie(ramka.slice(7, n), JSON.parse(ramka.slice(n + 7)))
					} catch (e) {
						this.na.blad(e)
					}
				}
			})
			o.on('end', () => zerwane('Program został zamknięty'))
			o.on('error', () => zerwane('Połączenie przerwane'))
		}))
		z.on('error', () => zerwane('Program Grafika vMix nie działa'))
	}
	wyslij(co) {
		if (this.stop) return Promise.resolve()
		return new Promise((ok) => {
			const tresc = Buffer.from(JSON.stringify(co))
			const z = http.request({ host: this.host, port: this.port, method: 'POST', path: '/companion/polecenie', agent: this.agent, headers: { ...this.naglowki(), 'Content-Type': 'application/json', 'Content-Length': tresc.length } }, (o) => {
				o.resume()
				o.on('end', ok)
				o.on('error', ok)
			})
			z.setTimeout(3000, () => z.destroy())
			z.on('error', () => ok())
			z.end(tresc)
		})
	}
}
