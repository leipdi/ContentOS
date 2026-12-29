# ContentOS

Dein Werkzeug für Social-Media-Content: Ideen, Skripte, Plan, Videoschnitt, Motion Design und Zahlen, getrennt nach Projekten. Es läuft auf deinem PC, deine Inhalte liegen als Dateien bei dir, und Claude kann es bedienen.

## Starten

Du brauchst [Node.js](https://nodejs.org) ab Version 20. Für die Claude-Knöpfe außerdem [Claude Code](https://code.claude.com/docs/de/setup), angemeldet mit deinem Abo.

```
git clone https://github.com/leipdi/ContentOS.git
```

Dann im Ordner doppelklicken:

- **Mac:** `start.command`
- **Windows:** `start.cmd`

ContentOS öffnet sich als eigenes Fenster, wenn Chrome oder Edge installiert ist, sonst im Browser. Das Terminalfenster muss offen bleiben, solange du arbeitest. Im Terminal geht überall `npm start`.

Es gibt nichts zu installieren und keine Zusatzpakete. Auch die Schriften liegen bei (`app/fonts`, freie OFL-Lizenz), es wird nichts von Google geladen.

## Mit Claude verbinden

In ContentOS: **Einstellungen**, Reiter **Daten und Claude**, **Mit Claude verbinden**. Das trägt ContentOS bei Claude Desktop und Claude Code ein. Danach Claude Desktop ganz beenden und neu starten.

Dann kannst du im Chat zum Beispiel sagen:

- „Was steht diese Woche in ContentOS an?“
- „Schreib das Skript für den Post am Donnerstag.“
- „Leg aus dieser Idee drei Posts für mein Projekt an.“

Änderungen erscheinen sofort in der Oberfläche. ContentOS muss dafür nicht laufen. Claude kann nichts löschen und nichts veröffentlichen.

Von Hand geht es auch. „Konfiguration kopieren“ liefert den Eintrag für `claude_desktop_config.json`. Für Claude Code:

```
claude mcp add contentos --scope user -- node /Pfad/zu/ContentOS/src/mcp.js
```

Andere Programme mit MCP erreichen ContentOS unter `http://localhost:4870/mcp`, solange es läuft.

## Animationen

Unter **Animation** liegen 20 Vorlagen: Titel, Zahlen, Listen, Dialoge und Einblendungen. Der Reiter **Für deinen Post** füllt passende Vorlagen gleich mit deinem Text, dafür braucht es kein Claude. Mit **Mehr Vorschläge von Claude** bekommst du weitere, abgestimmt auf dein Skript. Fahr mit der Maus über eine Karte, um sie abzuspielen, klick sie an, um sie zu ändern und als Video zu speichern.

## Wo liegen meine Inhalte?

Im Ordner `ContentOS-Daten` in deinem Benutzerordner (Mac: `/Users/<du>`, Windows: `C:\Users\<du>`), eine JSON-Datei pro Post. Der Ordner liegt absichtlich außerhalb des Repos, damit nichts Privates auf GitHub landet.

- `verlauf` enthält einen Stand pro Tag, 30 Tage lang. Zurückholen geht in den Einstellungen.
- `papierkorb` enthält Gelöschtes, ebenfalls 30 Tage.
- Videoaufnahmen aus ContentOS liegen im Browser, nicht in diesem Ordner. Exportiere, was du behalten willst.

Anderer Ort: Umgebungsvariable `CONTENTOS_DATA`. Anderer Port: `CONTENTOS_PORT`.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `app` | Oberfläche ohne Framework. `local.js` verbindet sie mit dem Server. |
| `src/server.js` | Lokaler Server, nur auf diesem PC erreichbar |
| `src/store.js` | Dateien lesen und schreiben, Verlauf, Papierkorb |
| `src/claude.js` | Startet Claude Code für die Knöpfe, ohne Zugriff auf deine Dateien |
| `src/mcp.js` | MCP-Server mit den Werkzeugen für Claude |
| `test` | `npm test` |

Die Knöpfe nutzen dein eigenes Claude-Abo über Claude Code. Das ist für deine persönliche Nutzung gedacht. Wenn du ContentOS anderen anbieten willst, brauchen die einen eigenen Zugang oder du einen API-Schlüssel.
