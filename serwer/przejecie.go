package main

// Na tym komputerze działa już starsza wersja, uruchomiona z innego folderu. Bez tego kliknięcie nowego programu
// otwierałoby panel starej. Nowa pyta operatora, kopiuje dane, zamyka starą i zajmuje jej adres.

import (
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"time"
)

type innaKopia struct {
	Wersja string `json:"wersja"`
	Folder string `json:"folder"` // folder z danymi
}

func dzialajaca() (k innaKopia, err error) {
	h := http.Client{Timeout: 5 * time.Second}
	o, err := h.Get("http://127.0.0.1:" + port + "/start")
	if err != nil {
		return k, err
	}
	defer o.Body.Close()
	if o.StatusCode != http.StatusOK {
		return k, errors.New(o.Status)
	}
	if err = json.NewDecoder(io.LimitReader(o.Body, 32<<20)).Decode(&k); err == nil && !reWersja.MatchString(k.Wersja) {
		err = errors.New("nieznana wersja")
	}
	return k, err
}

func jest(p string) bool { _, err := os.Stat(p); return err == nil }

func maDane() bool {
	return jest(filepath.Join(dane, "dane.json")) || jest(filepath.Join(dane, nazwaKopii("dane.json")))
}

// Kopiuje agendę, ustawienia, stan i logotypy. Folderu starej wersji nie zmienia.
// dane.json idzie na końcu: dopiero z nim folder liczy się jako pełny, więc przerwane kopiowanie można powtórzyć.
func skopiujDane(z string) error {
	l, err := os.ReadDir(filepath.Join(z, "logotypy"))
	if err != nil && !os.IsNotExist(err) {
		return err
	}
	for _, d := range l {
		if d.IsDir() || !reNazwa.MatchString(d.Name()) {
			continue
		}
		if err := skopiujPlik(z, filepath.Join("logotypy", d.Name())); err != nil {
			return err
		}
	}
	for _, n := range []string{"aktualizacje.json", "stan.json", "dane.json"} {
		if err := skopiujPlik(z, n); err != nil {
			return err
		}
	}
	return nil
}

func skopiujPlik(z, n string) error {
	b, err := os.ReadFile(filepath.Join(z, n))
	if os.IsNotExist(err) {
		return nil
	}
	if err != nil {
		return err
	}
	return zapiszPlik(n, b)
}

func zamknijDzialajaca() error {
	adres := "http://127.0.0.1:" + port
	q, err := http.NewRequest(http.MethodPost, adres+"/koniec", nil)
	if err != nil {
		return err
	}
	q.Header.Set("Origin", adres)
	o, err := (&http.Client{Timeout: 5 * time.Second}).Do(q)
	if err != nil {
		return err
	}
	o.Body.Close()
	if o.StatusCode >= 300 {
		return errors.New(o.Status)
	}
	return nil
}

// Zwraca gniazdo, gdy przejęliśmy adres. Bez gniazda i bez błędu: zostaje program, który już działa.
func przejmij(pytaj func(string) bool) (net.Listener, error) {
	k, err := dzialajaca()
	if err != nil || !nowsza(wersja, k.Wersja) {
		return nil, nil
	}
	kopiuj := !maDane()
	s := "Na tym komputerze działa jeszcze starsza wersja " + k.Wersja + ".\n\nZamknąć ją i uruchomić " + wersja + "?\n\n"
	if kopiuj {
		s += "Agenda, logotypy i ustawienia przejdą do nowej wersji. W starym folderze też zostaną."
	} else {
		s += "W folderze tej wersji są już zapisane dane i to one zostaną użyte."
	}
	if !pytaj(s + "\nGrafika zniknie z vMix i diody na kilka sekund, więc nie rób tego w trakcie transmisji.") {
		return nil, nil
	}
	if kopiuj { // przed zamknięciem: gdy się nie uda, stara wersja działa dalej
		if err := skopiujDane(k.Folder); err != nil {
			return nil, errors.New("Nie udało się skopiować danych, więc stara wersja działa dalej. " + zDuzej(err.Error()))
		}
	}
	if err := zamknijDzialajaca(); err != nil {
		return nil, errors.New("Nie udało się zamknąć starszej wersji. " + zDuzej(err.Error()))
	}
	for i := 0; i < 100; i++ {
		if l, e := net.Listen("tcp4", "127.0.0.1:"+port); e == nil {
			if kopiuj { // stara zapisuje stan także przy zamykaniu
				_ = skopiujPlik(k.Folder, "stan.json")
				_ = skopiujPlik(k.Folder, "dane.json")
			}
			return l, nil
		}
		time.Sleep(200 * time.Millisecond)
	}
	return nil, errors.New("Starsza wersja nie zamknęła się na czas. Uruchom program jeszcze raz.")
}
