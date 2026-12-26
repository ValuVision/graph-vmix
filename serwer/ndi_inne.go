//go:build !windows && !(linux && cgo)

package main

import (
	"errors"
	"os/exec"
)

func szukajNDI() []string { return nil }
func ladujNDI(string, ...string) ([]uintptr, error) {
	return nil, errors.New("NDI działa tylko w Windows")
}
func wolaj(uintptr, ...uintptr) uintptr { return 0 }
func razem(*exec.Cmd)                   {}
