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
  Jeder Sender bekommt ein eigenes Bild, das aus Name und Gruppe entsteht.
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

## CORS und Proxy

Die meisten freien Listen (GitHub Pages, `raw.githubusercontent.com`) liefern
passende CORS-Header und laufen direkt. Erlaubt ein Sender keine Wiedergabe von
fremden Seiten, hilft der **Proxy-Modus** (Einstellungen → Proxy). Es sind einige
öffentliche CORS-Proxies vorausgewählt; du kannst auch eine eigene Adresse
eintragen (`{url}` steht für die Zieladresse). Hinweis: Der Betreiber eines
Proxys sieht, welche Listen und Sender du öffnest.

In der Fire-TV-APK gibt es keine CORS-Sperre – dort wird direkt geladen.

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

### Auto-Update einrichten

Die App prüft die **GitHub-Releases** dieses Repos auf eine neuere Version. Zum
Veröffentlichen eines Updates: `versionName`/Version in `package.json` erhöhen,
Release-APK bauen (gleicher Schlüssel!) und als Anhang an ein GitHub-Release mit
passendem Tag (z. B. `v1.1.0`) hängen. Die installierte App bietet das Update
dann auf der Startseite und unter Einstellungen → Updates an.

## Dulidan-Konto

Das Konto ist freiwillig und nutzt dasselbe Supabase-Projekt wie die anderen
Dulidan-Apps. Alle Inhalte werden mit einem aus deinem Passwort abgeleiteten
Schlüssel **auf dem Gerät** verschlüsselt; der Server sieht weder dein Passwort
noch deine Daten. **Wichtig:** Ein vergessenes Passwort kann niemand
zurücksetzen – die abgeglichenen Daten wären dann unlesbar.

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
