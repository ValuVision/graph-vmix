; Instalator programu LowerBird (do wersji 1.8 „Grafika vMix”). Budowa: ISCC /DZrodlo="<folder programu>" /DWyjscie="<folder>" ["/Spodpis=<polecenie> $f"] /DPodpis instalator\grafika.iss
; Bez praw administratora: program zapisuje dane obok siebie i sam się aktualizuje, więc jego folder musi być zapisywalny.
#define Exe "LowerBird.exe"
#define StaryExe "Grafika vMix.exe"
#define Wersja GetVersionNumbersString(AddBackslash(Zrodlo) + Exe)
#define Numer Copy(Wersja, 1, RPos(".", Wersja) - 1)

[Setup]
AppId={{7C1B6E52-3A0D-4C58-9E0B-5D2F6A81C9B4}
AppName=LowerBird
AppVersion={#Numer}
AppVerName=LowerBird {#Numer}
AppPublisher=ValuVision
VersionInfoVersion={#Wersja}
DefaultDirName={localappdata}\Programs\LowerBird
DisableProgramGroupPage=yes
DisableDirPage=auto
PrivilegesRequired=lowest
MinVersion=10.0
ArchitecturesAllowed=x64
CloseApplications=no
SetupIconFile=..\ikona.ico
WizardImageFile=bok.bmp
WizardSmallImageFile=rog.bmp
UninstallDisplayIcon={app}\{#Exe}
UninstallDisplayName=LowerBird
OutputDir={#Wyjscie}
OutputBaseFilename=LowerBird-{#Numer}-instalator
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
#ifdef Podpis
SignTool=podpis
SignedUninstaller=yes
#endif

[Languages]
Name: "pl"; MessagesFile: "compiler:Languages\Polish.isl"

[Tasks]
Name: "pulpit"; Description: "{cm:CreateDesktopIcon}"

[Files]
Source: "{#Zrodlo}\*"; Excludes: "\dane"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs

; Instalacja w miejscu starszej wersji: stary plik i jego skróty znikają, folder „dane” zostaje.
; Plik programu na końcu, bo po nim poznajemy, że skróty należą do tej instalacji.
[InstallDelete]
Type: files; Name: "{userprograms}\Grafika vMix.lnk"; Check: StaraTutaj
Type: files; Name: "{userdesktop}\Grafika vMix.lnk"; Check: StaraTutaj
Type: files; Name: "{app}\{#StaryExe}"

[Icons]
Name: "{userprograms}\LowerBird"; Filename: "{app}\{#Exe}"
Name: "{userdesktop}\LowerBird"; Filename: "{app}\{#Exe}"; Tasks: pulpit

[Run]
Filename: "{app}\{#Exe}"; Description: "{cm:LaunchProgram,LowerBird}"; Flags: nowait postinstall skipifsilent

[Code]
function StaraTutaj(): Boolean;
begin
  Result := FileExists(ExpandConstant('{app}\{#StaryExe}'));
end;

{ Po automatycznej aktualizacji nowa wersja może mieć jeszcze starą nazwę pliku }
function Nowsza(Plik: String): Boolean;
var
  Jest, Nowa: Int64;
begin
  Result := GetPackedVersion(ExpandConstant('{app}\') + Plik, Jest) and StrToVersion('{#Wersja}', Nowa) and (ComparePackedVersion(Jest, Nowa) > 0);
end;

function Adres(): String;
begin
  Result := GetEnv('GRAFIKA_PORT');
  if Result = '' then Result := '8790';
  Result := 'http://127.0.0.1:' + Result;
end;

function Zapytaj(Metoda, Sciezka: String; var Odpowiedz: String): Boolean;
var
  H: Variant;
begin
  Result := False;
  Odpowiedz := '';
  try
    H := CreateOleObject('WinHttp.WinHttpRequest.5.1');
    H.SetProxy(1);
    H.SetTimeouts(2000, 2000, 5000, 5000);
    H.Open(Metoda, Adres() + Sciezka, False);
    if Metoda = 'POST' then H.SetRequestHeader('Origin', Adres());
    H.Send('');
    Result := (H.Status >= 200) and (H.Status < 300);
    if Result and (Sciezka = '/zyje') then
      Result := H.GetResponseHeader('X-Program') = 'Grafika vMix'
    else if Result then
      Odpowiedz := H.ResponseText;
  except
    Result := False;
  end;
end;

function Dziala(): Boolean;
var
  S: String;
begin
  Result := Zapytaj('GET', '/zyje', S);
end;

{ Ostatnie wystąpienie pola: wcześniej w odpowiedzi stoi agenda, a w niej może być wszystko }
function Pole(S, Nazwa: String): String;
var
  I: Integer;
begin
  Result := '';
  Nazwa := '"' + Nazwa + '":"';
  I := Pos(Nazwa, S);
  while I > 0 do begin
    Delete(S, 1, I + Length(Nazwa) - 1);
    I := Pos(Nazwa, S);
    Result := S;
  end;
  Result := Copy(Result, 1, Pos('"', Result) - 1);
  StringChangeEx(Result, '\\', '\', True);
  StringChangeEx(Result, '\u0026', '&', True);
end;

{ Folder z danymi działającego programu albo pusty tekst }
function DaneDzialajacego(): String;
var
  S: String;
begin
  Result := '';
  if Zapytaj('GET', '/start', S) then Result := Pole(S, 'folder');
  if (Result <> '') and not DirExists(Result) then Result := '';
end;

function Zamknij(): Boolean;
var
  S: String;
  I: Integer;
begin
  Zapytaj('POST', '/koniec', S);
  for I := 1 to 40 do begin
    Sleep(500);
    if not Dziala() then begin
      Sleep(1500); { Windows zwalnia plik programu chwilę po zamknięciu }
      Result := True;
      Exit;
    end;
  end;
  Result := False;
end;

function KopiujPlik(Z, Cel, Nazwa: String): Boolean;
begin
  Result := not FileExists(Z + '\' + Nazwa) or FileCopy(Z + '\' + Nazwa, Cel + '\' + Nazwa, False);
end;

{ dane.json na końcu: dopiero z nim folder liczy się jako pełny, więc przerwane kopiowanie można powtórzyć }
function KopiujDane(Z, Cel: String): Boolean;
var
  F: TFindRec;
begin
  Result := ForceDirectories(Cel + '\logotypy');
  if Result and FindFirst(Z + '\logotypy\*', F) then
  try
    repeat
      if F.Attributes and FILE_ATTRIBUTE_DIRECTORY = 0 then
        Result := KopiujPlik(Z, Cel, 'logotypy\' + F.Name);
    until not Result or not FindNext(F);
  finally
    FindClose(F);
  end;
  Result := Result and KopiujPlik(Z, Cel, 'aktualizacje.json') and KopiujPlik(Z, Cel, 'stan.json') and KopiujPlik(Z, Cel, 'dane.json');
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Cel, Z, S: String;
  Kopiuj: Boolean;
begin
  Result := '';
  Cel := ExpandConstant('{app}\dane');
  if Nowsza('{#Exe}') or Nowsza('{#StaryExe}') then begin
    Result := 'Masz już zainstalowaną nowszą wersję programu, więc nic nie zmieniam.';
    Exit;
  end;
  if not Dziala() then Exit;
  Z := DaneDzialajacego();
  Kopiuj := (Z <> '') and (CompareText(Z, Cel) <> 0) and not FileExists(Cel + '\dane.json') and not FileExists(Cel + '\dane.kopia.json');
  S := 'Program LowerBird (dawniej Grafika vMix) jest teraz uruchomiony. Żeby kontynuować, muszę go zamknąć.' + #13#10#13#10;
  if Kopiuj then S := S + 'Agenda, logotypy i ustawienia przejdą do zainstalowanej wersji. W starym folderze też zostaną.' + #13#10#13#10;
  S := S + 'Grafika zniknie z vMix i diody, dopóki program nie ruszy ponownie. Nie rób tego w trakcie transmisji.' + #13#10#13#10 + 'Zamknąć program i instalować?';
  if SuppressibleMsgBox(S, mbConfirmation, MB_YESNO, IDNO) <> IDYES then begin
    Result := 'Program działa dalej. Uruchom instalację ponownie, gdy będzie można go zamknąć.';
    Exit;
  end;
  { Przed zamknięciem: gdy się nie uda, program działa dalej }
  if Kopiuj and not KopiujDane(Z, Cel) then begin
    Result := 'Nie udało się skopiować danych z folderu ' + Z + '. Program działa dalej, nic nie zostało zainstalowane.';
    Exit;
  end;
  if not Zamknij() then begin
    Result := 'Program nie zamknął się na czas. Zamknij go w panelu (Ustawienia > Zamknij program) i uruchom instalację ponownie.';
    Exit;
  end;
  if Kopiuj then begin { program zapisuje stan także przy zamykaniu }
    KopiujPlik(Z, Cel, 'stan.json');
    KopiujPlik(Z, Cel, 'dane.json');
  end;
end;

function InitializeUninstall(): Boolean;
begin
  Result := True;
  if Dziala() and (CompareText(DaneDzialajacego(), ExpandConstant('{app}\dane')) = 0) then begin
    Result := SuppressibleMsgBox('LowerBird jest uruchomiony. Zamknąć go i odinstalować?' + #13#10#13#10 + 'Grafika zniknie z vMix i diody.', mbConfirmation, MB_YESNO, IDNO) = IDYES;
    if Result then Result := Zamknij();
  end;
end;

procedure CurUninstallStepChanged(Krok: TUninstallStep);
begin
  if (Krok = usPostUninstall) and DirExists(ExpandConstant('{app}\dane')) then
    SuppressibleMsgBox('Agenda, logotypy i ustawienia zostały w folderze:' + #13#10 + ExpandConstant('{app}\dane') + #13#10#13#10 + 'Przydadzą się, gdy zainstalujesz program ponownie. Jeśli ich nie potrzebujesz, usuń ten folder.', mbInformation, MB_OK, IDOK);
end;
