package main

import (
	"errors"
	"os"
	"os/exec"
	"path/filepath"
)

func asErr[T error](err error, cel *T) bool { return errors.As(err, cel) }

// Osobne okno z własnym profilem: te przełączniki pilnują, żeby panel nie zwalniał, gdy zasłoni go vMix.
func otworz(adres string) {
	p := przegladarka()
	if p == "" {
		otworzDomyslna(adres)
		return
	}
	k, err := os.UserCacheDir()
	if err != nil {
		k = dane
	}
	c := exec.Command(p, "--app="+adres, "--user-data-dir="+filepath.Join(k, "GrafikaVMix", "okno"), "--no-first-run", "--no-default-browser-check", "--disable-search-engine-choice-screen",
		"--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--window-size=1500,1000")
	if c.Start() != nil {
		otworzDomyslna(adres)
		return
	}
	go func() { _ = c.Wait() }()
}
