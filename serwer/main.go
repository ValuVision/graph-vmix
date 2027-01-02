// LowerBird (do wersji 1.8 „Grafika vMix”): program lokalny.
// Podaje panel i wyjście graficzne tylko na tym komputerze (127.0.0.1), pobiera strony z agendą
// i zapisuje dane w folderze obok programu.
package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	_ "embed"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/cookiejar"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

const (
	nazwa   = "LowerBird"
	znak    = "Grafika vMix" // po tym nagłówku poznają się programy, instalator i starsze wersje, więc się nie zmienia
	maxPlik = 12 << 20
	maxStr  = 24 << 20
	ua      = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36"
)

var wersja = "1.9.0" // zmienna, żeby dało się zbudować starszą wersję do prób aktualizacji

//go:embed index.html
var wbudowany []byte

var (
	port    = "8790"
	folder  string // folder programu
	dane    string // folder z danymi
	reNazwa = regexp.MustCompile(`^[a-f0-9]{16}\.(png|jpg|webp|svg|gif)$`)
	reID    = regexp.MustCompile(`^[a-z0-9]{4,40}$`)
	typy    = map[string]string{"png": "image/png", "jpg": "image/jpeg", "webp": "image/webp", "svg": "image/svg+xml", "gif": "image/gif"}
)

/* ---------- stan na żywo: wysyłany do wyjścia i paneli ---------- */

type widz struct {
	ch   chan []byte
	rola string
}

type rozglosnia struct {
	sync.Mutex
	widzowie map[*widz]bool
	stan     []byte
	zapis    *time.Timer
}

var studio = &rozglosnia{widzowie: map[*widz]bool{}, stan: []byte("null")}

func ramka(zdarzenie string, tresc []byte) []byte {
	return []byte("event: " + zdarzenie + "\ndata: " + string(tresc) + "\n\n")
}

// Wysyła do wszystkich. Kto nie nadąża, dostaje tylko najnowszy stan.
func (r *rozglosnia) wyslij(b []byte, rola string) {
	for w := range r.widzowie {
		if rola != "" && w.rola != rola {
			continue
		}
		select {
		case w.ch <- b:
		default:
			select {
			case <-w.ch:
			default:
			}
			select {
			case w.ch <- b:
			default:
			}
		}
	}
}

func (r *rozglosnia) policz() []byte {
	ile := map[string]int{}
	for w := range r.widzowie {
		ile[w.rola]++
	}
	return ramka("wyjscia", []byte(fmt.Sprintf(`{"vmix":%d,"ekran2":%d,"companion":%d}`, ile["wyjscie"], ile["ekran2"], ile["companion"])))
}

// Moduł Companion pokazuje, czy panel jest otwarty: to panel rysuje klawisze i wykonuje polecenia
func (r *rozglosnia) panele() []byte {
	n := 0
	for w := range r.widzowie {
		if w.rola == "panel" {
			n++
		}
	}
	return ramka("program", []byte(fmt.Sprintf(`{"panele":%d,"wersja":%q}`, n, wersja)))
}

// Przekazuje treść między panelem a modułem Companion
func (r *rozglosnia) przekaz(zdarzenie, rola string, limit int64) http.HandlerFunc {
	return func(w http.ResponseWriter, q *http.Request) {
		b, err := io.ReadAll(http.MaxBytesReader(w, q.Body, limit))
		var c bytes.Buffer
		if err != nil || json.Compact(&c, b) != nil {
			blad(w, 400, "Nieprawidłowe dane.")
			return
		}
		r.Lock()
		r.wyslij(ramka(zdarzenie, c.Bytes()), rola)
		r.Unlock()
		w.WriteHeader(http.StatusNoContent)
	}
}

func (r *rozglosnia) ustaw(b []byte) {
	r.Lock()
	defer r.Unlock()
	r.stan = b
	for _, e := range ekrany {
		e.ustaw(b)
	}
	r.wyslij(ramka("stan", b), "")
	if r.zapis == nil {
		r.zapis = time.AfterFunc(400*time.Millisecond, func() {
			r.Lock()
			s := r.stan
			r.zapis = nil
			r.Unlock()
			_ = zapisz("stan.json", s)
		})
	}
}

func zdarzenia(w http.ResponseWriter, q *http.Request) {
	fl, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "brak strumienia", 500)
		return
	}
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-store")
	ja := &widz{ch: make(chan []byte, 64), rola: q.URL.Query().Get("rola")}
	studio.Lock()
	studio.widzowie[ja] = true
	ja.ch <- ramka("stan", studio.stan)
	studio.wyslij(studio.policz(), "panel")
	studio.wyslij(studio.panele(), "companion")
	if ja.rola == "companion" {
		studio.wyslij(ramka("companion", []byte("1")), "panel") // panel wyśle modułowi wszystkie klawisze
	}
	if ja.rola == "panel" {
		for _, e := range ekrany {
			ja.ch <- e.ramka()
		}
	}
	if id := q.URL.Query().Get("id"); ja.rola == "panel" && reID.MatchString(id) {
		studio.wyslij(ramka("panel", []byte(id)), "panel") // steruje ten, kto otworzył się ostatni
	}
	studio.Unlock()
	defer func() {
		studio.Lock()
		delete(studio.widzowie, ja)
		studio.wyslij(studio.policz(), "panel")
		studio.wyslij(studio.panele(), "companion")
		studio.Unlock()
	}()
	puls := time.NewTicker(10 * time.Second)
	defer puls.Stop()
	for {
		select {
		case b := <-ja.ch:
			if _, err := w.Write(b); err != nil {
				return
			}
		case <-puls.C:
			if _, err := w.Write([]byte(": jestem\n\n")); err != nil {
				return
			}
		case <-q.Context().Done():
			return
		}
		fl.Flush()
	}
}

/* ---------- pliki ---------- */

func czytaj(plik string) []byte {
	b, err := os.ReadFile(filepath.Join(dane, plik))
	if err != nil || !json.Valid(b) {
		return []byte("null")
	}
	return b
}

func zapisywalny(d string) bool {
	if os.MkdirAll(d, 0o755) != nil {
		return false
	}
	f, err := os.CreateTemp(d, "proba")
	if err != nil {
		return false
	}
	f.Close()
	os.Remove(f.Name())
	return true
}

func strona(w http.ResponseWriter, _ *http.Request) {
	b, err := os.ReadFile(filepath.Join(folder, "index.html"))
	if err != nil || len(b) < 1000 {
		b = wbudowany
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Frame-Options", "DENY")
	_, _ = w.Write(b)
}

func rozszerzenie(b []byte, zNazwy string) string {
	switch http.DetectContentType(b) {
	case "image/png":
		return "png"
	case "image/jpeg":
		return "jpg"
	case "image/webp":
		return "webp"
	case "image/gif":
		return "gif"
	}
	if strings.EqualFold(filepath.Ext(zNazwy), ".svg") && bytes.Contains(b, []byte("<svg")) {
		return "svg"
	}
	return ""
}

func wgraj(w http.ResponseWriter, q *http.Request) {
	b, err := io.ReadAll(http.MaxBytesReader(w, q.Body, maxPlik))
	if err != nil {
		blad(w, 413, "Plik jest za duży. Limit to 12 MB.")
		return
	}
	r := rozszerzenie(b, q.URL.Query().Get("nazwa"))
	if r == "" {
		blad(w, 415, "To nie jest obraz PNG, JPG, WebP, SVG ani GIF.")
		return
	}
	s := sha256.Sum256(b)
	n := hex.EncodeToString(s[:8]) + "." + r
	if err := os.WriteFile(filepath.Join(dane, "logotypy", n), b, 0o644); err != nil {
		blad(w, 500, "Nie udało się zapisać pliku: "+err.Error())
		return
	}
	odpowiedz(w, map[string]any{"plik": "/logotypy/" + n})
}

func logotyp(w http.ResponseWriter, q *http.Request) {
	n := strings.TrimPrefix(q.URL.Path, "/logotypy/")
	if !reNazwa.MatchString(n) {
		http.NotFound(w, q)
		return
	}
	b, err := os.ReadFile(filepath.Join(dane, "logotypy", n))
	if err != nil {
		http.NotFound(w, q)
		return
	}
	w.Header().Set("Content-Type", typy[n[strings.LastIndex(n, ".")+1:]])
	w.Header().Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox")
	w.Header().Set("Cache-Control", "private, max-age=31536000, immutable")
	_, _ = w.Write(b)
}

/* ---------- pobieranie stron z agendą ---------- */

type zapytanie struct {
	URL     string            `json:"url"`
	Metoda  string            `json:"metoda"`
	Tresc   string            `json:"tresc"`
	Naglowk map[string]string `json:"naglowki"`
	Strona  string            `json:"strona"`
	Nowa    bool              `json:"nowa"`
}

var (
	klient        *http.Client
	blokadaKlient sync.Mutex
)

func nowyKlient() *http.Client {
	j, _ := cookiejar.New(nil)
	return &http.Client{Jar: j, Timeout: 25 * time.Second}
}

func adresOK(s string) bool {
	u, err := url.Parse(s)
	return err == nil && (u.Scheme == "http" || u.Scheme == "https") && u.Host != "" && u.User == nil
}

func pobierz(w http.ResponseWriter, q *http.Request) {
	var z zapytanie
	if json.NewDecoder(http.MaxBytesReader(w, q.Body, 1<<20)).Decode(&z) != nil || !adresOK(z.URL) {
		blad(w, 400, "Nieprawidłowy adres strony.")
		return
	}
	blokadaKlient.Lock()
	if klient == nil || z.Nowa {
		klient = nowyKlient()
	}
	k := klient
	blokadaKlient.Unlock()
	metoda, tresc := "GET", io.Reader(nil)
	if z.Metoda == "POST" {
		metoda, tresc = "POST", strings.NewReader(z.Tresc)
	}
	r, err := http.NewRequestWithContext(q.Context(), metoda, z.URL, tresc)
	if err != nil {
		blad(w, 400, "Nieprawidłowy adres strony.")
		return
	}
	r.Header.Set("User-Agent", ua)
	r.Header.Set("Accept", "text/html,application/json;q=0.9,*/*;q=0.8")
	r.Header.Set("Accept-Language", "pl-PL,pl;q=0.9,en;q=0.8")
	if adresOK(z.Strona) {
		r.Header.Set("Referer", z.Strona)
	}
	for a, b := range z.Naglowk {
		switch strings.ToLower(a) {
		case "content-type", "accept", "x-requested-with":
			r.Header.Set(a, b)
		}
	}
	o, err := k.Do(r)
	if err != nil {
		odpowiedz(w, map[string]any{"kod": 0, "blad": opisBledu(err)})
		return
	}
	defer o.Body.Close()
	b, err := io.ReadAll(io.LimitReader(o.Body, maxStr))
	if err != nil {
		odpowiedz(w, map[string]any{"kod": 0, "blad": opisBledu(err)})
		return
	}
	odpowiedz(w, map[string]any{"kod": o.StatusCode, "url": o.Request.URL.String(), "typ": o.Header.Get("Content-Type"), "tresc": base64.StdEncoding.EncodeToString(b)})
}

func opisBledu(err error) string {
	var dns *net.DNSError
	if ok := asErr(err, &dns); ok {
		return "nie ma takiej strony albo komputer nie ma internetu"
	}
	if u, ok := err.(*url.Error); ok && u.Timeout() {
		return "strona nie odpowiedziała na czas"
	}
	return err.Error()
}

// Strony, które budują agendę dopiero w przeglądarce: otwieramy je w ukrytym Chrome albo Edge i bierzemy gotową treść.
func wyrenderuj(w http.ResponseWriter, q *http.Request) {
	var z zapytanie
	if json.NewDecoder(http.MaxBytesReader(w, q.Body, 1<<16)).Decode(&z) != nil || !adresOK(z.URL) {
		blad(w, 400, "Nieprawidłowy adres strony.")
		return
	}
	p := przegladarka()
	if p == "" {
		odpowiedz(w, map[string]any{"kod": 0, "blad": "nie ma na tym komputerze Chrome ani Edge"})
		return
	}
	profil, err := os.MkdirTemp("", "grafika-vmix-")
	if err != nil {
		odpowiedz(w, map[string]any{"kod": 0, "blad": err.Error()})
		return
	}
	defer func() { go sprzataj(profil) }()
	ctx, stop := context.WithTimeout(q.Context(), 45*time.Second)
	defer stop()
	arg := []string{"--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--mute-audio", "--user-data-dir=" + profil,
		"--window-size=1400,4000", "--virtual-time-budget=20000", "--dump-dom"}
	if os.Geteuid() == 0 {
		arg = append(arg, "--no-sandbox")
	}
	c := exec.CommandContext(ctx, p, append(arg, z.URL)...)
	bezOkna(c)
	var out bytes.Buffer
	c.Stdout = &out
	c.WaitDelay = 3 * time.Second
	err = c.Run()
	if out.Len() < 100 {
		s := "przeglądarka nie zwróciła treści strony"
		if err != nil {
			s = err.Error()
		}
		odpowiedz(w, map[string]any{"kod": 0, "blad": s})
		return
	}
	odpowiedz(w, map[string]any{"kod": 200, "url": z.URL, "typ": "text/html; charset=utf-8", "tresc": base64.StdEncoding.EncodeToString(out.Bytes())})
}

func sprzataj(d string) {
	for i := 0; i < 8; i++ {
		if os.RemoveAll(d) == nil {
			return
		}
		time.Sleep(time.Second)
	}
}

/* ---------- pomocnicze ---------- */

func odpowiedz(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	_ = json.NewEncoder(w).Encode(v)
}

func blad(w http.ResponseWriter, kod int, s string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(kod)
	_ = json.NewEncoder(w).Encode(map[string]string{"blad": s})
}

// Tylko ten komputer i tylko nasz panel. Obca strona otwarta w przeglądarce nie może sterować grafiką.
func straz(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, q *http.Request) {
		host := q.Host
		if host != "127.0.0.1:"+port && host != "localhost:"+port {
			http.Error(w, "Niedozwolony adres", http.StatusForbidden)
			return
		}
		if q.URL.Path == "/zyje" {
			w.Header().Set("X-Program", znak)
			w.WriteHeader(http.StatusNoContent)
			return
		}
		o, s := q.Header.Get("Origin"), q.Header.Get("Sec-Fetch-Site")
		if (o != "" && o != "http://"+host) || (s != "" && s != "same-origin" && s != "none" && q.URL.Path != "/") ||
			(q.Method != http.MethodGet && q.Method != http.MethodHead && o == "" && s != "same-origin") {
			http.Error(w, "Niedozwolone źródło", http.StatusForbidden)
			return
		}
		w.Header().Set("X-Content-Type-Options", "nosniff")
		h.ServeHTTP(w, q)
	})
}

func trasy(koniec func()) http.Handler {
	m := http.NewServeMux()
	m.HandleFunc("GET /{$}", strona)
	m.HandleFunc("GET /index.html", strona)
	m.HandleFunc("GET /wyjscie", strona)
	m.HandleFunc("GET /ekran2", strona) // drugi ekran: okno na monitorze albo Web Browser w vMix
	m.HandleFunc("GET /rysuj1", strona) // stream: ukryta przeglądarka rysująca dla NDI
	m.HandleFunc("GET /rysuj2", strona) // drugi ekran: ukryta przeglądarka rysująca dla NDI
	m.HandleFunc("POST /klatka1", ekran1.klatka)
	m.HandleFunc("POST /klatka2", ekran2.klatka)
	m.HandleFunc("GET /zdarzenia", zdarzenia)
	m.HandleFunc("POST /companion/wyglad", studio.przekaz("wyglad", "companion", 8<<20))
	m.HandleFunc("POST /companion/polecenie", studio.przekaz("polecenie", "panel", 1<<16))
	m.HandleFunc("GET /start", func(w http.ResponseWriter, _ *http.Request) {
		studio.Lock()
		s := studio.stan
		studio.Unlock()
		d := odzyskaj("dane.json")
		odpowiedz(w, map[string]any{"dane": json.RawMessage(d), "uwaga": uwagaODanych(), "stan": json.RawMessage(s), "wersja": wersja, "aktualizacja": akt.stan(), "folder": dane, "adres": "http://127.0.0.1:" + port + "/wyjscie", "adres2": "http://127.0.0.1:" + port + "/ekran2"})
	})
	m.HandleFunc("POST /stan", func(w http.ResponseWriter, q *http.Request) {
		b, err := io.ReadAll(http.MaxBytesReader(w, q.Body, 1<<20))
		var c bytes.Buffer
		if err != nil || json.Compact(&c, b) != nil {
			blad(w, 400, "Nieprawidłowe dane.")
			return
		}
		studio.ustaw(c.Bytes())
		w.WriteHeader(http.StatusNoContent)
	})
	m.HandleFunc("POST /dane", func(w http.ResponseWriter, q *http.Request) {
		b, err := io.ReadAll(http.MaxBytesReader(w, q.Body, 16<<20))
		if err != nil || !json.Valid(b) {
			blad(w, 400, "Nieprawidłowe dane.")
			return
		}
		if err := zapisz("dane.json", b); err != nil {
			blad(w, 500, "Nie udało się zapisać danych: "+err.Error())
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
	m.HandleFunc("POST /aktualizacja", akt.polecenie)
	m.HandleFunc("POST /logotypy", wgraj)
	m.HandleFunc("GET /logotypy/", logotyp)
	m.HandleFunc("POST /pobierz", pobierz)
	m.HandleFunc("POST /wyrenderuj", wyrenderuj)
	m.HandleFunc("POST /koniec", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
		go func() { time.Sleep(300 * time.Millisecond); koniec() }()
	})
	return straz(m)
}

func dziala() bool {
	k := http.Client{Timeout: 2 * time.Second}
	o, err := k.Get("http://127.0.0.1:" + port + "/zyje")
	if err != nil {
		return false
	}
	defer o.Body.Close()
	return o.Header.Get("X-Program") == znak
}

func main() {
	if p := os.Getenv("GRAFIKA_PORT"); p != "" {
		port = p
	}
	exe, err := os.Executable()
	if err != nil {
		exe = "."
	}
	folder = filepath.Dir(exe)
	dane = filepath.Join(folder, "dane")
	if !zapisywalny(dane) {
		k, _ := os.UserConfigDir()
		dane = filepath.Join(k, "GrafikaVMix")
	}
	_ = os.MkdirAll(filepath.Join(dane, "logotypy"), 0o755)
	panel := "http://127.0.0.1:" + port + "/"

	l, err := gniazdo()
	if err != nil {
		if !dziala() {
			komunikat("Nie mogę uruchomić programu, bo port " + port + " jest zajęty przez inny program.\n\n" + err.Error())
			os.Exit(1)
		}
		if l, err = przejmij(pytanie); err != nil {
			komunikat(err.Error())
			os.Exit(1)
		}
		if l == nil { // zostaje program, który już działa: tylko pokazujemy panel
			otworz(panel)
			return
		}
	}
	_ = odzyskaj("dane.json") // kopia powstaje przy każdym uruchomieniu
	studio.stan = odzyskaj("stan.json")
	for _, e := range ekrany {
		e.ustaw(studio.stan)
		go e.pilnuj()
	}
	s := &http.Server{ReadHeaderTimeout: 10 * time.Second}
	koniec := sync.OnceFunc(func() {
		studio.Lock()
		b := studio.stan
		studio.Unlock()
		_ = zapisz("stan.json", b)
		var g sync.WaitGroup
		for _, e := range ekrany {
			g.Add(1)
			go func() {
				defer g.Done()
				e.koniec()
			}()
		}
		g.Wait()
		os.Exit(0)
	})
	s.Handler = trasy(koniec)
	akt.start(exe, koniec)
	if os.Getenv("GRAFIKA_BEZ_OKNA") == "" && !poAktualizacjiTeraz() { // po aktualizacji panel jest już otwarty i sam się odświeży
		go otworz(panel)
	}
	if err := s.Serve(l); err != nil {
		komunikat(err.Error())
	}
}
