package main

import (
	"math/rand"
	"testing"
)

func TestPrzemnoz(t *testing.T) {
	for a := 0; a < 256; a++ {
		for c := 0; c < 256; c++ {
			o := make([]byte, 4)
			przemnoz(o, []byte{byte(c), byte(255 - c), byte(c), byte(a)}, 1, prost{0, 0, 1, 1}, true)
			w := func(x int) byte { return byte((x*a*2 + 255) / 510) }
			if o[0] != w(c) || o[1] != w(255-c) || o[2] != w(c) || o[3] != byte(a) {
				t.Fatal(a, c, o)
			}
		}
	}
}

func TestRozpakujZle(t *testing.T) { // popsane dane nie mogą wywrócić programu
	px := make([]byte, 64*32*4)
	for i := 0; i < 200000; i++ {
		l := make([]uint32, rand.Intn(12))
		for j := range l {
			l[j] = uint32(rand.Intn(80)) | uint32(rand.Intn(2))<<31
		}
		x, y := rand.Intn(64), rand.Intn(32)
		rozpakuj(px, 64, x, y, 1+rand.Intn(64-x), 1+rand.Intn(32-y), l)
	}
}

func BenchmarkRozpakuj(b *testing.B) {
	px := make([]byte, 2304*1024*4)
	for i := 0; i < b.N; i++ {
		rozpakuj(px, 2304, 0, 0, 2304, 1024, []uint32{0x80000000 | 2304*1024, 0xffffffff})
	}
}
