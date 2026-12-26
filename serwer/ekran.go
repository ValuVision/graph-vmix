package main

// Ekrany wysyłane przez NDI i Spout: 1 to stream dla vMix, 2 to dioda. Grafikę rysuje ukryta przeglądarka
// (strona /rysuj1 albo /rysuj2) i przysyła ponumerowane klatki, a program puszcza je w równym tempie.

import (
	"encoding/binary"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"os/exec"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"
	"unsafe"
)

const (
	maxBok     = 8192
	maxPikseli = 4096 * 2304
)

/* ---------- ustawienia i stan ---------- */

type ustawieniaEkranu struct {
	Wl    bool   `json:"wl"`
	Ndi   bool   `json:"ndi"`
	Spout bool   `json:"spout"`
	W     int    `json:"w"`
	H     int    `json:"h"`
	Tempo string `json:"tempo"`
	Nazwa string `json:"nazwa"`
	Alfa  bool   `json:"alfa"`
}

var tempa = map[string][2]int32{"25": {25, 1}, "29.97": {30000, 1001}, "30": {30, 1}, "50": {50, 1}, "59.94": {60000, 1001}, "60": {60, 1}}

type stanWyjscia struct {
	Stan     string `json:"stan"` // wylaczony, start, dziala, brak, blad
	Opis     string `json:"opis"`
	Nazwa    string `json:"nazwa"`
	Odbiorcy int    `json:"odbiorcy"`
}

type stanEkranu struct {
	Rysuje string      `json:"rysuje"` // wylaczony, start, dziala, blad
	Opis   string      `json:"opis"`
	Ndi    stanWyjscia `json:"ndi"`
	Spout  stanWyjscia `json:"spout"`
}

var bezWyjsc = stanEkranu{Rysuje: "wylaczony", Ndi: stanWyjscia{Stan: "wylaczony"}, Spout: stanWyjscia{Stan: "wylaczony"}}

type prost struct{ x0, y0, x1, y1 int }

func (p prost) pusty() bool { return p.x1 <= p.x0 || p.y1 <= p.y0 }
func (p prost) z(q prost) prost {
	if p.pusty() {
		return q
	}
	if q.pusty() {
		return p
	}
	return prost{min(p.x0, q.x0), min(p.y0, q.y0), max(p.x1, q.x1), max(p.y1, q.y1)}
}

type ekran struct {
	sync.Mutex
	pole     string // ekran1 albo ekran2
	rysunek  string // strona, która rysuje
	domyslna string // nazwa źródła
	chce     ustawieniaEkranu
	stan     stanEkranu
	ndi      *bibliotekaNDI
	opisNDI  string
	proba    time.Time

	// obraz do wysłania: BGRA, przezroczystość zwykła (nieprzemnożona)
	w, h      int
	px        []byte
	alfa      bool
	nr        uint64
	klatki    uint64
	zyje      time.Time
	zmienione prost         // co się zmieniło od ostatniej wysyłki przez Spout
	nowa      chan struct{} // jest co wysłać przez Spout
	klucz     string        // tylko ta przeglądarka może rysować

	// równe tempo: klatki czekają w kolejce na swój takt zegara
	kolejka []klatkaZ
	takt    int64 // numer bieżącego taktu
	przes   int64 // takt = numer klatki + przes
	ostatni int64 // takt ostatniej pokazanej klatki
	tempo   string
	bije    chan struct{} // zamknięcie zatrzymuje zegar

	nadajnik *nadajnik
	nadaje   atomic.Pointer[nadajnik] // ten sam, dla zegara
	spout    *nadajnikSpout
	okno     *okno
	kolejne  time.Time
	szturch  chan struct{}
	stop     chan chan struct{}
}

type okno struct {
	c      *exec.Cmd
	koniec chan struct{}
}

func nowyEkran(nr, nazwa string) *ekran {
	return &ekran{pole: "ekran" + nr, rysunek: "/rysuj" + nr, domyslna: nazwa, szturch: make(chan struct{}, 1), stop: make(chan chan struct{}), nowa: make(chan struct{}, 1), stan: bezWyjsc}
}

var (
	ekran1 = nowyEkran("1", "Grafika vMix stream")
	ekran2 = nowyEkran("2", "Grafika vMix ekran 2")
	ekrany = []*ekran{ekran1, ekran2}
)

type klatkaZ struct {
	nr   int64
	pola []uint32 // x, y, w, h kolejnych prostokątów
	dane []uint32 // spakowane piksele
}

func (e *ekran) sygnal() {
	select {
	case e.nowa <- struct{}{}:
	default:
	}
}

// Wołane przy każdej zmianie stanu na żywo. Reaguje tylko na ustawienia drugiego ekranu.
func (e *ekran) ustaw(stan []byte) {
	var s map[string]json.RawMessage
	var u ustawieniaEkranu
	if json.Unmarshal(stan, &s) != nil || (s[e.pole] != nil && json.Unmarshal(s[e.pole], &u) != nil) {
		return
	}
	if u.W < 16 || u.H < 16 || u.W > maxBok || u.H > maxBok || u.W*u.H > maxPikseli {
		u.Wl = false
	}
	if _, ok := tempa[u.Tempo]; !ok {
		u.Tempo = "50"
	}
	if u.Nazwa = strings.TrimSpace(strings.ReplaceAll(u.Nazwa, "\x00", "")); u.Nazwa == "" {
		u.Nazwa = e.domyslna
	}
	if len([]rune(u.Nazwa)) > 60 {
		u.Nazwa = string([]rune(u.Nazwa)[:60])
	}
	e.Lock()
	zmiana := e.chce != u
	if u.W != e.w || u.H != e.h {
		e.w, e.h, e.px, e.klatki = u.W, u.H, make([]byte, max(0, u.W*u.H*4)), 0
		e.kolejka = nil
		e.nr++
	}
	if zmiana {
		e.zmienione = prost{0, 0, e.w, e.h}
	}
	e.alfa = u.Alfa
	e.chce = u
	e.Unlock()
	if zmiana {
		select {
		case e.szturch <- struct{}{}:
		default:
		}
	}
}

func (e *ekran) pilnuj() {
	for {
		select {
		case <-e.szturch:
		case k := <-e.stop:
			e.zamknij()
			close(k)
			return
		case <-time.After(time.Second):
		}
		e.krok()
	}
}

// Przy zamykaniu programu źródło NDI znika od razu, a ukryta przeglądarka się zamyka.
func (e *ekran) koniec() {
	k := make(chan struct{})
	select {
	case e.stop <- k:
		select {
		case <-k:
		case <-time.After(3 * time.Second):
		}
	case <-time.After(3 * time.Second):
	}
}

func (e *ekran) oglos(s stanEkranu) {
	e.Lock()
	inny := e.stan != s
	e.stan = s
	e.Unlock()
	if inny {
		studio.Lock()
		studio.wyslij(e.ramka(), "panel")
		studio.Unlock()
	}
}

func (e *ekran) ramka() []byte {
	e.Lock()
	defer e.Unlock()
	b, _ := json.Marshal(e.stan)
	return ramka(e.pole, b)
}

func (e *ekran) krok() {
	e.Lock()
	u := e.chce
	klatki, zyje := e.klatki, e.zyje
	e.Unlock()
	if !u.Wl || (!u.Ndi && !u.Spout) {
		e.zamknij()
		e.oglos(bezWyjsc)
		return
	}
	e.nastawZegar(u.Tempo)
	s := stanEkranu{Rysuje: "start", Ndi: e.krokNDI(u), Spout: e.krokSpout(u)}
	if e.okno != nil {
		if time.Since(zyje) > 12*time.Second { // przeglądarka zamilkła: uruchamiamy ją od nowa
			_ = e.okno.c.Process.Kill()
		}
		select {
		case <-e.okno.koniec:
			e.okno, e.kolejne = nil, time.Now().Add(time.Second)
		default:
		}
	}
	if e.okno == nil && time.Now().After(e.kolejne) {
		if s.Opis = e.otworzRysowanie(); s.Opis != "" {
			s.Rysuje = "blad"
			e.kolejne = time.Now().Add(5 * time.Second)
		}
	}
	if klatki > 0 {
		s.Rysuje, s.Opis = "dziala", ""
	}
	e.oglos(s)
}

func (e *ekran) krokNDI(u ustawieniaEkranu) stanWyjscia {
	if e.nadajnik != nil && (!u.Ndi || e.nadajnik.nazwa != u.Nazwa) {
		e.nadajnik.stop()
		e.nadajnik = nil
		e.nadaje.Store(nil)
	}
	if !u.Ndi {
		return stanWyjscia{Stan: "wylaczony"}
	}
	if e.ndi == nil {
		if time.Since(e.proba) > 4*time.Second { // próbujemy co chwilę, więc po doinstalowaniu NDI nie trzeba nic restartować
			e.ndi, e.opisNDI = otworzNDI()
			e.proba = time.Now()
		}
		if e.ndi == nil {
			return stanWyjscia{Stan: "brak", Opis: e.opisNDI}
		}
	}
	if e.nadajnik == nil {
		if e.nadajnik = nowyNadajnik(e, u.Nazwa); e.nadajnik == nil {
			return stanWyjscia{Stan: "blad", Opis: "NDI nie pozwoliło utworzyć źródła o tej nazwie."}
		}
		e.nadaje.Store(e.nadajnik)
	}
	return stanWyjscia{Stan: "dziala", Nazwa: u.Nazwa, Odbiorcy: e.nadajnik.odbiorcy()}
}

func (e *ekran) krokSpout(u ustawieniaEkranu) stanWyjscia {
	if e.spout != nil && (!u.Spout || e.spout.chce != u.Nazwa) {
		e.spout.stop()
		e.spout = nil
	}
	if !u.Spout {
		return stanWyjscia{Stan: "wylaczony"}
	}
	if e.spout == nil {
		e.spout = nowySpout(e, u.Nazwa)
	}
	return e.spout.stan()
}

func (e *ekran) zamknij() {
	e.nastawZegar("")
	if e.nadajnik != nil {
		e.nadajnik.stop()
		e.nadajnik = nil
		e.nadaje.Store(nil)
	}
	if e.spout != nil {
		e.spout.stop()
		e.spout = nil
	}
	if e.okno != nil {
		_ = e.okno.c.Process.Kill()
		<-e.okno.koniec
		e.okno = nil
	}
}

/* ---------- ukryta przeglądarka, która rysuje ---------- */

func (e *ekran) otworzRysowanie() string {
	p := przegladarka()
	if p == "" {
		return "Nie ma na tym komputerze Chrome ani Edge."
	}
	profil, err := os.MkdirTemp("", "grafika-vmix-ekran-")
	if err != nil {
		return err.Error()
	}
	klucz := strconv.FormatInt(time.Now().UnixNano(), 36)
	arg := []string{"--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-search-engine-choice-screen", "--disable-extensions", "--disable-sync",
		"--disable-background-networking", "--disable-component-update", "--mute-audio", "--hide-scrollbars", "--force-device-scale-factor=1", "--force-color-profile=srgb",
		"--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
		"--window-size=1920,1080", "--window-position=-32000,-32000", "--user-data-dir=" + profil}
	if os.Geteuid() == 0 {
		arg = append(arg, "--no-sandbox")
	}
	c := exec.Command(p, append(arg, "http://127.0.0.1:"+port+e.rysunek+"?k="+klucz)...)
	bezOkna(c)
	if err := c.Start(); err != nil {
		go sprzataj(profil)
		return "Nie udało się uruchomić przeglądarki: " + err.Error()
	}
	razem(c) // gdyby program zniknął nagle, system zamknie też tę przeglądarkę
	e.Lock()
	e.zyje = time.Now().Add(8 * time.Second)
	e.klatki, e.klucz, e.kolejka = 0, klucz, nil
	e.Unlock()
	o := &okno{c: c, koniec: make(chan struct{})}
	e.okno = o
	go func() {
		_ = c.Wait()
		close(o.koniec)
		sprzataj(profil)
	}()
	return ""
}

/* ---------- klatki z przeglądarki ---------- */

// Treść to liczby uint32: szerokość, wysokość, n, numer klatki, potem n razy x, y, w, h, a za nimi piksele RGBA kolejnych
// prostokątów. Piksele są spakowane, bo grafika to głównie jednolite płaszczyzny: najwyższy bit = powtórz następny piksel
// tyle razy, bez niego = tyle różnych pikseli z rzędu.
func (e *ekran) klatka(w http.ResponseWriter, q *http.Request) {
	if q.ContentLength < 16 || q.ContentLength%4 != 0 || q.ContentLength > maxPikseli*6+4096 {
		http.Error(w, "zła klatka", 400)
		return
	}
	l := make([]uint32, q.ContentLength/4)
	if _, err := io.ReadFull(q.Body, unsafe.Slice((*byte)(unsafe.Pointer(&l[0])), len(l)*4)); err != nil {
		http.Error(w, "zła klatka", 400)
		return
	}
	W, H, n, nr := int(l[0]), int(l[1]), int(l[2]), int64(l[3])
	if n > 64 || len(l) < 4+4*n {
		http.Error(w, "zła klatka", 400)
		return
	}
	e.Lock()
	defer e.Unlock()
	if k := q.URL.Query().Get("k"); e.klucz != "" && k != e.klucz {
		w.WriteHeader(http.StatusGone) // zapomniana przeglądarka z poprzedniego uruchomienia
		return
	}
	e.zyje = time.Now()
	if W != e.w || H != e.h {
		w.WriteHeader(http.StatusConflict) // rozmiar właśnie się zmienił, ta klatka jest już nieaktualna
		return
	}
	if n > 0 {
		k := klatkaZ{nr: nr, pola: l[4 : 4+4*n], dane: l[4+4*n:]}
		if !e.poprawna(k) {
			http.Error(w, "zła klatka", 400)
			return
		}
		if e.bije == nil { // zegar stoi, np. ekran działa tylko w oknie
			e.nanies(k)
		} else {
			e.ustawWKolejce(k)
		}
	}
	w.WriteHeader(http.StatusNoContent)
}

func (e *ekran) poprawna(k klatkaZ) bool {
	for i := 0; i < len(k.pola); i += 4 {
		x, y, w, h := int(k.pola[i]), int(k.pola[i+1]), int(k.pola[i+2]), int(k.pola[i+3])
		if x >= e.w || y >= e.h || w <= 0 || h <= 0 || w > e.w-x || h > e.h-y {
			return false
		}
	}
	return true
}

func (e *ekran) nanies(k klatkaZ) {
	t, ok := k.dane, true
	for i := 0; i < len(k.pola) && ok; i += 4 {
		x, y, w, h := int(k.pola[i]), int(k.pola[i+1]), int(k.pola[i+2]), int(k.pola[i+3])
		t, ok = rozpakuj(e.px, e.w, x, y, w, h, t)
		e.zmienione = e.zmienione.z(prost{x, y, x + w, y + h})
	}
	e.nr++
	e.klatki++
}

/* ---------- równe tempo ---------- */

const (
	zapas    = 2  // tyle taktów klatka czeka, żeby nierówna praca przeglądarki nie była widoczna
	maxZapas = 12 // tyle najwyżej może czekać
)

// Kolejne klatki animacji trafiają w kolejne takty, niezależnie od tego, kiedy dokładnie przyszły.
func (e *ekran) ustawWKolejce(k klatkaZ) {
	cel := k.nr + e.przes
	if (len(e.kolejka) == 0 && e.takt-e.ostatni > 15) || cel > e.takt+maxZapas { // nowy ruch po przerwie
		e.przes = e.takt + zapas - k.nr
	} else if cel <= e.takt { // spóźniona: przesuwamy resztę, zamiast gubić klatki
		e.przes = e.takt + 1 - k.nr
	}
	e.kolejka = append(e.kolejka, k)
}

func (e *ekran) nastawZegar(tempo string) {
	if e.tempo == tempo {
		return
	}
	e.Lock()
	defer e.Unlock()
	if e.bije != nil {
		close(e.bije)
		e.bije = nil
	}
	e.tempo = tempo
	for _, k := range e.kolejka {
		e.nanies(k)
	}
	e.kolejka = nil
	if tempo != "" {
		e.bije = make(chan struct{})
		go e.zegar(tempa[tempo], e.bije)
	}
}

func (e *ekran) zegar(t [2]int32, stop chan struct{}) {
	start, i := time.Now(), int64(0)
	for {
		i++
		// Liczone od początku, więc błąd się nie zbiera
		time.Sleep(time.Until(start.Add(time.Duration(i * int64(time.Second) * int64(t[1]) / int64(t[0])))))
		if spozn := time.Since(start) - time.Duration(i*int64(time.Second)*int64(t[1])/int64(t[0])); spozn > time.Second {
			start, i = time.Now(), 0 // komputer był uśpiony
		}
		select {
		case <-stop:
			return
		default:
		}
		e.Lock()
		e.takt++
		n := 0
		for n < len(e.kolejka) && e.kolejka[n].nr+e.przes <= e.takt {
			e.nanies(e.kolejka[n])
			e.ostatni = e.takt
			n++
		}
		if n > 0 {
			e.kolejka = append(e.kolejka[:0:0], e.kolejka[n:]...)
			e.sygnal()
		}
		e.Unlock()
		if nad := e.nadaje.Load(); nad != nil {
			nad.takt()
		}
	}
}

// Rozpakowuje jeden prostokąt wprost do obrazu i zamienia RGBA z przeglądarki na BGRA dla NDI i Spout.
func rozpakuj(px []byte, W, x, y, w, h int, t []uint32) ([]uint32, bool) {
	cel := unsafe.Slice((*uint32)(unsafe.Pointer(&px[0])), len(px)/4)
	rzad := cel[y*W+x : y*W+x+w]
	poz, zostalo := 0, w*h
	dalej := func() {
		if poz == w && zostalo > 0 {
			y++
			rzad, poz = cel[y*W+x:y*W+x+w], 0
		}
	}
	for zostalo > 0 {
		if len(t) < 2 {
			return nil, false
		}
		ile := int(t[0] & 0x7fffffff)
		if ile == 0 || ile > zostalo {
			return nil, false
		}
		powt := t[0]>>31 == 1
		t = t[1:]
		if powt {
			v := t[0]
			v = v&0xff00ff00 | v>>16&0xff | v&0xff<<16
			t = t[1:]
			for ile > 0 {
				k := min(ile, w-poz)
				a := rzad[poz : poz+k]
				for i := range a {
					a[i] = v
				}
				poz, ile, zostalo = poz+k, ile-k, zostalo-k
				dalej()
			}
			continue
		}
		if len(t) < ile {
			return nil, false
		}
		for ile > 0 {
			k := min(ile, w-poz)
			a, z := rzad[poz:poz+k], t[:k]
			for i, v := range z {
				a[i] = v&0xff00ff00 | v>>16&0xff | v&0xff<<16
			}
			t = t[k:]
			poz, ile, zostalo = poz+k, ile-k, zostalo-k
			dalej()
		}
	}
	return t, true
}

// Resolume domyślnie czyta Spout jako „Premultiplied”, więc kolory są przemnożone przez przezroczystość.
func przemnoz(dst, src []byte, w int, p prost, alfa bool) {
	for y := p.y0; y < p.y1; y++ {
		a, b := dst[(y*w+p.x0)*4:(y*w+p.x1)*4], src[(y*w+p.x0)*4:(y*w+p.x1)*4]
		if !alfa {
			copy(a, b)
			continue
		}
		for i := 0; i+4 <= len(b); i += 4 {
			v := binary.LittleEndian.Uint32(b[i:])
			switch m := v >> 24; m {
			case 0:
				v = 0
			case 255:
			default:
				rb, g := (v&0xff00ff)*m+0x800080, (v>>8&0xff)*m+0x80
				rb = (rb + rb>>8&0xff00ff) >> 8 & 0xff00ff
				g = (g + g>>8) >> 8
				v = m<<24 | rb | g<<8
			}
			binary.LittleEndian.PutUint32(a[i:], v)
		}
	}
}

// Nazwa w Spout bez polskich liter i ukośników: jest też nazwą obiektów w Windows.
func nazwaSpoutu(s string) string {
	z := strings.NewReplacer("ą", "a", "ć", "c", "ę", "e", "ł", "l", "ń", "n", "ó", "o", "ś", "s", "ź", "z", "ż", "z", "Ą", "A", "Ć", "C", "Ę", "E", "Ł", "L", "Ń", "N", "Ó", "O", "Ś", "S", "Ź", "Z", "Ż", "Z", `\`, "-")
	s = strings.Map(func(r rune) rune {
		if r < 32 || r > 126 {
			return -1
		}
		return r
	}, z.Replace(s))
	if s = strings.TrimSpace(s); s == "" {
		s = "Grafika vMix ekran 2"
	}
	return s
}
