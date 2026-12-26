# Grafika vMix

Grafiki na wizję dla Leaders Forum: logo, belka, partner sesji, tytuł, lista panelistów, partnerzy wydarzenia i plansza na przerwę. Program działa lokalnie w Windows i steruje nim panel, Stream Deck + XL albo Bitfocus Companion. Obraz trafia do vMix (Web Browser albo NDI) i na diodę (NDI, Spout, okno na monitorze).

## Pobranie

Najnowszy ZIP jest w zakładce [Releases](https://github.com/ValuVision/graph-vmix/releases/latest). Rozpakuj go i uruchom `Program/Grafika vMix.exe`. Instrukcja jest obok, w pliku `CZYTAJ NAJPIERW.txt`.

## Aktualizacje

Od wersji 1.6 program sam sprawdza `wydanie/wersja.json` w gałęzi `main`, pobiera nową wersję i sprawdza sumy SHA-256. Instaluje ją dopiero po kliknięciu w panelu. Poprzednia wersja zostaje w folderze `dane` i można do niej wrócić w Ustawieniach.

Repozytorium musi być publiczne. Prywatnego program nie odczyta.

## Foldery

| Folder | Co zawiera |
| --- | --- |
| `src` | panel, grafiki, Stream Deck, odczyt agendy (Preact) |
| `serwer` | program dla Windows (Go): serwer lokalny, NDI, Spout, aktualizacje |
| `companion-module` | moduł i gotowa strona dla Bitfocus Companion |
| `instrukcja` | teksty instrukcji dołączane do programu |
| `wydanie` | pliki bieżącej wersji, z których program się aktualizuje |

## Nowe wydanie

Potrzebne: Node.js 22, Go 1.24 lub nowsze, `zip`.

1. Zmień numer wersji w `serwer/main.go`, `package.json` i `exe.mjs`.
2. Przy pierwszym budowaniu: `npm ci` tutaj i w `companion-module`.
3. `node wydaj.mjs "Co się zmieniło" "Co jeszcze"`
4. Zapisz zmiany i wypchnij najpierw tag, potem gałąź:

```sh
git add -A && git commit -m "Wersja 1.6.1" && git tag v1.6.1
git push origin v1.6.1 && git push origin main
```

5. Dodaj `budowa/Grafika-vMix.zip` do wydania w zakładce Releases.

Tag musi być pierwszy, bo programy pobierają pliki spod adresu z numerem wersji.
