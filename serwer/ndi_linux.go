//go:build linux && cgo

package main

// Wersja do testów na Linuksie: ta sama biblioteka NDI, ładowana przez dlopen.

/*
#cgo LDFLAGS: -ldl
#include <dlfcn.h>
#include <stdint.h>
#include <stdlib.h>
static uintptr_t otworz(const char* p) { return (uintptr_t)dlopen(p, RTLD_NOW); }
static uintptr_t znajdz(uintptr_t h, const char* n) { return (uintptr_t)dlsym((void*)h, n); }
static uintptr_t wolaj(uintptr_t f, uintptr_t a, uintptr_t b) { return ((uintptr_t(*)(uintptr_t, uintptr_t))f)(a, b); }
*/
import "C"

import (
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"unsafe"
)

func szukajNDI() []string {
	if p := os.Getenv("GRAFIKA_NDI"); p != "" {
		return []string{p}
	}
	var l []string
	for _, d := range katalogiNDI() {
		l = append(l, filepath.Join(d, "libndi.so.6"))
	}
	return l
}

func ladujNDI(plik string, nazwy ...string) ([]uintptr, error) {
	p := C.CString(plik)
	defer C.free(unsafe.Pointer(p))
	h := C.otworz(p)
	if h == 0 {
		return nil, errors.New(C.GoString(C.dlerror()))
	}
	var o []uintptr
	for _, n := range nazwy {
		s := C.CString(n)
		f := uintptr(C.znajdz(h, s))
		C.free(unsafe.Pointer(s))
		if f == 0 {
			return nil, errors.New("brak funkcji " + n)
		}
		o = append(o, f)
	}
	return o, nil
}

//go:uintptrescapes
func wolaj(f uintptr, a ...uintptr) uintptr {
	a = append(a, 0, 0)
	return uintptr(C.wolaj(C.uintptr_t(f), C.uintptr_t(a[0]), C.uintptr_t(a[1])))
}

func razem(c *exec.Cmd) { _ = syscall.Kill(c.Process.Pid, 0) }
