# Aufgaben

Von oben nach unten abarbeiten. Neue Ideen unten unter „Ideen“ sammeln.

## Als Nächstes

### 1. Konto und Abgleich zwischen Geräten (Supabase)

Ziel: Auf jedem Gerät mit E-Mail anmelden und dieselben Projekte, Posts und Schnitte sehen. ContentOS läuft weiter lokal und auch ohne Internet.

- [ ] Datenbank als SQL-Datei `supabase/schema.sql`: Tabelle für Einträge (Nutzer, Bereich, Kennung, Inhalt, Version, geändert am, gelöscht am) und privater Speicher für Bilder
- [ ] Zugriffsregeln (RLS): jeder liest und schreibt nur eigene Einträge. Rechte ausdrücklich vergeben, die automatische Freigabe ist im Projekt ausgeschaltet
- [ ] Anmeldung in den Einstellungen. Project URL und Publishable key trägt der Nutzer dort ein, sie stehen nicht im Repo
- [ ] Anmeldedaten außerhalb von Repo und Datenordner ablegen, damit sie nicht in Sicherungen landen
- [ ] Abgleich im Server, damit auch Änderungen über MCP ankommen. Ohne Internet sammeln, später nachholen
- [ ] Derselbe Post auf zwei Geräten geändert: nachfragen, nie still überschreiben
- [ ] Löschen übertragen, Papierkorb bleibt auf jedem Gerät
- [ ] Erste Anmeldung mit vorhandenen Inhalten auf beiden Seiten: zusammenführen, vorher Sicherung anlegen
- [ ] Anzeige: abgeglichen, wartet, Fehler. Verständlicher Hinweis, wenn das kostenlose Supabase-Projekt schläft
- [ ] Tests: zwei Geräte, Konflikt, offline, zweites Konto sieht nichts

Fertig, wenn ein Post vom Windows-PC auf dem Mac erscheint und ein zweites Konto ihn nicht lesen kann.

Nicht dabei: Videos abgleichen. Der geheime Schlüssel (`sb_secret_…`) wird nirgends gebraucht.

### 2. Auf echten Geräten ausprobieren

Das konnte bisher niemand prüfen:

- [ ] Claude-Knöpfe und Claude-Leiste mit echtem Claude Code
- [ ] „Claude einrichten“ auf einem Computer ohne Claude Code, unter Windows und auf dem Mac
- [ ] Verbindung zu Claude Desktop auf Mac und Windows
- [ ] Handyvideos vom iPhone schneiden und speichern
- [ ] Kommentare von Instagram, TikTok und YouTube am Computer kopieren und einfügen
- [ ] AirDrop vom Mac aufs Handy
- [ ] Klang der Geräusche und Stimme bei verändertem Tempo
- [ ] Schnittpaket in DaVinci öffnen
- [ ] „Datei einlesen“ mit echten Exporten von Instagram, TikTok und YouTube, vor allem mit deutschen Spaltennamen
- [ ] Video nur aus Grafiken: Stimme aufnehmen, Klang der Geräusche, Umbau mit echtem Claude

### 3. Desktop-App abrunden

- [ ] Auf einem echten Windows-PC ausprobieren: Kamera, Export, Claude-Knöpfe, Verbindung zu Claude Desktop
- [ ] Mac-Version (braucht für einen Start ohne Umwege ein Apple-Entwicklerkonto, 99 Dollar im Jahr)
- [ ] Hinweis in der App, wenn es eine neue Version gibt

## Danach

- [ ] Zugriff vom Handy, sobald das Konto steht: ansehen, Ideen festhalten, Texte kopieren

## Ideen

- Schriften mitliefern: Sie kommen bisher von Google und brauchen beim ersten Mal Internet

## Erledigt

- [x] Oberfläche verfeinert: Menü zu jedem Post, Ablage „Ohne Termin“ über dem Monat, Wochenziel neben dem nächsten Post, Einstellungen mit Abschnitten, Hell und Dunkel zum Umschalten, Skriptteile verschieben, einklappbare Leiste, Schutz vor versehentlichem Schließen
- [x] Zahlen aus den Dateien von Instagram, Facebook, TikTok und YouTube einlesen, mit Vorschau und Rückgängig
- [x] Mehr Motion Design: 12 neue Grafiken, vier Arten Bewegung, neue Hintergründe, Grafiken im Vorschaubild verschieben, ganze Videos nur aus Grafiken, Übergänge zwischen Clips
- [x] Geführter Start: fünf Fragen mit Vorschau, erster Post direkt im Plan, Claude Schritt für Schritt einrichten, „Erste Schritte“ führen am ersten Post entlang
- [x] Windows-App mit Installer, läuft ohne Node.js und ohne Browser, öffentlich zum Herunterladen
- [x] Aus Kommentaren werden Ideen: einfügen, Fragen finden, Format „Antwort auf einen Kommentar“, Erinnerung ans Antworten
- [x] Neue Oberfläche „Werkbank“: feste Leiste links mit „In Arbeit“, Woche und Plan mit Titelbildern, Schritte oben im Post, im Schnitt Text links und Video rechts
- [x] Browsertests für die wichtigsten Wege: Post anlegen, gleichzeitig mit Claude arbeiten, Blitz, Schneiden, Speichern
- [x] Lücken finden: Themen mal Formate mit Ergebnissen, Frage zu jeder Lücke, gute alte Posts wieder aufgreifen
- [x] Speichern abgesichert: gleichzeitige Änderungen bleiben erhalten, nichts geht beim schnellen Schließen verloren, Sicherung mit Bildern und Warnung, Claude-Reste werden aufgeräumt
- [x] Skript-Check beim Schreiben, ohne KI, mit dem eigenen Sprechtempo
- [x] Version 5: Claude-Leiste mit Rückgängig, Serien, Texte pro Kanal, Titelbild aus dem Video, Tempo-Regler, schnellere Oberfläche
- [x] Kooperationen mit Fristen, Honorar und Werbekennzeichnung in Text und Video
- [x] Version 4: Schneiden über den Text, Spracherkennung auf dem Computer, 21 Grafiken, Blitz, Claude als Cutter, schneller Export
- [x] Version 3: lokale App mit MCP-Verbindung zu Claude
