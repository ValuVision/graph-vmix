package main

// Pliki z danymi: zapis odporny na nagłe wyłączenie komputera, kopia zapasowa i powrót do niej,
// gdy plik jest uszkodzony. Uszkodzonego pliku nigdy nie kasujemy, tylko zmieniamy mu nazwę.

import (
	"bytes"
	"encoding/json"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const coIleKopia = 5 * time.Minute

var (
	blokadaZapisu sync.Mutex
	uwagi         = map[string]string{} // co odzyskaliśmy od uruchomienia programu; panel pokazuje to operatorowi
	zKopia        = map[string]string{  // tych plików pilnujemy
		"dane.json": "Plik z agendą i ustawieniami",
		"stan.json": "Zapis tego, co było na antenie,",
	}
)

func nazwaKopii(plik string) string { return strings.TrimSuffix(plik, ".json") + ".kopia.json" }

func poprawnyPlik(plik string, b []byte) bool {
	if !json.Valid(b) {
		return false
	}
	return plik != "dane.json" || bytes.HasPrefix(bytes.TrimSpace(b), []byte("{"))
}

// Najpierw cała treść trafia na dysk, dopiero potem nowy plik zastępuje stary.
func zapiszPlik(plik string, b []byte) error {
	cel := filepath.Join(dane, plik)
	tmp := cel + ".tmp"
	f, err := os.OpenFile(tmp, os.O_WRONLY|os.O_CREATE|os.O_TRUNC, 0o644)
	if err != nil {
		return err
	}
	_, err = f.Write(b)
	if err == nil {
		err = f.Sync()
	}
	if e := f.Close(); err == nil {
		err = e
	}
	if err != nil {
		return err
	}
	return os.Rename(tmp, cel)
}

func zapisz(plik string, b []byte) error {
	blokadaZapisu.Lock()
	defer blokadaZapisu.Unlock()
	if zKopia[plik] != "" && kopiaStara(plik) {
		if obecny, err := os.ReadFile(filepath.Join(dane, plik)); err == nil {
			zrobKopie(plik, obecny)
		}
	}
	return zapiszPlik(plik, b)
}

func kopiaStara(plik string) bool {
	i, err := os.Stat(filepath.Join(dane, nazwaKopii(plik)))
	return err != nil || time.Since(i.ModTime()) > coIleKopia || time.Until(i.ModTime()) > coIleKopia // także po cofnięciu zegara
}

func zrobKopie(plik string, b []byte) {
	if poprawnyPlik(plik, b) && string(bytes.TrimSpace(b)) != "null" {
		_ = zapiszPlik(nazwaKopii(plik), b)
	}
}

// Antywirus potrafi na chwilę przytrzymać plik, a to jeszcze nie znaczy, że plik jest uszkodzony.
func wczytajPlik(plik string) (b []byte, jest bool) {
	for i := 0; i < 5; i++ {
		var err error
		if b, err = os.ReadFile(filepath.Join(dane, plik)); err == nil {
			return b, true
		}
		if errors.Is(err, fs.ErrNotExist) {
			return nil, false
		}
		time.Sleep(100 * time.Millisecond)
	}
	return nil, true
}

func odlozUszkodzony(plik string) {
	nowa := strings.TrimSuffix(plik, ".json") + ".uszkodzony-" + time.Now().Format("20060102-150405.000") + ".json"
	_ = os.Rename(filepath.Join(dane, plik), filepath.Join(dane, nowa))
}

// Czyta plik, a gdy jest uszkodzony albo zniknął, wraca do kopii.
func odzyskaj(plik string) []byte {
	blokadaZapisu.Lock()
	defer blokadaZapisu.Unlock()
	b, jest := wczytajPlik(plik)
	if jest && poprawnyPlik(plik, b) {
		if kopiaStara(plik) {
			zrobKopie(plik, b)
		}
		return b
	}
	k, jestKopia := wczytajPlik(nazwaKopii(plik))
	if !jest && !jestKopia { // pierwsze uruchomienie
		return []byte("null")
	}
	if jest {
		odlozUszkodzony(plik)
	}
	co := map[bool]string{true: " był uszkodzony", false: " zniknął"}[jest]
	if jestKopia && poprawnyPlik(plik, k) {
		_ = zapiszPlik(plik, k)
		uwagi[plik] = zKopia[plik] + co + ". Przywróciłem kopię zapasową, więc sprawdź, czy ostatnie zmiany są na miejscu."
		if plik == "stan.json" {
			uwagi[plik] = zKopia[plik] + co + ". Przywróciłem kopię zapasową, więc sprawdź, co jest teraz na antenie."
		}
		return k
	}
	if jestKopia {
		odlozUszkodzony(nazwaKopii(plik))
	}
	uwagi[plik] = zKopia[plik] + co + " i nie ma dobrej kopii. Program zaczyna od pustego, a uszkodzone pliki zostały w folderze z danymi."
	return []byte("null")
}

func uwagaODanych() string {
	blokadaZapisu.Lock()
	defer blokadaZapisu.Unlock()
	return strings.TrimSpace(uwagi["dane.json"] + " " + uwagi["stan.json"])
}
