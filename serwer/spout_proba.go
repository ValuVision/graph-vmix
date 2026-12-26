//go:build windows && !proba

package main

func probaSpoutu(*nadajnikSpout, *uintptr) bool { return false }
func poWyslaniu(*nadajnikSpout)                 {}
