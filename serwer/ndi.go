package main

// Drugi ekran jako źródło NDI. Program powtarza ostatnią klatkę w stałym tempie.
// Biblioteka NDI jest ładowana z tego komputera (NDI Tools, NDI Runtime albo vMix).

import (
	"os"
	"path/filepath"
	"strconv"
	"sync"
	"time"
	"unsafe"
)

/* ---------- biblioteka ---------- */

type ramkaNDI struct { // NDIlib_video_frame_v2_t
	w, h     int32
	kolor    uint32
	tempoN   int32
	tempoD   int32
	proporcj float32
	rodzaj   int32
	_        int32
	kod      int64
	dane     uintptr
	wiersz   int32
	_        int32
	meta     uintptr
	znacznik int64
}

type opisNDI struct { // NDIlib_send_create_t
	nazwa, grupy uintptr
	zegarObrazu  bool
	zegarDzwieku bool
	_            [6]byte
}

type bibliotekaNDI struct {
	plik                                      string
	start, utworz, usun, wyslij, ilu, podajWe uintptr
}

func otworzNDI() (*bibliotekaNDI, string) {
	opis := ""
	for _, p := range szukajNDI() {
		if s, err := os.Stat(p); err != nil || s.IsDir() {
			continue
		}
		b := &bibliotekaNDI{plik: p}
		f, err := ladujNDI(p, "NDIlib_initialize", "NDIlib_send_create", "NDIlib_send_destroy", "NDIlib_send_send_video_v2", "NDIlib_send_get_no_connections", "NDIlib_version")
		if err != nil {
			opis = err.Error()
			continue
		}
		b.start, b.utworz, b.usun, b.wyslij, b.ilu, b.podajWe = f[0], f[1], f[2], f[3], f[4], f[5]
		if wolaj(b.start)&0xff == 0 {
			opis = "biblioteka NDI nie działa na tym procesorze"
			continue
		}
		return b, ""
	}
	return nil, opis
}

/* ---------- nadajnik ---------- */

type nadajnik struct {
	e       *ekran
	nazwa   string
	uchwyt  uintptr
	napis   []byte
	opis    *opisNDI
	ramka   *ramkaNDI
	bufor   []byte
	pora    chan struct{} // kolejny takt zegara
	koniec  chan struct{}
	gotowe  chan struct{}
	blokada sync.Mutex
}

func nowyNadajnik(e *ekran, nazwa string) *nadajnik {
	n := &nadajnik{e: e, nazwa: nazwa, napis: append([]byte(nazwa), 0), ramka: &ramkaNDI{}, pora: make(chan struct{}, 1), koniec: make(chan struct{}), gotowe: make(chan struct{})}
	n.opis = &opisNDI{nazwa: uintptr(unsafe.Pointer(&n.napis[0]))} // tempo trzyma zegar ekranu
	n.uchwyt = wolaj(e.ndi.utworz, uintptr(unsafe.Pointer(n.opis)))
	if n.uchwyt == 0 {
		return nil
	}
	go n.nadawaj()
	return n
}

const (
	kolorBGRA = uint32('B') | uint32('G')<<8 | uint32('R')<<16 | uint32('A')<<24
	kolorBGRX = uint32('B') | uint32('G')<<8 | uint32('R')<<16 | uint32('X')<<24
	kodSam    = int64(0x7fffffffffffffff) // NDIlib_send_timecode_synthesize
)

func (n *nadajnik) takt() {
	select {
	case n.pora <- struct{}{}:
	default: // poprzednia klatka jeszcze się wysyła
	}
}

func (n *nadajnik) nadawaj() {
	defer close(n.gotowe)
	nr := uint64(0)
	for {
		select {
		case <-n.koniec:
			return
		case <-n.pora:
		}
		n.e.Lock()
		w, h, tempo, alfa := n.e.w, n.e.h, tempa[n.e.chce.Tempo], n.e.alfa
		if nr != n.e.nr || len(n.bufor) != len(n.e.px) {
			if len(n.bufor) != len(n.e.px) {
				n.bufor = make([]byte, len(n.e.px))
			}
			copy(n.bufor, n.e.px)
			nr = n.e.nr
		}
		n.e.Unlock()
		if w == 0 || h == 0 || len(n.bufor) < w*h*4 || tempo[0] == 0 {
			continue
		}
		kolor := kolorBGRX
		if alfa {
			kolor = kolorBGRA
		}
		*n.ramka = ramkaNDI{w: int32(w), h: int32(h), kolor: kolor, tempoN: tempo[0], tempoD: tempo[1], rodzaj: 1, kod: kodSam, dane: uintptr(unsafe.Pointer(&n.bufor[0])), wiersz: int32(w * 4)}
		wolaj(n.e.ndi.wyslij, n.uchwyt, uintptr(unsafe.Pointer(n.ramka)))
	}
}

func (n *nadajnik) odbiorcy() int {
	n.blokada.Lock()
	defer n.blokada.Unlock()
	return int(int32(wolaj(n.e.ndi.ilu, n.uchwyt, 0)))
}

// Gdyby biblioteka NDI zawisła przy sprzątaniu, reszta programu działa dalej.
func (n *nadajnik) stop() {
	close(n.koniec)
	ok := make(chan struct{})
	go func() {
		<-n.gotowe
		n.blokada.Lock()
		defer n.blokada.Unlock()
		wolaj(n.e.ndi.usun, n.uchwyt)
		close(ok)
	}()
	select {
	case <-ok:
	case <-time.After(2 * time.Second):
	}
}

/* ---------- gdzie szukać biblioteki ---------- */

func katalogiNDI() []string {
	var l []string
	for _, v := range []string{"NDI_RUNTIME_DIR_V6", "NDI_RUNTIME_DIR_V5", "NDI_RUNTIME_DIR_V4"} {
		if d := os.Getenv(v); d != "" {
			l = append(l, d)
		}
	}
	for v := 9; v >= 4; v-- {
		s := strconv.Itoa(v)
		for _, k := range []string{"ProgramFiles", "ProgramW6432"} {
			if d := os.Getenv(k); d != "" {
				l = append(l, filepath.Join(d, "NDI", "NDI "+s+" Runtime", "v"+s), filepath.Join(d, "NDI", "NDI "+s+" Tools", "Runtime"), filepath.Join(d, "NDI", "NDI "+s+" Tools", "Runtime", "v"+s))
			}
		}
	}
	return append(l, folder)
}
