package main

import (
	"encoding/json"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

const logoProby = "0123456789abcdef.png"

// Udaje działającą starszą wersję. Przy zamykaniu dopisuje stan, tak jak prawdziwa.
func staraWersja(t *testing.T, w string) (folder string, zamknieta *bool) {
	t.Helper()
	folder, zamknieta = t.TempDir(), new(bool)
	_ = os.MkdirAll(filepath.Join(folder, "logotypy"), 0o755)
	for n, s := range map[string]string{"dane.json": `{"a":1}`, "stan.json": `{"s":1}`, "logotypy/" + logoProby: "logo", "logotypy/obcy.txt": "x"} {
		if err := os.WriteFile(filepath.Join(folder, n), []byte(s), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	l, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	stary := port
	_, port, _ = net.SplitHostPort(l.Addr().String())
	m := http.NewServeMux()
	m.HandleFunc("GET /start", func(o http.ResponseWriter, _ *http.Request) {
		_ = json.NewEncoder(o).Encode(map[string]any{"wersja": w, "folder": folder, "dane": map[string]int{"a": 1}})
	})
	s := &http.Server{}
	m.HandleFunc("POST /koniec", func(o http.ResponseWriter, _ *http.Request) {
		*zamknieta = true
		_ = os.WriteFile(filepath.Join(folder, "stan.json"), []byte(`{"s":2}`), 0o644)
		o.WriteHeader(http.StatusNoContent)
		go s.Close()
	})
	s.Handler = straz(m)
	go func() { _ = s.Serve(l) }()
	t.Cleanup(func() { s.Close(); port = stary })
	return
}

func nowyFolder(t *testing.T, pliki map[string]string) {
	folderProby(t, pliki)
	_ = os.MkdirAll(filepath.Join(dane, "logotypy"), 0o755)
}

func TestPrzejmijZDanymi(t *testing.T) {
	folder, zamknieta := staraWersja(t, "1.6.0")
	nowyFolder(t, nil)
	pytanie := ""
	l, err := przejmij(func(s string) bool { pytanie = s; return true })
	if err != nil || l == nil {
		t.Fatal(l, err)
	}
	l.Close()
	if !*zamknieta || !strings.Contains(pytanie, "1.6.0") || !strings.Contains(pytanie, "przejdą") {
		t.Fatal(*zamknieta, pytanie)
	}
	if tresc(t, "dane.json") != `{"a":1}` || tresc(t, "stan.json") != `{"s":2}` || tresc(t, "logotypy/"+logoProby) != "logo" || jest(filepath.Join(dane, "logotypy", "obcy.txt")) {
		t.Fatal("złe dane po przejęciu")
	}
	if b, _ := os.ReadFile(filepath.Join(folder, "dane.json")); string(b) != `{"a":1}` {
		t.Fatal("stary folder zmieniony")
	}
}

func TestPrzejmijZostawiaWlasneDane(t *testing.T) {
	staraWersja(t, "1.6.0")
	nowyFolder(t, map[string]string{"dane.json": `{"moje":1}`})
	l, err := przejmij(func(s string) bool { return strings.Contains(s, "to one zostaną użyte") })
	if err != nil || l == nil {
		t.Fatal(l, err)
	}
	l.Close()
	if tresc(t, "dane.json") != `{"moje":1}` {
		t.Fatal("nadpisane własne dane")
	}
}

func TestPrzejmijOdmowaIInneWersje(t *testing.T) {
	for _, p := range []struct {
		wersja string
		pyta   bool
	}{{"1.6.0", true}, {wersja, false}, {"99.0.0", false}, {"dziwna", false}} {
		t.Run(p.wersja, func(t *testing.T) {
			_, zamknieta := staraWersja(t, p.wersja)
			nowyFolder(t, nil)
			zapytal := false
			l, err := przejmij(func(string) bool { zapytal = true; return false })
			if l != nil || err != nil || zapytal != p.pyta || *zamknieta || maDane() {
				t.Fatal(l, err, zapytal, *zamknieta)
			}
		})
	}
}

func TestPrzejmijBladKopiowania(t *testing.T) {
	folder, zamknieta := staraWersja(t, "1.6.0")
	nowyFolder(t, nil)
	_ = os.Remove(filepath.Join(folder, "dane.json"))
	_ = os.Mkdir(filepath.Join(folder, "dane.json"), 0o755) // nie da się przeczytać
	l, err := przejmij(func(string) bool { return true })
	if l != nil || err == nil || *zamknieta || maDane() {
		t.Fatal(l, err, *zamknieta)
	}
}
