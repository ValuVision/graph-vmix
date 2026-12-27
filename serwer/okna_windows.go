package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"unsafe"
)

func przegladarka() string {
	for _, k := range []string{`Google\Chrome\Application\chrome.exe`, `Microsoft\Edge\Application\msedge.exe`} {
		for _, d := range []string{"ProgramFiles", "ProgramFiles(x86)", "LocalAppData"} {
			if b := os.Getenv(d); b != "" {
				p := filepath.Join(b, k)
				if s, err := os.Stat(p); err == nil && !s.IsDir() {
					return p
				}
			}
		}
	}
	return ""
}

func otworzDomyslna(adres string) {
	_ = exec.Command("rundll32", "url.dll,FileProtocolHandler", adres).Start()
}

func komunikat(s string) { okienko(s, 0x30) }

// Tak albo Nie, na wierzchu. Zamknięcie okna to „Nie”.
func pytanie(s string) bool { return okienko(s, 0x4|0x20|0x10000|0x40000) == 6 }

func okienko(s string, rodzaj uintptr) uintptr {
	t, _ := syscall.UTF16PtrFromString(s)
	n, _ := syscall.UTF16PtrFromString(nazwa)
	r, _, _ := syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(t)), uintptr(unsafe.Pointer(n)), rodzaj)
	return r
}

func bezOkna(c *exec.Cmd) { c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true} }
