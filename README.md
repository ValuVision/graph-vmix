# LowerBird

Do wersji 1.8 program nazywał się „Grafika vMix”. Źródła NDI i Spout, moduł Companion i adresy w vMix mają dalej starą nazwę, żeby gotowe ustawienia działały bez zmian.

Grafiki na wizję dla Leaders Forum: logo, belka, partner sesji, tytuł, lista panelistów, partnerzy wydarzenia i plansza na przerwę. Do wyboru jest 14 szablonów. Program działa lokalnie w Windows i steruje nim panel, Stream Deck + XL albo Bitfocus Companion. Obraz trafia do vMix (Web Browser albo NDI) i na diodę (NDI, Spout, okno na monitorze).

## Pobranie

Najnowsza wersja: plik ZIP w folderze [pobierz](pobierz). Rozpakuj go i uruchom program z folderu `Program`. Instrukcja jest obok, w pliku `CZYTAJ NAJPIERW.txt`.

## Bitfocus Companion i Stream Deck + XL

Najnowsze ustawienia są w folderze [Companion 1.2.0](Companion%201.2.0): moduł, gotowa strona, obrazek z układem klawiszy i instrukcja (`CZYTAJ - COMPANION.txt`). Kolumny 8 i 9 są na niej puste, na klawisze innych programów. Użyj tych plików zamiast starszych z `wydanie` i z ZIP-a: tam do następnego wydania jest jeszcze moduł 1.1.0 i strona na 9 kolumn.

## Aktualizacje

Od wersji 1.6 program sam sprawdza `wydanie/wersja.json` w gałęzi `main`, pobiera nową wersję i sprawdza sumy SHA-256. Instaluje ją dopiero po kliknięciu w panelu. Poprzednia wersja zostaje w folderze `dane` i można do niej wrócić w Ustawieniach.

Repozytorium musi być publiczne. Prywatnego program nie odczyta.

## Foldery

| Folder | Co zawiera |
| --- | --- |
| `src` | panel, grafiki, Stream Deck, odczyt agendy (Preact) |
| `serwer` | program dla Windows (Go): serwer lokalny, NDI, Spout, aktualizacje |
| `companion-module` | moduł i gotowa strona dla Bitfocus Companion |
| `Companion 1.2.0` | gotowe pliki do wgrania w Companion |
| `instrukcja` | teksty instrukcji dołączane do programu |
| `wydanie` | pliki bieżącej wersji, z których program się aktualizuje |
| `pobierz` | ta sama wersja w jednym pliku ZIP |

## Nowe wydanie

Potrzebne: Node.js 22, Go 1.24 lub nowsze, `zip`.

1. Zmień numer wersji w `serwer/main.go`, `package.json` i `exe.mjs`.
2. Przy pierwszym budowaniu: `npm ci` tutaj i w `companion-module`.
3. `node wydaj.mjs "Co się zmieniło" "Co jeszcze"`
4. `git push origin main`

`wydaj.mjs` buduje program i robi dwa commity: najpierw pliki, potem `wydanie/wersja.json` z adresami przypiętymi do pierwszego commita. Dlatego wypychaj oba naraz i nie zmieniaj później historii gałęzi. Programy zobaczą nową wersję po kilku minutach.
