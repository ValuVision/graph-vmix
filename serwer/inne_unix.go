//go:build !windows

package main

import (
	"fmt"
	"os"
	"os/exec"
)

func przegladarka() string {
	for _, p := range []string{"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/usr/bin/google-chrome"} {
		if _, err := os.Stat(p); err == nil {
			return p
		}
	}
	return ""
}

func otworzDomyslna(adres string) { _ = exec.Command("open", adres).Start() }
func komunikat(s string)          { fmt.Fprintln(os.Stderr, s) }
func pytanie(string) bool         { return false }
func bezOkna(*exec.Cmd)           {}
