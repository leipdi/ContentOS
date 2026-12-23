# Aufgaben

Von oben nach unten abarbeiten. Neue Ideen unten unter „Ideen“ sammeln.

## Als Nächstes

### 1. Konto und Abgleich mit dem echten Supabase verbinden

Gebaut und mit nachgestellten Geräten geprüft, siehe `docs/ABGLEICH.md`. Es fehlt der erste echte Durchlauf:

- [ ] Eigenes Supabase-Projekt nach der Anleitung in den Einstellungen einrichten („Konto und Geräte“)
- [ ] Ein Post vom Windows-PC erscheint auf dem zweiten Gerät
- [ ] Auf beiden Geräten dasselbe ändern, die Frage beantworten
- [ ] Prüfen, ob die Beschriftungen bei Supabase noch zur Anleitung passen

Nicht dabei: Videos abgleichen. Der geheime Schlüssel (`sb_secret_…`) wird nirgends gebraucht.

### 2. Auf echten Geräten ausprobieren

Das konnte bisher niemand prüfen:

- [ ] Claude-Knöpfe und Claude-Leiste mit echtem Claude Code
- [ ] „Claude einrichten“ auf einem Computer ohne Claude Code, unter Windows und auf dem Mac
- [ ] Verbindung zu Claude Desktop auf Mac und Windows
- [ ] Handyvideos vom iPhone schneiden und speichern
- [ ] AirDrop vom Mac aufs Handy
- [ ] Klang der Geräusche und Stimme bei verändertem Tempo
- [ ] Schnittpaket in DaVinci öffnen

### 3. Desktop-App abrunden

- [ ] Auf einem echten Windows-PC ausprobieren: Kamera, Export, Claude-Knöpfe, Verbindung zu Claude Desktop
- [ ] Mac-Version (braucht für einen Start ohne Umwege ein Apple-Entwicklerkonto, 99 Dollar im Jahr)
- [ ] Hinweis in der App, wenn es eine neue Version gibt

## Danach

- [ ] Handyseite veröffentlichen (Daniel entscheidet): auf GitHub unter Settings, Pages als Quelle „GitHub Actions“ wählen, dann den Ablauf „Handyseite“ starten. Danach auf einem echten iPhone und Android-Handy ausprobieren

## Ideen

(noch leer)

## Erledigt

- [x] Geführter Start: fünf Fragen mit Vorschau, erster Post direkt im Plan, Claude Schritt für Schritt einrichten, „Erste Schritte“ führen am ersten Post entlang
- [x] Windows-App mit Installer, läuft ohne Node.js und ohne Browser, öffentlich zum Herunterladen
- [x] Neue Oberfläche „Werkbank“: feste Leiste links mit „In Arbeit“, Woche und Plan mit Titelbildern, Schritte oben im Post, im Schnitt Text links und Video rechts
- [x] Konto und Abgleich zwischen Geräten: Datenbank mit Zugriffsregeln, Anmeldung mit Verbindungscode, Abgleich auch nach Offline-Zeiten, Nachfrage bei zwei Fassungen
- [x] Browsertests für die wichtigsten Wege: Post anlegen, gleichzeitig mit Claude arbeiten, Blitz, Schneiden, Speichern
- [x] Speichern abgesichert: gleichzeitige Änderungen bleiben erhalten, nichts geht beim schnellen Schließen verloren, Sicherung mit Bildern und Warnung, Claude-Reste werden aufgeräumt
- [x] Version 5: Claude-Leiste mit Rückgängig, Serien, Texte pro Kanal, Titelbild aus dem Video, Tempo-Regler, schnellere Oberfläche
- [x] Version 4: Schneiden über den Text, Spracherkennung auf dem Computer, 21 Grafiken, Blitz, Claude als Cutter, schneller Export
- [x] Version 3: lokale App mit MCP-Verbindung zu Claude
