package main

// Drugi ekran jako nadajnik Spout: wspólna tekstura DirectX 11 na karcie graficznej, z której Resolume Arena
// czyta wprost, bez kopiowania przez sieć. Zgodne z protokołem Spout 2 (https://github.com/leadedge/Spout2).

import (
	"encoding/binary"
	"fmt"
	"os"
	"runtime"
	"slices"
	"strings"
	"sync"
	"syscall"
	"time"
	"unsafe"
)

const (
	dlNazwySpout   = 256
	ileNazwSpout   = 64
	formatBGRA     = 87 // DXGI_FORMAT_B8G8R8A8_UNORM
	juzIstnieje    = syscall.Errno(183)
	zajetoscSpoutu = 67 // ms, tyle samo czeka oryginalny Spout
)

var (
	pMapa      = kernel.NewProc("CreateFileMappingW")
	pOtworzM   = kernel.NewProc("OpenFileMappingW")
	pWidok     = kernel.NewProc("MapViewOfFile")
	pBezWidoku = kernel.NewProc("UnmapViewOfFile")
	pRozmiar   = kernel.NewProc("VirtualQuery")
	pMutex     = kernel.NewProc("CreateMutexW")
	pOddaj     = kernel.NewProc("ReleaseMutex")
	pSemafor   = kernel.NewProc("CreateSemaphoreW")
	pPodnies   = kernel.NewProc("ReleaseSemaphore")
	pCzekaj    = kernel.NewProc("WaitForSingleObject")
	d3d11      = syscall.NewLazyDLL("d3d11.dll").NewProc("D3D11CreateDevice")
	fabryka    = syscall.NewLazyDLL("dxgi.dll").NewProc("CreateDXGIFactory1")

	idFabryki = &syscall.GUID{Data1: 0x770aae78, Data2: 0xf26f, Data3: 0x4dba, Data4: [8]byte{0xa8, 0x29, 0x25, 0x3c, 0x83, 0xd1, 0xb3, 0x87}}
	idZasobu  = &syscall.GUID{Data1: 0x035f3ab4, Data2: 0x482e, Data3: 0x4e50, Data4: [8]byte{0xb4, 0x1f, 0x8a, 0x7f, 0x8b, 0xd8, 0x96, 0x0b}}
)

/* ---------- DirectX bez cgo ---------- */

type com struct{ tab *[160]uintptr }

//go:uintptrescapes
func (o *com) wolaj(nr int, a ...uintptr) uintptr {
	r, _, _ := syscall.SyscallN(o.tab[nr], append([]uintptr{uintptr(unsafe.Pointer(o))}, a...)...)
	return r
}
func (o *com) puszcz() {
	if o != nil {
		o.wolaj(2)
	}
}
func zle(hr uintptr) bool { return int32(hr) < 0 }

type opisTekstury struct { // D3D11_TEXTURE2D_DESC
	w, h, poziomy, sztuk, format, probki, jakosc, uzycie, wiazania, cpu, inne uint32
}

type opisKarty struct { // DXGI_ADAPTER_DESC1
	nazwa                  [128]uint16
	firma, model, pod, rew uint32
	pamiec, sys, wspolna   uintptr
	luid                   uint64
	flagi                  uint32
	_                      uint32
}

// Najmocniejsza karta w komputerze: tej samej używa Resolume. Spout działa tylko w obrębie jednej karty.
func najlepszaKarta() (*com, string) {
	if fabryka.Find() != nil {
		return nil, ""
	}
	var f, naj *com
	if hr, _, _ := fabryka.Call(uintptr(unsafe.Pointer(idFabryki)), uintptr(unsafe.Pointer(&f))); zle(hr) || f == nil {
		return nil, ""
	}
	defer f.puszcz()
	nazwa, ile := "", uintptr(0)
	for i := uintptr(0); i < 16; i++ {
		var k *com
		if zle(f.wolaj(12, i, uintptr(unsafe.Pointer(&k)))) || k == nil {
			break
		}
		o := &opisKarty{}
		if zle(k.wolaj(10, uintptr(unsafe.Pointer(o)))) || o.flagi&2 != 0 || (naj != nil && o.pamiec <= ile) {
			k.puszcz()
			continue
		}
		naj.puszcz()
		naj, ile, nazwa = k, o.pamiec, syscall.UTF16ToString(o.nazwa[:])
	}
	return naj, nazwa
}

/* ---------- wspólna pamięć ---------- */

type mapa struct {
	uchwyt, blokada uintptr
	b               []byte
}

func nazwaW(s string) unsafe.Pointer {
	p, _ := syscall.UTF16PtrFromString(s)
	return unsafe.Pointer(p)
}

func nowaMapa(nazwa string, rozmiar int) *mapa {
	u, _, _ := pMapa.Call(^uintptr(0), 0, 4, 0, uintptr(rozmiar), uintptr(nazwaW(nazwa)))
	if u == 0 {
		return nil
	}
	m := &mapa{uchwyt: u}
	p, _, _ := pWidok.Call(u, 0xF001F, 0, 0, 0)
	m.blokada, _, _ = pMutex.Call(0, 0, uintptr(nazwaW(nazwa+"_mutex")))
	if p == 0 || m.blokada == 0 {
		m.zamknij()
		return nil
	}
	var info [6]uintptr // MEMORY_BASIC_INFORMATION: mapa mogła już istnieć i być mniejsza
	pRozmiar.Call(p, uintptr(unsafe.Pointer(&info[0])), unsafe.Sizeof(info))
	if r := int(info[3]); r > 0 && r < rozmiar {
		rozmiar = r
	}
	m.b = unsafe.Slice((*byte)(wskaznik(p)), rozmiar)
	return m
}

func wskaznik(p uintptr) unsafe.Pointer { return *(*unsafe.Pointer)(unsafe.Pointer(&p)) }

func (m *mapa) z(f func(b []byte)) bool {
	if r, _, _ := pCzekaj.Call(m.blokada, 500); r != 0 && r != 0x80 {
		return false
	}
	f(m.b)
	pOddaj.Call(m.blokada)
	return true
}

func (m *mapa) zamknij() {
	if m == nil {
		return
	}
	if len(m.b) > 0 {
		pBezWidoku.Call(uintptr(unsafe.Pointer(&m.b[0])))
	}
	for _, u := range []uintptr{m.uchwyt, m.blokada} {
		if u != 0 {
			_ = syscall.CloseHandle(syscall.Handle(u))
		}
	}
	m.b = nil
}

func czytajNazwy(b []byte) (l []string) {
	for i := 0; i+dlNazwySpout <= len(b) && b[i] != 0; i += dlNazwySpout {
		n, _, _ := strings.Cut(string(b[i:i+dlNazwySpout]), "\x00")
		l = append(l, n)
	}
	return l
}

func piszNazwy(b []byte, l []string) {
	slices.Sort(l)
	l = slices.Compact(l)
	for i := 0; i+dlNazwySpout <= len(b); i += dlNazwySpout {
		pole := b[i : i+dlNazwySpout]
		clear(pole)
		if n := i / dlNazwySpout; n < len(l) {
			copy(pole[:dlNazwySpout-1], l[n])
		}
	}
}

func jestMapa(nazwa string) bool {
	u, _, _ := pOtworzM.Call(4, 0, uintptr(nazwaW(nazwa)))
	if u != 0 {
		_ = syscall.CloseHandle(syscall.Handle(u))
	}
	return u != 0
}

/* ---------- nadajnik ---------- */

type nadajnikSpout struct {
	e      *ekran
	chce   string // nazwa z ustawień
	koniec chan struct{}
	gotowe chan struct{}

	mu         sync.Mutex
	st         stanWyjscia
	nazwa      string // nazwa zajęta w systemie
	nazwy, akt *mapa
	info       *mapa
	dostep     uintptr
	licznik    uintptr
	urz, kont  *com
	tekstura   *com
	w, h       int
	bufor      []byte
}

func nowySpout(e *ekran, nazwa string) *nadajnikSpout {
	s := &nadajnikSpout{e: e, chce: nazwa, koniec: make(chan struct{}), gotowe: make(chan struct{}), st: stanWyjscia{Stan: "start"}}
	go s.pracuj()
	return s
}

func (s *nadajnikSpout) ustaw(st stanWyjscia) { s.mu.Lock(); s.st = st; s.mu.Unlock() }
func (s *nadajnikSpout) stan() stanWyjscia    { s.mu.Lock(); defer s.mu.Unlock(); return s.st }
func (s *nadajnikSpout) stop()                { close(s.koniec); <-s.gotowe }

func (s *nadajnikSpout) pracuj() {
	runtime.LockOSThread() // blokady Windows należą do wątku
	defer runtime.UnlockOSThread()
	defer close(s.gotowe)
	for {
		opis := s.otworz()
		if opis == "" {
			opis = s.nadawaj()
		}
		s.zamknij()
		if opis == "" {
			return
		}
		s.ustaw(stanWyjscia{Stan: "blad", Opis: opis})
		select {
		case <-s.koniec:
			return
		case <-time.After(3 * time.Second):
		}
	}
}

func (s *nadajnikSpout) otworz() string {
	if d3d11.Find() != nil {
		return "W tym systemie nie ma DirectX 11."
	}
	karta, nazwaKarty := najlepszaKarta()
	defer karta.puszcz()
	poziom := uint32(0)
	poziomy := [...]uint32{0xb000, 0xa100, 0xa000}
	tworz := func(k *com, rodzaj uintptr) uintptr {
		hr, _, _ := d3d11.Call(uintptr(unsafe.Pointer(k)), rodzaj, 0, 0, uintptr(unsafe.Pointer(&poziomy[0])), uintptr(len(poziomy)), 7,
			uintptr(unsafe.Pointer(&s.urz)), uintptr(unsafe.Pointer(&poziom)), uintptr(unsafe.Pointer(&s.kont)))
		return hr
	}
	hr := uintptr(0x80004005)
	if karta != nil {
		hr = tworz(karta, 0) // D3D_DRIVER_TYPE_UNKNOWN, bo karta jest podana
	}
	if zle(hr) {
		nazwaKarty = ""
		hr = tworz(nil, 1) // domyślna karta
	}
	if zle(hr) || s.urz == nil {
		return fmt.Sprintf("Karta graficzna nie udostępnia DirectX 11 (0x%08x).", uint32(hr))
	}
	// Nazwa na liście nadajników. Zajęta dostaje numer, tak jak w oryginalnym Spout.
	if s.nazwy = nowaMapa("SpoutSenderNames", ileNazwSpout*dlNazwySpout); s.nazwy == nil {
		return "Windows nie pozwolił utworzyć listy nadajników Spout."
	}
	baza := nazwaSpoutu(s.chce)
	pelna := false
	ok := s.nazwy.z(func(b []byte) {
		l := czytajNazwy(b)
		l = slices.DeleteFunc(l, func(n string) bool { return !jestMapa(n) }) // po programach, które zniknęły
		if pelna = (len(l)+1)*dlNazwySpout > len(b); pelna {
			return
		}
		s.nazwa = baza
		for i := 1; jestMapa(s.nazwa); i++ {
			s.nazwa = fmt.Sprintf("%s_%d", baza, i)
		}
		if s.info = nowaMapa(s.nazwa, 280); s.info != nil {
			piszNazwy(b, append(l, s.nazwa))
		}
	})
	if pelna {
		return "Lista nadajników Spout jest pełna. Zamknij inne programy, które używają Spout."
	}
	if !ok || s.info == nil {
		return "Nie udało się dopisać do listy nadajników Spout."
	}
	if s.akt = nowaMapa("ActiveSenderName", dlNazwySpout); s.akt != nil {
		s.akt.z(func(b []byte) { clear(b); copy(b[:len(b)-1], s.nazwa) })
	}
	s.dostep, _, _ = pMutex.Call(0, 0, uintptr(nazwaW(s.nazwa+"_SpoutAccessMutex")))
	s.licznik, _, _ = pSemafor.Call(0, 1, 0x7fffffff, uintptr(nazwaW(s.nazwa+"_Count_Semaphore")))
	s.ustaw(stanWyjscia{Stan: "start", Nazwa: s.nazwa, Opis: nazwaKarty})
	return ""
}

func (s *nadajnikSpout) nadawaj() string {
	spr := time.NewTicker(time.Second)
	defer spr.Stop()
	for {
		if opis := s.wyslij(); opis != "" {
			return opis
		}
		select {
		case <-s.koniec:
			return ""
		case <-s.e.nowa:
		case <-spr.C:
			if hr := s.urz.wolaj(39); zle(hr) { // sterownik karty został zresetowany albo zaktualizowany
				return "Karta graficzna została zresetowana, łączę ponownie."
			}
		}
	}
}

func (s *nadajnikSpout) wyslij() string {
	e := s.e
	e.Lock()
	w, h, p := e.w, e.h, e.zmienione
	if w == 0 || h == 0 {
		e.Unlock()
		return ""
	}
	if w != s.w || h != s.h || len(s.bufor) != len(e.px) {
		p = prost{0, 0, w, h}
	}
	if p.pusty() && s.tekstura != nil {
		e.Unlock()
		return ""
	}
	e.zmienione = prost{}
	if len(s.bufor) != len(e.px) {
		s.bufor = make([]byte, len(e.px))
	}
	przemnoz(s.bufor, e.px, w, p, e.alfa)
	e.Unlock()

	if s.tekstura == nil || w != s.w || h != s.h {
		if opis := s.nowaTekstura(w, h); opis != "" {
			return opis
		}
		p = prost{0, 0, w, h}
	}
	if r, _, _ := pCzekaj.Call(s.dostep, zajetoscSpoutu); r != 0 && r != 0x80 { // odbiorca akurat czyta: wrócimy do tego
		e.Lock()
		e.zmienione = e.zmienione.z(p)
		e.Unlock()
		e.sygnal()
		return ""
	}
	pudlo := &[6]uint32{uint32(p.x0), uint32(p.y0), 0, uint32(p.x1), uint32(p.y1), 1}
	s.kont.wolaj(48, uintptr(unsafe.Pointer(s.tekstura)), 0, uintptr(unsafe.Pointer(pudlo)), uintptr(unsafe.Pointer(&s.bufor[(p.y0*w+p.x0)*4])), uintptr(w*4), 0)
	s.kont.wolaj(111)
	poWyslaniu(s)
	pOddaj.Call(s.dostep)
	if r, _, _ := pCzekaj.Call(s.licznik, 0); r == 0 { // licznik klatek rośnie o 1
		pPodnies.Call(s.licznik, 2, 0)
	}
	return ""
}

func (s *nadajnikSpout) nowaTekstura(w, h int) string {
	s.tekstura.puszcz()
	s.tekstura = nil
	o := &opisTekstury{w: uint32(w), h: uint32(h), poziomy: 1, sztuk: 1, format: formatBGRA, probki: 1, wiazania: 0x28, inne: 2}
	if hr := s.urz.wolaj(5, uintptr(unsafe.Pointer(o)), 0, uintptr(unsafe.Pointer(&s.tekstura))); zle(hr) || s.tekstura == nil {
		return fmt.Sprintf("Karta graficzna nie przyjęła ekranu %d × %d (0x%08x).", w, h, uint32(hr))
	}
	var zasob *com
	if hr := s.tekstura.wolaj(0, uintptr(unsafe.Pointer(idZasobu)), uintptr(unsafe.Pointer(&zasob))); zle(hr) || zasob == nil {
		return "Karta graficzna nie pozwala udostępnić obrazu innym programom."
	}
	uchwyt := uintptr(0)
	hr := zasob.wolaj(8, uintptr(unsafe.Pointer(&uchwyt)))
	zasob.puszcz()
	if (zle(hr) || uchwyt == 0) && !probaSpoutu(s, &uchwyt) {
		return fmt.Sprintf("Karta graficzna nie pozwala udostępnić obrazu innym programom (0x%08x).", uint32(hr))
	}
	s.w, s.h = w, h
	ok := s.info.z(func(b []byte) { // SharedTextureInfo
		clear(b)
		for i, v := range []uint32{uint32(uchwyt), uint32(w), uint32(h), formatBGRA, 0} {
			binary.LittleEndian.PutUint32(b[i*4:], v)
		}
		exe, _ := os.Executable()
		copy(b[20:275], exe)
		binary.LittleEndian.PutUint32(b[276:], 0x40000000) // tekstura na karcie graficznej, bez kopii w pamięci
	})
	if !ok {
		return "Nie udało się opisać nadajnika Spout."
	}
	st := s.stan()
	st.Stan = "dziala"
	s.ustaw(st)
	return ""
}

func (s *nadajnikSpout) zamknij() {
	if s.nazwy != nil && s.info != nil {
		s.nazwy.z(func(b []byte) {
			l := slices.DeleteFunc(czytajNazwy(b), func(n string) bool { return n == s.nazwa })
			piszNazwy(b, l)
			if s.akt != nil && len(l) > 0 {
				s.akt.z(func(b []byte) {
					if n, _, _ := strings.Cut(string(b), "\x00"); n == s.nazwa {
						clear(b)
						copy(b[:len(b)-1], l[0])
					}
				})
			}
		})
	}
	s.info.zamknij()
	s.akt.zamknij()
	s.nazwy.zamknij()
	for _, u := range []uintptr{s.dostep, s.licznik} {
		if u != 0 {
			_ = syscall.CloseHandle(syscall.Handle(u))
		}
	}
	s.tekstura.puszcz()
	if s.kont != nil {
		s.kont.wolaj(111)
	}
	s.kont.puszcz()
	s.urz.puszcz()
	s.info, s.akt, s.nazwy, s.dostep, s.licznik, s.tekstura, s.kont, s.urz, s.w, s.h = nil, nil, nil, 0, 0, nil, nil, nil, 0, 0
}
