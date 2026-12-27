package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func folderProby(t *testing.T, pliki map[string]string) {
	t.Helper()
	stary := dane
	dane, uwagi = t.TempDir(), map[string]string{}
	t.Cleanup(func() { dane, uwagi = stary, map[string]string{} })
	for n, s := range pliki {
		if err := os.WriteFile(filepath.Join(dane, n), []byte(s), 0o644); err != nil {
			t.Fatal(err)
		}
	}
}

func tresc(t *testing.T, plik string) string {
	t.Helper()
	b, err := os.ReadFile(filepath.Join(dane, plik))
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

func ileUszkodzonych() int {
	l, _ := filepath.Glob(filepath.Join(dane, "*.uszkodzony-*.json"))
	return len(l)
}

func TestOdzyskaj(t *testing.T) {
	for _, p := range []struct {
		nazwa, plik, tresc, kopia, wynik, uwaga string
		uszkodzone                              int
	}{
		{"pierwsze uruchomienie", "dane.json", "", "", "null", "", 0},
		{"dobry plik", "dane.json", `{"a":1}`, "", `{"a":1}`, "", 0},
		{"ucięty plik, dobra kopia", "dane.json", `{"a":1`, `{"a":0}`, `{"a":0}`, "Przywróciłem", 1},
		{"same zera", "dane.json", "\x00\x00\x00\x00", `{"a":0}`, `{"a":0}`, "Przywróciłem", 1},
		{"null zamiast danych", "dane.json", "null", `{"a":0}`, `{"a":0}`, "Przywróciłem", 1},
		{"brak pliku, jest kopia", "dane.json", "", `{"a":0}`, `{"a":0}`, "zniknął", 0},
		{"oba uszkodzone", "dane.json", `{"a`, `{"b`, "null", "nie ma dobrej kopii", 2},
		{"uszkodzony bez kopii", "dane.json", `{"a`, "", "null", "nie ma dobrej kopii", 1},
		{"pusty stan jest poprawny", "stan.json", "null", "", "null", "", 0},
		{"uszkodzony stan", "stan.json", `{"logo":`, `{"logo":true}`, `{"logo":true}`, "na antenie", 1},
	} {
		t.Run(p.nazwa, func(t *testing.T) {
			pliki := map[string]string{}
			if p.tresc != "" {
				pliki[p.plik] = p.tresc
			}
			if p.kopia != "" {
				pliki[nazwaKopii(p.plik)] = p.kopia
			}
			folderProby(t, pliki)
			if w := string(odzyskaj(p.plik)); w != p.wynik {
				t.Errorf("wynik %q, miało być %q", w, p.wynik)
			}
			if u := uwagaODanych(); (p.uwaga == "") != (u == "") || !strings.Contains(u, p.uwaga) {
				t.Errorf("uwaga %q, miała zawierać %q", u, p.uwaga)
			}
			if n := ileUszkodzonych(); n != p.uszkodzone {
				t.Errorf("odłożone uszkodzone pliki: %d, miało być %d", n, p.uszkodzone)
			}
			if p.kopia == p.wynik && tresc(t, p.plik) != p.kopia {
				t.Error("kopia nie wróciła na miejsce pliku")
			}
		})
	}
}

func TestKopiaPrzyZapisie(t *testing.T) {
	folderProby(t, map[string]string{"dane.json": `{"nr":1}`})
	postarz := func() {
		d := time.Now().Add(-2 * coIleKopia)
		if err := os.Chtimes(filepath.Join(dane, "dane.kopia.json"), d, d); err != nil {
			t.Fatal(err)
		}
	}
	zapiszAlbo := func(s string) {
		if err := zapisz("dane.json", []byte(s)); err != nil {
			t.Fatal(err)
		}
	}
	odzyskaj("dane.json")
	if tresc(t, "dane.kopia.json") != `{"nr":1}` {
		t.Fatal("po starcie nie ma kopii")
	}
	zapiszAlbo(`{"nr":2}`)
	zapiszAlbo(`{"nr":3}`)
	if tresc(t, "dane.kopia.json") != `{"nr":1}` || tresc(t, "dane.json") != `{"nr":3}` {
		t.Fatal("świeża kopia nie powinna się zmienić")
	}
	postarz()
	zapiszAlbo(`{"nr":4}`)
	if tresc(t, "dane.kopia.json") != `{"nr":3}` {
		t.Fatal("stara kopia powinna się odświeżyć")
	}
	// Uszkodzony plik nie może nadpisać dobrej kopii
	postarz()
	if err := os.WriteFile(filepath.Join(dane, "dane.json"), []byte(`{"nr`), 0o644); err != nil {
		t.Fatal(err)
	}
	zapiszAlbo(`{"nr":5}`)
	if tresc(t, "dane.kopia.json") != `{"nr":3}` {
		t.Fatal("uszkodzony plik trafił do kopii")
	}
}
