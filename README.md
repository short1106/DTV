# Dulidan TV

Ein IPTV-Player für deine eigenen M3U-Playlists. Läuft komplett im Browser,
lässt sich als App aufs Handy installieren (PWA) und als sideloadbare APK auf
einen Amazon Fire TV Stick bringen. Kein Backend, keine Konten-Pflicht, keine
bezahlten APIs – alles passiert auf deinem Gerät.

## Funktionen

- **M3U-Playlists** laden – per URL oder lokaler `.m3u`-Datei. Robuster Parser
  für `#EXTINF` mit `tvg-id`, `tvg-logo`, `group-title`, `tvg-chno`,
  `tvg-country`, inklusive BOM/CRLF, kaputten Zeilen, relativen Adressen und
  `[NO PUBLIC STREAM]`-Platzhaltern.
- **Deduplizierung** über normalisierten Namen + URL-Hash.
- **Badges** für Abo (Ⓢ), Geoblocking (Ⓖ), YouTube (Ⓨ) und Twitch (Ⓣ).
- **Player** für HLS (hls.js), DASH (dash.js) und direkte Dateien (`<video>`).
  YouTube/Twitch/Dailymotion-Seiten landen im Embed-Player statt im Stream-Player.
- **Sender-Browser** mit Gruppen, virtualisierter Liste (zehntausende Sender
  flüssig), Suche mit Umlaut- und Akzent-Normalisierung und Treffer-Hervorhebung.
- **Fernsehwand**: Favoriten stehen als kleine Röhrenfernseher nebeneinander.
  Logos kommen aus der Playlist. Fehlt eines oder lädt es nicht, hilft eine
  mitgelieferte Datenbank (Quelle: iptv-org, auffrischen mit
  `node scripts/senderlogos.mjs`), erst danach ein gezeichnetes Bild.
- **Startseite mit Livebild**: der gewählte Sender läuft stumm im großen
  Fernseher (abschaltbar), darunter Reihen nach laufendem Programm und Themen.
- **Umschalten im Player** über das Senderrad, auf dem Handy über eine
  Wählscheibe, dazu Kanal- und Bild-auf/ab-Tasten.
- **Favoriten & Verlauf**, die einen Neustart überleben (IndexedDB).
- **Programmführer (EPG)** aus einer XMLTV-Datei (`.xml` oder `.xml.gz`),
  als Übersicht der nächsten zwei Stunden (Handy: eine Stunde).
- **Fehlerbehandlung** pro Sender: Netzwerk, CORS, 403/404, Timeout, fehlender
  Codec – jeweils mit verständlichem Text und „Über Proxy erneut versuchen“.
- **Health-Check**, der tote Sender im Hintergrund erkennt und ausblendet.
- **TV-Modus** für Fire TV: komplette D-Pad-Navigation, große Schrift, dicke
  Fokusrahmen, Overscan-Ränder.
- **PWA**: installierbar, App-Shell offline verfügbar.
- **Auto-Update**: die App sucht selbst nach neuen Versionen. Im Browser/als PWA
  ohne Neuinstallation, auf dem Fire TV per Ein-Klick-Bestätigung – Favoriten und
  Einstellungen bleiben erhalten.
- **Dulidan-Konto** (freiwillig): dasselbe Konto wie in anderen Dulidan-Apps.
  Favoriten, Verlauf und Quellen werden Ende-zu-Ende verschlüsselt zwischen deinen
  Geräten abgeglichen. Mit Freundesliste und Online-Status.
- **Eigener Xtream-Zugang**: Host/Benutzer/Passwort deines eigenen Abos eingeben,
  die App baut daraus eine Quelle und zeigt die Restlaufzeit. Abgelaufene Zugänge
  schalten sich automatisch ab.
- **VOD-Bibliothek** (Filme & Serien): virtualisiertes Poster-Raster mit Genre-
  Filter, Sortierung, entprellter Suche und einer „Weiterschauen"-Reihe. Quellen:
  Xtream-VOD (Filme & Serien mit Staffeln/Folgen, automatische nächste Folge),
  Internet Archive (gemeinfreie Filme) und öffentlich-rechtliche Mediatheken
  (MediathekViewWeb). Dazu Deep-Link-Verweise auf Pluto TV, Joyn, Netzkino und
  RTL+ („öffnet extern"). Der Player merkt sich die Position (alle 10 s) und fragt
  beim nächsten Mal, ob du weiterschauen willst. Optional reichert ein
  **TMDB-Schlüssel** Poster, Beschreibung und Genre an (ohne Schlüssel bleibt
  alles beim Stand der Quelle). Komplett per D-Pad bedienbar.

## Entwicklung

```bash
npm install
npm run dev        # Entwicklungsserver (http://localhost:5173)
npm run build      # Produktionsbuild nach dist/
npm run preview    # gebauten Stand lokal ansehen
npm run typecheck  # TypeScript prüfen
npm run lint       # ESLint
npm run test       # Vitest (Parser, Dedup, URL/Xtream, Suche, Abgleich, EPG …)
```

Der Build in `dist/` ist rein statisch und lässt sich ohne Anpassung auf
**Netlify**, **Vercel** oder **Cloudflare Pages** ablegen (Build-Befehl
`npm run build`, Ausgabeverzeichnis `dist`).

### TV-Modus testen

Im Browser `?tv=1` an die Adresse hängen (z. B. `http://localhost:5173/?tv=1`)
oder in den Einstellungen „TV-Modus → An“ wählen. Ohne Maus/Touch erkennt die App
den TV-Modus automatisch.

## Stream-Proxy (Cloudflare Worker)

Die meisten freien Listen (GitHub Pages, `raw.githubusercontent.com`) liefern
passende CORS-Header und laufen direkt. Blockt ein Sender aber fremde Seiten
(CORS), prüft er `Referer`/`User-Agent`, sperrt per Geoblocking oder liefert nur
HTTP auf einer HTTPS-Seite, hilft ein eigener **Stream-Proxy**. Dulidan TV bringt
dafür einen schlanken Cloudflare Worker im Ordner [`worker/`](worker/) mit.

Was der Worker macht:

- Ein Endpunkt `GET /p?u=<base64url der Zieladresse>`. Er setzt `Referer` und
  `Origin` auf den Ursprung des Ziels, sendet einen gängigen Player-`User-Agent`,
  reicht `Range` durch und antwortet mit `Accept-Ranges` – so bleiben Spulen und
  Qualitätswechsel erhalten.
- **Playlist-Rewrite:** Bei HLS-Manifesten (`.m3u8`) werden alle Segmente,
  `EXT-X-KEY`-Schlüssel, `EXT-X-MAP` und die Varianten einer Master-Playlist
  absolut aufgelöst und wieder über `/p?u=` geleitet. Reine Senderlisten bleiben
  unangetastet. 302-Weiterleitungen folgt der Worker selbst.
- CORS `*` auf allen Antworten, `OPTIONS`-Preflight, `HEAD` für Health-Checks.
- Caching: Segmente 30 Tage, Playlists 10 Sekunden.
- **Keine Secrets, keine Logs personenbezogener Daten – der Proxy speichert nichts.**

### Deployen

```bash
cd worker
npm install
npx wrangler login      # einmalig, öffnet den Browser
npm run deploy          # = wrangler deploy
```

Danach nennt Wrangler die Adresse, z. B.
`https://dulidan-tv-proxy.deinname.workers.dev`. Diese Adresse in der App unter
**Einstellungen → Stream-Proxy** eintragen; beim Speichern wird die Verbindung
automatisch getestet.

Der **kostenlose Cloudflare-Tarif** reicht für den Privatgebrauch locker:
**100.000 Anfragen pro Tag** sind inklusive. Jedes Segment eines laufenden
Streams ist eine Anfrage – für einen Haushalt genügt das, für viele parallele
Nutzer oder Dauerstreaming lohnt sich irgendwann ein eigener kleiner **VPS**
(z. B. mit einem schlanken Node-/Caddy-Proxy), der keine Anfragegrenze hat.

### Server-Übersetzung (für Fire TV)

Spracherkennung und Bild-OCR laufen im Browser und sind für den **Fire-TV-Stick**
zu schwer. Damit auch dort **gesprochene Sprache** übersetzt wird, erledigt der
Worker das per **Cloudflare Workers AI**: Der Stick schickt den Ton an
`POST /uebersetze`, der Worker erkennt ihn (Whisper) und übersetzt ihn (m2m100)
und gibt die fertige Untertitelzeile zurück – **keine Last auf dem Gerät, kein
Tonaussetzer**. Dafür ist in [`worker/wrangler.toml`](worker/wrangler.toml) die
`[ai]`-Anbindung eingetragen; einmal **neu ausrollen**:

```
cd worker
npx wrangler deploy
```

Voraussetzung ist nur, dass unter **Einstellungen → Stream-Proxy** die
Worker-Adresse eingetragen ist (dieselbe wie für den Proxy). Workers AI läuft im
**kostenlosen Tageskontingent**; bei Dauernutzung kann es aufgebraucht werden.
Auf PC/Handy bleibt die Erkennung weiter lokal (kostenlos, ohne Kontingent).

### Automatischer Rückfall

Auch ohne eingeschalteten Schalter springt der Proxy automatisch ein: Scheitert
ein Sender direkt an CORS, `403`, blockiertem `Referer`/`User-Agent`, Geoblocking
oder Mixed-Content, versucht die App denselben Stream **einmalig ohne Dialog**
über den Proxy. Ist gar kein Proxy eingetragen, bleibt es beim direkten Versuch.

In der Fire-TV-APK gibt es keine CORS-Sperre – dort wird, wenn möglich, direkt
geladen.

## VOD-Bibliothek einrichten

Die **Bibliothek** sammelt Filme und Serien aus mehreren Quellen in einem
Poster-Raster. Die Quellen stellst du unter **Einstellungen → Bibliothek** ein:

- **Xtream-VOD** erscheint automatisch, sobald ein eigener Xtream-Zugang aktiv
  ist (Quellen → Xtream). Filme und Serien (mit Staffeln/Folgen) kommen direkt
  vom Anbieter; die nächste Folge startet automatisch.
- **Internet Archive** (Schalter): gemeinfreie Filme. Die abspielbare MP4-Datei
  wird erst beim Start aufgelöst.
- **Mediatheken** (Schalter): Filme/Sendungen aus ARD, ZDF & Co. über
  MediathekViewWeb, DRM-frei.
- **Deep-Link-Dienste** (Pluto TV, Joyn, Netzkino, RTL+) stehen als externe
  Verweise unten in der Bibliothek – sie öffnen den jeweiligen Dienst extern.

**TMDB (optional):** Trag unter Einstellungen einen kostenlosen TMDB-v3-API-Key
ein, dann füllt die App Poster, Beschreibung und Genre nach (gecacht in
IndexedDB). Es werden nur Titel und Jahr an TMDB gesendet. Ohne Key funktioniert
die Bibliothek trotzdem – nur mit den Metadaten der jeweiligen Quelle.

Gleiche Titel aus mehreren Quellen werden über normalisierten Titel + Jahr
zusammengeführt; die Quelle mit der höchsten Priorität (eigener Xtream-Zugang vor
Mediathek vor Archive) liefert den Stream, fehlende Metadaten ergänzen die
anderen. Angefangene Titel landen in „Weiterschauen"; der Player merkt sich die
Position alle 10 Sekunden.

### Auto-Übersetzer (Beta)

Im VOD-Player **und** im Fernseh-Player gibt es **einen** Knopf **Übersetzen**
(an/aus) mit umschaltbarer Zielsprache (Deutsch, Englisch, Türkisch, Arabisch,
Französisch u. a.). Ist er an, übersetzt die App **alles zugleich**, automatisch,
ohne weitere Einstellungen:

- **Untertitelspur** (falls vorhanden) – kostenlos online, kein Download.
- **Gesprochene Sprache** – on-device mit Whisper tiny erkannt, dann online
  übersetzt.
- **Text im Bild** (eingebrannte Untertitel, Einblendungen) – per OCR
  (Tesseract.js, faul vom CDN) erkannt und online übersetzt.

Jede Quelle, die lesbar ist, trägt bei; was nicht lesbar ist, wird still
übersprungen – **kein Umschalten, kein Proxy-Zwang, keine Einstellung pro Kanal**.
Bei HLS/MSE sind Ton und Bild ohne Proxy auslesbar.

- **Versatz:** der Ton kann bewusst ein paar Sekunden **später** ausgegeben
  werden (aus / 3 / 5 / 8 s), damit die Übersetzung synchron dazu sitzt. Pro
  Gerät gespeichert.

Grenzen: Spracherkennung und Bild-OCR laufen **im Browser** und brauchen Rechen­-
leistung. Auf **PC/Handy** läuft alles; auf dem **Fire-TV-Stick** sind diese
beiden zu schwer (Tonaussetzer, Absturz), deshalb bleibt dort nur die leichte
Untertitelspur-Übersetzung aktiv. Für echtes Übersetzen von Sprache/Bildtext auf
dem Stick müsste die Erkennung serverseitig laufen (z. B. Cloudflare Workers AI).
Übermittelt wird jeweils nur der erkannte Text bzw. die erkannte Sprache an den
freien Übersetzungsdienst.

## Amazon Fire TV Stick (APK)

### APK bauen

Voraussetzungen: Node, ein JDK 21 und das Android SDK (Platform 36, Build-Tools).

```bash
npm install
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```

Die fertige Debug-APK liegt dann unter
`android/app/build/outputs/apk/debug/app-debug.apk`.

> Die `android/`-Projektdateien liegen bereits im Repo. Nur falls sie fehlen,
> einmalig `npx cap add android` ausführen.

### Signierte Release-APK (für Auto-Updates)

Android installiert ein Update nur, wenn es mit **demselben Schlüssel** signiert
ist wie die installierte App. Einmalig einen Schlüssel erzeugen (nicht ins Repo
legen!):

```bash
keytool -genkey -v -keystore dulidan-tv.jks -alias dulidan-tv \
  -keyalg RSA -keysize 2048 -validity 10000
```

Beim Erzeugen für Schlüssel- und Keystore-Passwort **dasselbe** Passwort
verwenden (der Build nutzt für beide `DULIDAN_KEYSTORE_PASSWORT`). Den Schlüssel
gut sichern: Geht er verloren, lassen sich keine kompatiblen Updates mehr bauen.

Dann bauen:

```bash
export DULIDAN_KEYSTORE=/absoluter/pfad/dulidan-tv.jks
export DULIDAN_KEYSTORE_PASSWORT=dein-passwort
npm run build && npx cap sync android
cd android && ./gradlew assembleRelease
```

Ergebnis: `android/app/build/outputs/apk/release/app-release.apk`.

### Auf den Fire TV Stick sideloaden

1. Auf dem Fire TV: **Einstellungen → Mein Fire TV → Entwickleroptionen →
   Apps unbekannter Herkunft** für die **Downloader**-App erlauben.
2. Die APK irgendwo hochladen (z. B. eigener Webspace) und die Adresse in der
   **Downloader**-App öffnen, oder die APK per `adb install app-debug.apk`
   übertragen.
3. Dulidan TV starten. Beim ersten Mal fragt Android einmalig nach der Erlaubnis
   „unbekannte Apps installieren“ – das ist für die späteren In-App-Updates.

### Auto-Update

Die App prüft die **GitHub-Releases** dieses Repos auf eine neuere Version.
Findet sie ein Release, dessen Tag (z. B. `v1.1.0`) neuer ist als die installierte
Version, bietet sie das Update auf der Startseite und unter Einstellungen → Updates
an. Auf dem Fire TV lädt sie dazu die neue APK aus dem Release und installiert sie
auf Knopfdruck; Favoriten und Einstellungen bleiben erhalten. Im Browser/als PWA
genügt ein Klick auf „Neu laden“, sobald der Service-Worker die neue Version geholt
hat. Wichtig: Alle APKs müssen mit **demselben** Schlüssel signiert sein (siehe
oben) — sonst verweigert Android das Update.

## Veröffentlichen (automatisch über GitHub Actions)

Der Workflow `.github/workflows/release.yml` baut und veröffentlicht bei jedem
Versions-Tag automatisch **beide** Download-Wege:

- **APK** als Anhang eines GitHub-Releases (Fire TV / Android)
- **Web-App** auf **GitHub Pages** (Browser + PWA)

**Einmalige Einrichtung** (unter *Repo → Settings → Secrets and variables →
Actions → New repository secret*):

| Secret | Inhalt |
| --- | --- |
| `DULIDAN_KEYSTORE_BASE64` | der Signaturschlüssel (`dulidan-tv.jks`) als Base64: `base64 -w0 dulidan-tv.jks` |
| `DULIDAN_KEYSTORE_PASSWORT` | das beim Erzeugen vergebene Schlüssel-Passwort |

GitHub Pages aktiviert der Workflow selbst (Quelle: *GitHub Actions*). Die Web-App
liegt danach unter `https://<nutzer>.github.io/<repo>/`.

**Eine neue Version veröffentlichen:**

```bash
# 1. Versionsnummer anheben (steuert auch Android versionCode)
npm version patch        # oder minor / major
# 2. Tag pushen – das löst den Workflow aus
git push --follow-tags
```

Der Workflow prüft, dass der Tag zur Version in `package.json` passt, läuft die
Tests, baut Web-App und signierte APK, legt das Release an und aktualisiert Pages.
Die bereits installierten Apps melden das Update dann von selbst.

> Hinweis: `npm version` legt den Tag `vX.Y.Z` an. Alternativ im Repo unter
> *Actions → Release und Web-App → Run workflow* den Tag manuell angeben.

## Dulidan-Konto

Für Dulidan TV ist eine Anmeldung **Pflicht**: Beim Start zeigt die App einen
Anmelde-Bildschirm und gibt nichts frei, bevor man mit einem Dulidan-Konto
eingeloggt ist. Jeder kann sich eines anlegen (Registrieren), und es gilt für
alle Dulidan-Apps gemeinsam.

Das Konto nutzt dasselbe Supabase-Projekt wie die anderen Dulidan-Apps. Alle
Inhalte werden mit einem aus deinem Passwort abgeleiteten Schlüssel **auf dem
Gerät** verschlüsselt; der Server sieht weder dein Passwort noch deine Daten.
**Wichtig:** Ein vergessenes Passwort kann niemand zurücksetzen – die
abgeglichenen Daten wären dann unlesbar.

> Nur bestimmte Personen zulassen? Die App lädt beim Login die Rolle aus der
> `roles`-Tabelle. Der Gate ließe sich darauf einschränken (z. B. nur Konten mit
> einer freigegebenen Rolle) – aktuell kommt jedes angemeldete Konto hinein.

Für Tests gegen einen Nachbau statt des echten Servers:
`VITE_DULIDAN_URL=http://localhost:8795 npm run build`.

## Rechtliches

Dulidan TV speichert keine Videos und bietet selbst keine Sender an. Alle Streams
stammen aus den Quellen, die du selbst auswählst oder hinzufügst – du bist dafür
verantwortlich, dass du sie nutzen darfst. Es gibt keine Gewähr, dass ein Sender
verfügbar ist oder bleibt. Die vorgeschlagenen Listen stammen aus freien
Projekten:

- [iptv-org/iptv](https://github.com/iptv-org/iptv)
- [Free-TV/IPTV](https://github.com/Free-TV/IPTV)

## Technik

Vite · React 18 · TypeScript (strict) · Tailwind CSS · hls.js · dash.js ·
idb-keyval · TanStack Virtual · vite-plugin-pwa · Capacitor.

## Nicht enthalten

Kein Backend, keine Nutzerkonten-Pflicht, kein DRM, kein Scraping, keine
Aufnahmefunktion, keine Empfehlungsalgorithmen.
