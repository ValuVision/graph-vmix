package main

import (
	"os/exec"
	"path/filepath"
	"syscall"
	"unsafe"
)

const plikNDI = "Processing.NDI.Lib.x64.dll"

var kernel = syscall.NewLazyDLL("kernel32.dll")

// Najpierw oficjalny NDI Runtime albo NDI Tools, potem kopia w folderze vMix na dowolnym dysku.
func szukajNDI() []string {
	var l []string
	for _, d := range katalogiNDI() {
		l = append(l, filepath.Join(d, plikNDI))
	}
	typ := kernel.NewProc("GetDriveTypeW")
	for c := 'A'; c <= 'Z'; c++ {
		dysk := string(c) + `:\`
		s, _ := syscall.UTF16PtrFromString(dysk)
		if t, _, _ := typ.Call(uintptr(unsafe.Pointer(s))); t != 3 { // tylko dyski w komputerze
			continue
		}
		for _, k := range []string{`Program Files (x86)\vMix`, `Program Files\vMix`, `vMix`, `Programy\vMix`} {
			l = append(l, filepath.Join(dysk, k, plikNDI))
			m, _ := filepath.Glob(filepath.Join(dysk, k, "*", plikNDI))
			l = append(l, m...)
		}
	}
	return l
}

func ladujNDI(plik string, nazwy ...string) ([]uintptr, error) {
	d, err := syscall.LoadDLL(plik)
	if err != nil {
		return nil, err
	}
	var o []uintptr
	for _, n := range nazwy {
		p, err := d.FindProc(n)
		if err != nil {
			return nil, err
		}
		o = append(o, p.Addr())
	}
	return o, nil
}

//go:uintptrescapes
func wolaj(f uintptr, a ...uintptr) uintptr {
	r, _, _ := syscall.SyscallN(f, a...)
	return r
}

/* ---------- przeglądarka zamyka się razem z programem ---------- */

type limitZadania struct { // JOBOBJECT_EXTENDED_LIMIT_INFORMATION
	czasP, czasZ   int64
	flagi          uint32
	_              uint32
	minWS, maxWS   uintptr
	procesy        uint32
	_              uint32
	rdzenie        uintptr
	priorytet, sch uint32
	io             [6]uint64
	pam            [4]uintptr
}

var zadanie uintptr

func razem(c *exec.Cmd) {
	if zadanie == 0 {
		z, _, _ := kernel.NewProc("CreateJobObjectW").Call(0, 0)
		if z == 0 {
			return
		}
		l := &limitZadania{flagi: 0x2000} // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
		_, _, _ = kernel.NewProc("SetInformationJobObject").Call(z, 9, uintptr(unsafe.Pointer(l)), unsafe.Sizeof(*l))
		zadanie = z
	}
	h, err := syscall.OpenProcess(0x0101, false, uint32(c.Process.Pid)) // PROCESS_SET_QUOTA | PROCESS_TERMINATE
	if err != nil {
		return
	}
	defer syscall.CloseHandle(h)
	_, _, _ = kernel.NewProc("AssignProcessToJobObject").Call(zadanie, uintptr(h))
}
