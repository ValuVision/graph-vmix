//go:build !windows

package main

type nadajnikSpout struct{ chce string }

func nowySpout(_ *ekran, nazwa string) *nadajnikSpout { return &nadajnikSpout{nazwa} }
func (s *nadajnikSpout) stan() stanWyjscia {
	return stanWyjscia{Stan: "blad", Opis: "Spout działa tylko w Windows."}
}
func (s *nadajnikSpout) stop() {}
