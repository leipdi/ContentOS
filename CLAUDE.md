# ContentOS: Hinweise für Claude Code

Lokales Werkzeug für Social-Media-Content: Ideen, Skripte, Plan, Videoschnitt, Motion Design, Zahlen, getrennt nach Projekten. Was es kann, steht in `README.md`. Was als Nächstes dran ist, steht in `docs/AUFGABEN.md`.

## Zusammenarbeit

- Antworte auf Deutsch, per Du, kurz und ohne Fachjargon. Sag ehrlich, was du nicht prüfen konntest.
- Eine Aufgabe, ein Branch, von `main` aus. Nach `main` nur, wenn `npm test` grün ist und Daniel zugestimmt hat.
- Ist eine Aufgabe fertig: in `docs/AUFGABEN.md` abhaken, bei neuen Funktionen `README.md` ergänzen.
- Commit-Texte auf Deutsch, ein Satz, was sich für den Nutzer ändert.

## Regeln, die immer gelten

- **Das Repo ist öffentlich.** Keine echten Posts, Markennamen, Notizen, Schlüssel oder Passwörter einchecken. Inhalte liegen in `~/ContentOS-Daten`, Notizen außerhalb des Repos.
- **Keine Zusatzpakete.** Node ab 20, reines JavaScript, kein Build-Schritt. Eine Abhängigkeit nur nach Rückfrage. Einzige Ausnahme ist `desktop/` mit Electron und electron-builder, von Daniel freigegeben. `app/` und `src/` dürfen davon nichts voraussetzen.
- **Nichts vorgeben.** Keine mitgelieferten Projekte, neutrales Design. Farben stellt der Nutzer pro Projekt ein.
- **Kosten und Aufwand niedrig halten.** Keine bezahlten Schnittstellen.
- Claude in der App darf nichts endgültig löschen und nichts veröffentlichen.

## Befehle

```
npm start     # startet auf http://localhost:4870 und öffnet das Fenster
npm test      # schnelle Tests, laufen auf GitHub auch unter Windows und macOS
```

Zum Ausprobieren nie die echten Daten nehmen, sondern einen eigenen Ordner und Port:

- macOS und Linux: `CONTENTOS_DATA=/tmp/cos CONTENTOS_PORT=4999 node src/server.js`
- PowerShell: `$env:CONTENTOS_DATA="$env:TEMP\cos"; $env:CONTENTOS_PORT=4999; node src/server.js`

`test/browser.mjs` bedient die App in Chrome mit nachgestellter Kamera und läuft auf GitHub als „Browser“. Auf dem eigenen Computer einmalig `npm i --no-save playwright-core@1.56`, dann `npm run test:browser`. Wer einen Weg in der Oberfläche ändert oder ergänzt, passt den Test mit an.

`test/sprache.mjs` prüft Spracherkennung, Schnitt und Export mit echter Stimme. Läuft nur auf einem Mac, auf GitHub als „Sprache“.

## Aufbau

- `src/` ist der Server (ES-Module). `store.js` speichert eine JSON-Datei pro Eintrag, Bereiche: `projects`, `posts`, `stats`, `formats`, `inspo`, `config`, dazu Bilder in `assets`. `mcp.js` enthält die Werkzeuge für Claude, `claude.js` ruft Claude Code auf, `connect.js` trägt ContentOS bei Claude ein.
- `app/` ist die Oberfläche: normale Skripte mit gemeinsamem globalem Bereich. Die Reihenfolge in `index.html` zählt. `local.js` bindet der Server selbst vor `main.js` ein und stellt Speicher, Claude und Dateien bereit.
- `app/shared.js`, `app/edit.js` und `app/merge.js` nutzen Oberfläche und Server gemeinsam (`src/shared.js` lädt sie). Dort keine Browser-Funktionen verwenden.
- Ein Schnitt ist Text und Zahlen, nie ein verändertes Video. Neue Schnittfunktionen gehören zuerst in `edit.js`, dann in Oberfläche und MCP.
- `app/einblendungen.js` ist der Reiter „Clips“ im Schnitt: eigene Videos und Bilder über der Stimme (`edit.br`). Wo sie liegen, rechnet `Edit.cover` aus, gezeichnet wird in `cut.js`. Die Videos werden nach `aufnahmen/<Post>/` kopiert und stehen dort unter `zusatz` in der Liste.
- `app/fassungen.js` merkt Stände des Schnitts in `post.cutv` (höchstens fünf eigene und einer „Vor Claude“). `adopt` in `editor.js` übernimmt einen Stand, auch bei Änderungen über MCP: Neue Felder im Schnitt dort eintragen.
- `app/sprachen.js` übersetzt Untertitel und speichert sie als SRT. Die Zeilen baut `Edit.subs`, Übersetzungen stehen nach Wortlaut in `post.subs`, die Sprache im Bild in `E.lang`.
- `app/anfaenge.js` testet mehrere Anfänge (`post.anf`). Eine Fassung ist nur ein anderer Text und eine andere Reihenfolge, der Schnitt selbst bleibt. `edRender` nimmt dafür statt eines Formats auch `{f, n, env}`.
- Musik steht als `{f, p, name}` in `edit.mus` und `film.mus` und liegt wie die Clips unter `zusatz`. `Musik` in `editor.js` lädt sie. Wer im Schnitt oder Film weitere Dateien ablegt, trägt sie in `usesOf` (`src/medien.js`) und in `used` (`app/einblendungen.js`) ein, sonst räumt ContentOS sie weg.
- `edit.ord` ist die Reihenfolge im Schnitt: Blockanfänge in Abspielreihenfolge, fehlt sie, gilt die Aufnahme. `X.segs` und `X.words` bleiben immer in der Reihenfolge der Aufnahme, `Edit.plan(segs, ord)` rechnet um.
- `app/gesicht.js` sucht das Gesicht mit den Zahlen aus `app/gesicht/merkmale.bin` (pico, MIT) und legt seinen Weg in `edit.face` ab. `Edit.follow` macht daraus eine ruhige Fahrt.
- `app/vorbild.js` misst ein Beispielvideo und legt die Vorlage in `project.looks` ab. `Edit.styles` mischt sie unter die mitgelieferten Looks, `Edit.lookE` begrenzt die Werte: Neue Einstellungen dort eintragen. `E.beat` setzt über `Edit.beats` zusätzliche Zoomsprünge.
- `app/hilfe.js` setzt Geräusche (`edit.snd`), Ideen für Clips (`edit.idea`) und automatische Farben (`edit.col`, an über `E.tune`). Die Regeln stehen in `edit.js`, die Liste der Geräusche in `shared.js` (`SOUNDS`). Zehn berechnet `sfx.js`, die mit Gruppe liegen als FLAC in `app/geraeusche` (nur CC0, Herkunft in `LIZENZ.txt` dort). Wer Ton mischt, wartet vorher `Sfx.ready` ab. `Edit.soundAt` setzt den Treffer eines Klangs auf das Wort.
- `app/medienablage.js` ist der Reiter „Medien“: Importierte Videos sind Quellen wie die Aufnahme (`X.srcs`), ihre Dateien liegen wie Clips unter `zusatz` und stehen in `edit.more`, in `edit.files` immer hinten. `edit.pool` nennt die, die noch nicht im Video sind. Einsetzen und Herausnehmen rechnen `Edit.insert` und `Edit.takeOut`. `settle` in `editor.js` ergänzt sie, wenn „Rückgängig“ einen Stand von vor dem Import holt.
- `app/tonspur.js` zeichnet Geräusche als Blöcke unter den Ton. `o.a`, `o.d` und `o.v` sind Beginn im Klang, Länge und Lautstärke. `wb()` ist die Unterkante des Tons, `wh()` die der ganzen Zeitleiste.
- `V.schnitt` in `editor.js` ist der Bereich „Schnitt“ in der Leiste. Von dort öffnet `#s-<Post>` denselben Schnitt wie `#p-<Post>`, nur ohne die Arbeitsschritte (`cutOnly()`).
- `app/keyframes.js` setzt Keyframes (`edit.kf`) für Zoom und Lage. Sie hängen an Stellen der Aufnahme, `Edit.keys` rechnet sie auf den Schnitt um, `Edit.keyAt` liefert den Wert. Die Farbregler von Hand heißen `E.hell`, `E.kont`, `E.satt` und `E.warm` (`Edit.COLOR`). Grafiken und Clips tragen ihre Keyframes selbst (`o.kf`, Sekunden ab ihrem Anfang), `Edit.itemAt` liefert den Wert.
- `app/farbe.js` macht Farbräder (`E.rad`), Kurven (`E.kurve`) und Farbdateien (`E.lut`, liegt wie Musik unter `zusatz`). `Edit.bake` rechnet alles in eine Farbtabelle, WebGL färbt damit in `Cut.frame` das Bild. `Cut.colorFile` schreibt dieselben Farben als `.cube` ins Schnittpaket.
- `app/bildschirm.js` nimmt den Bildschirm auf. Er liegt als Clip mit `mit: true` in `edit.br`: `t`, `d` und `a` zählen in Sekunden der Aufnahme, `Edit.cover` macht daraus ein Stück pro behaltener Stelle. Deshalb überall `o.a ?? o.b.a` nehmen. Bis zum Schnitt merkt sich die Aufnahme ihre Datei (`schirm` in `liste.json`).
- `app/karussell.js` macht aus dem Gesprochenen eines Videos einen eigenen Post mit Folien.
- `app/kapitel.js` liefert Claude das Gesprochene für Beschreibungen und macht Kapitel. Sie stehen als Zeilen im Text, `post.kap` merkt ihre Stellen im Original, `Edit.chapters` rechnet die Zeiten aus.
- `app/blick.js` prüft unter „Posten“ das fertige Video. `Blick.judge` rechnet nur mit Zahlen, `post.outh` ist der Fingerabdruck des Schnitts beim Speichern.
- `app/stimme.js` entfernt Rauschen (`E.clean`: 0, 1, 2). Dieselbe Datei läuft als Worker und rechnet dort (`Klar`). Der saubere Ton hängt nur im Arbeitsspeicher an `src.clean`, `mix` in `cut.js` nimmt ihn. Beim Abspielen läuft das Video dann stumm und daneben der saubere Ton.
- `src/clips.js` sucht freie Clips bei Pexels und Pixabay, `app/clipsuche.js` ist die Oberfläche dazu. Die Bedingungen der Anbieter stehen oben in der Datei: Link und Name sichtbar, Suchen 24 Stunden merken, kein massenhaftes Laden. Geprüft gegen `test/falsche-clips.js`.
- `src/sync.js` gleicht Geräte über das eigene Supabase-Projekt ab, `src/cloud.js` spricht mit Supabase, `app/konto.js` ist die Oberfläche dazu. Wie es funktioniert, steht in `docs/ABGLEICH.md`. `test/konto.mjs` prüft es auf GitHub mit einem echten Supabase („Konto“).
- `src/tiktok.js` spricht mit TikTok, `app/tiktok.js` ist die Oberfläche dazu, beides pro Projekt. Geprüft gegen `test/falsches-tiktok.js`. Es gibt bewusst kein direktes Veröffentlichen, nur Entwürfe.
- `src/youtube.js` und `app/youtube.js` machen dasselbe für YouTube, dazu Hochladen und Planen. Vorgabe ist immer privat, alles andere wählt der Nutzer im Fenster aus. Dafür gibt es bewusst kein Werkzeug in `mcp.js`. Hochgeladen wird im Server im Hintergrund, er trägt das Ergebnis selbst beim Post ein (`post.hoch.youtube`). Geprüft gegen `test/falsches-youtube.js`. Google schickt den Browser an `http://127.0.0.1:4870` ohne Pfad zurück.
- `app/anlaesse.js` zeigt Feiertage und eigene Termine im Plan (`project.events`). `Days` in `shared.js` rechnet sie für jedes Jahr aus, es gibt keine Liste zum Nachpflegen.
- `app/dashboard.js` ist die Ansicht „Zahlen“. Gerechnet wird im oberen Teil ohne Browser-Funktionen.
- `app/einstellungen.js` ist die Ansicht „Einstellungen“: ein Bereich zur Zeit, jeder mit Adresse (`#mehr-konto`). Ein Kanal mit eigener Anmeldung kommt in `CONNECT` dazu und liefert `panel()` und `alarm()`.
- `src/kopie.js` legt die zweite Kopie an (externe Festplatte oder Cloud-Ordner) und holt sie zurück, `app/kopie.js` ist die Oberfläche dazu. Der gewählte Ordner steht pro Gerät in `~/.contentos`. Fehlt dort `kopie.json`, wird nie geschrieben, sonst landet die Kopie bei abgezogener Festplatte am falschen Ort.
- `src/neues.js` fragt GitHub nach der neuesten Version, installiert nichts. Tests setzen `CONTENTOS_NEU=aus`.
- `handy/` ist die Handyseite: statisch, ohne Server, spricht direkt mit Supabase. `handy/bauen.mjs` stellt sie zusammen und nimmt Logos, Schrift, `shared.js` und `merge.js` aus `app/` mit. Farben stehen doppelt in `handy.css`, bei Änderungen am Design mitziehen. Sie wird nur von Hand über den Ablauf „Handyseite“ veröffentlicht.
- `desktop/main.js` ist die Hülle für die App unter Windows und auf dem Mac: Fenster, Menü, Rechte, Downloads. Sie startet denselben Server aus `src/`. `bauen.mjs` beschreibt den Installer, `test/desktop.mjs` prüft ihn auf GitHub („Desktop-App“).

## Stolperfallen

- Rot (`--bad`, `oops()` statt `toast()`, `.note`) steht nur für Fehler, Warnungen, Löschen und Überfälliges. Für alles andere eine andere Farbe nehmen.
- Schriften liegen in `app/schriften`. Keine Schriften aus dem Netz laden.
- In der Desktop-App ist `process.execPath` die App selbst. Wer damit ein Skript startet, braucht `asNode()` aus `src/claude.js`.
- Gemerkte Videos und Einstellungen des Geräts hängen an der Adresse `http://localhost:4870`. Die Desktop-App darf deshalb nie auf einen anderen Port ausweichen.
- Oberfläche und MCP-Server sind getrennte Prozesse auf demselben Ordner. Im Server nichts zwischenspeichern. Vorhandene Einträge nur mit `store.change` oder `store.merge` ändern, nie mit `get` und danach `set`, sonst geht verloren, was der andere Prozess gerade schreibt.
- Die Oberfläche schickt nur geänderte Felder (`Merge.diff` gegen `base` in `core.js`). Jeder Eintrag hat eine Versionsnummer `v`, die nur `store.js` hochzählt.
- `/api/events` meldet geänderte Einträge mit Kennung. Die Oberfläche holt nur diese und zeichnet bei eigenen Änderungen nicht neu.
- Ein neuer Bereich in `store.js` (`COLS`) muss auch in `supabase/schema.sql` erlaubt werden, sonst weist die Datenbank ihn ab.
- Neue Listen, an die zwei Geräte etwas anhängen dürfen, gehören in `GROW` in `app/merge.js`. Sonst fragt der Abgleich nach.
- Die Anmeldungen (Supabase, TikTok und YouTube samt App-Schlüssel, Schlüssel für freie Clips) liegen in `~/.contentos` und dürfen weder in den Datenordner noch in die Oberfläche gelangen.
- Der Server hört nur auf `127.0.0.1` und prüft Host, Origin und `X-ContentOS: 1`. Das nicht lockern.
- Die Köpfe `Cross-Origin-Opener-Policy` und `Cross-Origin-Embedder-Policy` braucht die Spracherkennung. Fremde Skripte laden damit nur eingeschränkt.
- Claude-Knöpfe laufen mit `--safe-mode`. Die Claude-Leiste nicht, weil `--safe-mode` MCP abschaltet. Ihre Schutzschalter stehen in `src/claude.js` in `agent()`.
- Texte gehen an Claude über die Standardeingabe, nie als Argument.
- Aufnahmen und fertige Videos liegen als Dateien unter `aufnahmen/<Post>/` im Datenordner (`src/medien.js`). Die Oberfläche greift nur über `idb` und `Medien` aus `app/medien.js` darauf zu. Ausgewählte Videos werden nicht kopiert, ihr Platz steht im Browser (IndexedDB, „h-…“). Der Abgleich überträgt keine Videos.
- `.cmd` braucht CRLF, `.command` LF. Das regelt `.gitattributes`.
