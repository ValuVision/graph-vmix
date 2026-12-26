package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Aktualizacje z repozytorium na GitHubie. Program sam sprawdza i pobiera nową wersję,
// ale instaluje ją dopiero po kliknięciu, żeby nic nie zmieniło się w trakcie transmisji.
// Poprzednia wersja zostaje w folderze danych i można do niej wrócić.

var (
	repozytorium = "https://raw.githubusercontent.com/ValuVision/graph-vmix/" // tylko stąd wolno pobierać
	reWersja     = regexp.MustCompile(`^\d{1,4}\.\d{1,4}\.\d{1,4}$`)
	rePlik       = regexp.MustCompile(`^[\p{L}\d][\p{L}\d ._()-]*(/[\p{L}\d][\p{L}\d ._()-]*)?$`)
	reSuma       = regexp.MustCompile(`^[a-f0-9]{64}$`)
)

const (
	maxAkt      = 64 << 20
	coIleSzukac = 6 * time.Hour
)

type plikWydania struct {
	Nazwa   string `json:"nazwa"`
	Adres   string `json:"adres"`
	Suma    string `json:"sha256"`
	Rozmiar int64  `json:"rozmiar"`
	Program bool   `json:"program,omitempty"` // to jest sam program, niezależnie od nazwy, jaką nadał mu użytkownik
}

type wydanie struct {
	Wersja string        `json:"wersja"`
	Data   string        `json:"data"`
	Zmiany []string      `json:"zmiany"`
	Pliki  []plikWydania `json:"pliki"`
}

type stanAktualizacji struct {
	Stan       string   `json:"stan"` // "", sprawdzam, aktualna, jest, pobieram, gotowa, instaluje, blad
	Nowa       string   `json:"nowa"`
	Data       string   `json:"data"`
	Zmiany     []string `json:"zmiany"`
	Procent    int      `json:"procent"`
	Opis       string   `json:"opis"`
	Sprawdzono int64    `json:"sprawdzono"`
	Auto       bool     `json:"auto"`
	Poprzednia string   `json:"poprzednia"`
}

type aktualizator struct {
	sync.Mutex
	s      stanAktualizacji
	w      *wydanie
	praca  sync.Mutex // jedna rzecz naraz
	exe    string
	koniec func()
}

var akt = &aktualizator{s: stanAktualizacji{Auto: true}}

func (a *aktualizator) zmien(f func(*stanAktualizacji)) {
	a.Lock()
	f(&a.s)
	b, _ := json.Marshal(a.s)
	a.Unlock()
	studio.Lock()
	studio.wyslij(ramka("aktualizacja", b), "panel")
	studio.Unlock()
}

func (a *aktualizator) stan() stanAktualizacji {
	a.Lock()
	defer a.Unlock()
	return a.s
}

func (a *aktualizator) start(exe string, koniec func()) {
	a.exe, a.koniec = exe, koniec
	var u struct {
		Auto *bool `json:"auto"`
	}
	if json.Unmarshal(czytaj("aktualizacje.json"), &u) == nil && u.Auto != nil {
		a.s.Auto = *u.Auto
	}
	zapas, v := a.stara()
	a.s.Poprzednia = v
	_ = os.RemoveAll(a.magazyn()) // resztki po poprzedniej aktualizacji
	a.posprzataj(zapas)
	go func() {
		time.Sleep(8 * time.Second)
		for {
			if a.stan().Auto {
				a.szukaj(true)
			}
			time.Sleep(coIleSzukac)
		}
	}()
}

func (a *aktualizator) magazyn() string { return filepath.Join(dane, "aktualizacja") }
func (a *aktualizator) zapasy() string  { return filepath.Join(dane, "poprzednia wersja") }

// Każdy zapas ma własny folder. Folderu z programem, który jeszcze działa, Windows nie pozwoli przenieść ani skasować.
func (a *aktualizator) stara() (folderZapasu, wersjaZapasu string) {
	l, _ := os.ReadDir(a.zapasy())
	for _, d := range l { // nazwy zaczynają się od czasu, więc ostatni jest najnowszy
		k := filepath.Join(a.zapasy(), d.Name())
		b, _ := os.ReadFile(filepath.Join(k, "wersja.txt"))
		v := strings.TrimSpace(string(b))
		if _, err := os.Stat(filepath.Join(k, nazwaProgramu)); err == nil && reWersja.MatchString(v) {
			folderZapasu, wersjaZapasu = k, v
		}
	}
	return
}

func (a *aktualizator) nowyZapas() string {
	return filepath.Join(a.zapasy(), strconv.FormatInt(time.Now().UnixMilli(), 10))
}

func (a *aktualizator) posprzataj(zostaw string) {
	l, _ := os.ReadDir(a.zapasy())
	for _, d := range l {
		if k := filepath.Join(a.zapasy(), d.Name()); k != zostaw {
			_ = os.RemoveAll(k)
		}
	}
}

const nazwaProgramu = "program.bin" // pod tą nazwą leży zapasowy program

func nowsza(a, b string) bool {
	x, y := strings.Split(a, "."), strings.Split(b, ".")
	for i := 0; i < 3 && i < len(x) && i < len(y); i++ {
		m, _ := strconv.Atoi(x[i])
		n, _ := strconv.Atoi(y[i])
		if m != n {
			return m > n
		}
	}
	return false
}

/* ---------- pobieranie ---------- */

var klientAkt = &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return errors.New("niespodziewane przekierowanie") }}

func (a *aktualizator) wez(ctx context.Context, adres string, max int64, postep func(int64)) ([]byte, error) {
	if !strings.HasPrefix(adres, repozytorium) {
		return nil, errors.New("plik spoza repozytorium programu")
	}
	r, err := http.NewRequestWithContext(ctx, "GET", adres, nil)
	if err != nil {
		return nil, err
	}
	r.Header.Set("User-Agent", "Grafika-vMix/"+wersja)
	o, err := klientAkt.Do(r)
	if err != nil {
		return nil, err
	}
	defer o.Body.Close()
	if o.StatusCode != 200 {
		return nil, fmt.Errorf("GitHub odpowiedział kodem %d", o.StatusCode)
	}
	b := make([]byte, 0, 1<<20)
	k := make([]byte, 64<<10)
	for {
		n, err := o.Body.Read(k)
		b = append(b, k[:n]...)
		if int64(len(b)) > max {
			return nil, errors.New("plik jest większy, niż powinien")
		}
		if postep != nil {
			postep(int64(len(b)))
		}
		if err == io.EOF {
			return b, nil
		}
		if err != nil {
			return nil, err
		}
	}
}

func opisAkt(err error) string {
	var dns *net.DNSError
	if errors.As(err, &dns) {
		return "Brak internetu albo GitHub jest niedostępny."
	}
	var u *url.Error
	if errors.Is(err, context.DeadlineExceeded) || (errors.As(err, &u) && u.Timeout()) {
		return "GitHub nie odpowiedział na czas."
	}
	return zDuzej(err.Error()) + "."
}

func zDuzej(s string) string {
	r := []rune(s)
	return strings.ToUpper(string(r[:min(1, len(r))])) + string(r[min(1, len(r)):])
}

func (w *wydanie) poprawne() error {
	if !reWersja.MatchString(w.Wersja) || len(w.Pliki) == 0 || len(w.Pliki) > 40 {
		return errors.New("opis wydania jest uszkodzony")
	}
	program := 0
	for _, p := range w.Pliki {
		if !rePlik.MatchString(p.Nazwa) || strings.Contains(p.Nazwa, "..") || strings.HasPrefix(strings.ToLower(p.Nazwa), "dane") ||
			!strings.HasPrefix(p.Adres, repozytorium) || !reSuma.MatchString(p.Suma) || p.Rozmiar <= 0 || p.Rozmiar > maxAkt {
			return errors.New("opis wydania jest uszkodzony")
		}
		if p.Program {
			program++
		}
	}
	if program != 1 {
		return errors.New("w wydaniu nie ma programu")
	}
	return nil
}

func (a *aktualizator) szukaj(pobierz bool) {
	if !a.praca.TryLock() {
		return
	}
	defer a.praca.Unlock()
	if s := a.stan(); s.Stan == "gotowa" || s.Stan == "instaluje" {
		pobierz = pobierz && s.Stan == "gotowa"
	}
	stary := a.stan()
	a.zmien(func(s *stanAktualizacji) { s.Stan, s.Opis = "sprawdzam", "" })
	ctx, stop := context.WithTimeout(context.Background(), 25*time.Second)
	defer stop()
	b, err := a.wez(ctx, repozytorium+"main/wydanie/wersja.json", 1<<20, nil)
	var w wydanie
	if err == nil && json.Unmarshal(b, &w) != nil {
		err = errors.New("opis wydania jest uszkodzony")
	}
	if err == nil {
		err = w.poprawne()
	}
	if err != nil {
		a.zmien(func(s *stanAktualizacji) {
			if stary.Stan == "gotowa" || stary.Stan == "jest" { // to, co już znaleźliśmy, zostaje
				s.Stan = stary.Stan
				return
			}
			s.Stan, s.Opis = "blad", opisAkt(err)
		})
		return
	}
	teraz := time.Now().UnixMilli()
	if !nowsza(w.Wersja, wersja) {
		a.zmien(func(s *stanAktualizacji) { s.Stan, s.Nowa, s.Sprawdzono = "aktualna", "", teraz })
		return
	}
	if stary.Stan == "gotowa" && stary.Nowa == w.Wersja {
		a.zmien(func(s *stanAktualizacji) { s.Stan, s.Sprawdzono = "gotowa", teraz })
		return
	}
	a.w = &w
	a.zmien(func(s *stanAktualizacji) {
		s.Stan, s.Nowa, s.Data, s.Zmiany, s.Sprawdzono, s.Procent = "jest", w.Wersja, w.Data, w.Zmiany, teraz, 0
	})
	if pobierz {
		a.sciagnij()
	}
}

func suma(b []byte) string { s := sha256.Sum256(b); return hex.EncodeToString(s[:]) }

func (a *aktualizator) sciagnij() {
	w := a.w
	if w == nil {
		return
	}
	a.zmien(func(s *stanAktualizacji) { s.Stan, s.Procent, s.Opis = "pobieram", 0, "" })
	err := func() error {
		if err := os.RemoveAll(a.magazyn()); err != nil {
			return err
		}
		ctx, stop := context.WithTimeout(context.Background(), 15*time.Minute)
		defer stop()
		var razem, bylo int64
		for _, p := range w.Pliki {
			razem += p.Rozmiar
		}
		pokazane := 0
		for i, p := range w.Pliki {
			b, err := a.wez(ctx, p.Adres, p.Rozmiar, func(n int64) {
				if k := int(100 * (bylo + n) / razem); k >= pokazane+4 {
					pokazane = k
					a.zmien(func(s *stanAktualizacji) { s.Procent = k })
				}
			})
			if err != nil {
				return err
			}
			if int64(len(b)) != p.Rozmiar || suma(b) != p.Suma {
				return errors.New("pobrany plik jest uszkodzony, spróbuj jeszcze raz")
			}
			if err := os.MkdirAll(a.magazyn(), 0o755); err != nil {
				return err
			}
			if err := os.WriteFile(filepath.Join(a.magazyn(), strconv.Itoa(i)), b, 0o755); err != nil {
				return err
			}
			bylo += p.Rozmiar
		}
		return nil
	}()
	if err != nil {
		_ = os.RemoveAll(a.magazyn())
		a.zmien(func(s *stanAktualizacji) {
			s.Stan, s.Opis = "jest", "Nie udało się pobrać aktualizacji. "+opisAkt(err)
		})
		return
	}
	a.zmien(func(s *stanAktualizacji) { s.Stan, s.Procent = "gotowa", 100 })
}

/* ---------- instalacja ---------- */

// Antywirus potrafi na chwilę przytrzymać świeży plik, więc próbujemy kilka razy
func przenies(z, do string) (err error) {
	for i := 0; i < 12; i++ {
		if err = os.Rename(z, do); err == nil {
			return nil
		}
		time.Sleep(150 * time.Millisecond)
	}
	return err
}

type zamiana struct{ nowy, cel, zapas string }

// Każdy plik: obecny idzie do zapasu, nowy na jego miejsce. Gdy coś się nie uda, wszystko wraca.
// Działający program w Windows można przenieść pod inną nazwę, więc nie trzeba osobnego instalatora.
func podmien(l []zamiana) error {
	zrobione := 0
	var err error
	for _, z := range l {
		if err = os.MkdirAll(filepath.Dir(z.cel), 0o755); err != nil {
			break
		}
		if err = os.MkdirAll(filepath.Dir(z.zapas), 0o755); err != nil {
			break
		}
		if _, e := os.Stat(z.cel); e == nil {
			if err = przenies(z.cel, z.zapas); err != nil {
				break
			}
		}
		if err = przenies(z.nowy, z.cel); err != nil {
			_ = przenies(z.zapas, z.cel)
			break
		}
		zrobione++
	}
	if err == nil {
		return nil
	}
	for _, z := range l[:zrobione] {
		_ = przenies(z.cel, z.nowy)
		_ = przenies(z.zapas, z.cel)
	}
	return err
}

func (a *aktualizator) cel(p plikWydania) (cel, zapas string) {
	if p.Program {
		return a.exe, nazwaProgramu
	}
	return filepath.Join(folder, filepath.FromSlash(p.Nazwa)), filepath.Join("pliki", filepath.FromSlash(p.Nazwa))
}

func (a *aktualizator) zainstaluj() error {
	if !a.praca.TryLock() {
		return errors.New("Aktualizacja jest w toku. Poczekaj chwilę.")
	}
	defer a.praca.Unlock()
	if s := a.stan(); s.Stan != "gotowa" || a.w == nil {
		return errors.New("Nie ma pobranej aktualizacji.")
	}
	if !zapisywalny(folder) {
		return errors.New("Program nie może zapisywać w swoim folderze: " + folder)
	}
	a.zmien(func(s *stanAktualizacji) { s.Stan, s.Opis = "instaluje", "" })
	nowyZapas := a.nowyZapas()
	var l []zamiana
	for i, p := range a.w.Pliki {
		z := filepath.Join(a.magazyn(), strconv.Itoa(i))
		if b, err := os.ReadFile(z); err != nil || suma(b) != p.Suma {
			a.zmien(func(s *stanAktualizacji) { s.Stan = "jest" })
			return errors.New("Pobrane pliki zostały zmienione albo usunięte. Pobierz aktualizację jeszcze raz.")
		}
		c, zap := a.cel(p)
		l = append(l, zamiana{z, c, filepath.Join(nowyZapas, zap)})
	}
	return a.przelacz(l, nowyZapas, "gotowa")
}

// Powrót do poprzedniej wersji to ta sama zamiana, tylko w drugą stronę
func (a *aktualizator) wroc() error {
	if !a.praca.TryLock() {
		return errors.New("Aktualizacja jest w toku. Poczekaj chwilę.")
	}
	defer a.praca.Unlock()
	stara, _ := a.stara()
	if stara == "" {
		return errors.New("Nie ma zapisanej poprzedniej wersji.")
	}
	stary := a.stan().Stan
	a.zmien(func(s *stanAktualizacji) { s.Stan, s.Opis = "instaluje", "" })
	nowyZapas := a.nowyZapas()
	l := []zamiana{{filepath.Join(stara, nazwaProgramu), a.exe, filepath.Join(nowyZapas, nazwaProgramu)}}
	pliki := filepath.Join(stara, "pliki")
	_ = filepath.WalkDir(pliki, func(p string, d os.DirEntry, err error) error {
		if err == nil && !d.IsDir() {
			if r, e := filepath.Rel(pliki, p); e == nil {
				l = append(l, zamiana{p, filepath.Join(folder, r), filepath.Join(nowyZapas, "pliki", r)})
			}
		}
		return nil
	})
	return a.przelacz(l, nowyZapas, stary)
}

func (a *aktualizator) przelacz(l []zamiana, nowyZapas, wrazieczego string) error {
	if err := podmien(l); err != nil {
		_ = os.RemoveAll(nowyZapas)
		a.zmien(func(s *stanAktualizacji) { s.Stan = wrazieczego })
		return errors.New("Nie udało się podmienić plików, więc zostaje obecna wersja. " + zDuzej(err.Error()))
	}
	_ = os.WriteFile(filepath.Join(nowyZapas, "wersja.txt"), []byte(wersja), 0o644)
	a.posprzataj(nowyZapas)
	c := exec.Command(a.exe, poAktualizacji)
	c.Dir = folder
	if err := c.Start(); err != nil {
		return errors.New("Nowa wersja jest zainstalowana, ale nie chce się uruchomić sama. Zamknij program i uruchom go ponownie.")
	}
	_ = c.Process.Release()
	go func() { time.Sleep(400 * time.Millisecond); a.koniec() }()
	return nil
}

const poAktualizacji = "--po-aktualizacji"

func poAktualizacjiTeraz() bool { return len(os.Args) > 1 && os.Args[1] == poAktualizacji }

// Świeżo zainstalowana wersja czeka, aż poprzednia zwolni port
func gniazdo() (l net.Listener, err error) {
	proby := 1
	if poAktualizacjiTeraz() {
		proby = 100
	}
	for i := 0; i < proby; i++ {
		if i > 0 {
			time.Sleep(200 * time.Millisecond)
		}
		if l, err = net.Listen("tcp4", "127.0.0.1:"+port); err == nil {
			return l, nil
		}
	}
	return nil, err
}

func (a *aktualizator) polecenie(w http.ResponseWriter, q *http.Request) {
	var z struct {
		Co   string `json:"co"`
		Auto bool   `json:"auto"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, q.Body, 1<<12)).Decode(&z) != nil {
		blad(w, 400, "Nieprawidłowe dane.")
		return
	}
	var err error
	switch z.Co {
	case "sprawdz":
		go a.szukaj(a.stan().Auto)
	case "pobierz":
		go func() {
			if a.praca.TryLock() {
				defer a.praca.Unlock()
				a.sciagnij()
			}
		}()
	case "auto":
		err = zapisz("aktualizacje.json", []byte(`{"auto":`+strconv.FormatBool(z.Auto)+`}`))
		a.zmien(func(s *stanAktualizacji) { s.Auto = z.Auto })
		if z.Auto && err == nil {
			go a.szukaj(true)
		}
	case "zainstaluj":
		err = a.zainstaluj()
	case "wroc":
		err = a.wroc()
	default:
		blad(w, 400, "Nieprawidłowe dane.")
		return
	}
	if err != nil {
		blad(w, 500, err.Error())
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
