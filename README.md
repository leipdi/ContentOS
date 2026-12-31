# ContentOS

Dein Werkzeug für Social-Media-Content: Ideen, Skripte, Plan, Videoschnitt, Motion Design und Zahlen, getrennt nach Projekten. Es läuft auf deinem Computer, deine Inhalte liegen als Dateien bei dir, und Claude kann es bedienen.

**[ContentOS für Windows herunterladen](https://github.com/leipdi/ContentOS/releases/latest/download/ContentOS-Setup.exe)** · **[ContentOS für den Mac herunterladen](https://github.com/leipdi/ContentOS/releases/latest/download/ContentOS-Mac.dmg)** · [Alle Versionen](https://github.com/leipdi/ContentOS/releases)

![Startseite von ContentOS: der nächste Post und die Woche als Titelbilder](docs/bilder/heute.png)

## Installieren unter Windows

1. [ContentOS-Setup.exe](https://github.com/leipdi/ContentOS/releases/latest/download/ContentOS-Setup.exe) herunterladen und öffnen.
2. Windows warnt beim ersten Mal, weil die App nicht signiert ist. Klick auf **Weitere Informationen**, dann auf **Trotzdem ausführen**.
3. ContentOS öffnet sich und steht danach im Startmenü und auf dem Desktop.

## Installieren auf dem Mac

1. [ContentOS-Mac.dmg](https://github.com/leipdi/ContentOS/releases/latest/download/ContentOS-Mac.dmg) herunterladen und öffnen. Die Datei passt für Apple-Chips und Intel.
2. Zieh ContentOS auf den Ordner **Programme** und öffne es dort.
3. Der Mac blockiert die App beim ersten Mal, weil sie nicht bei Apple angemeldet ist. Schließ die Meldung, ohne die App in den Papierkorb zu legen. Öffne **Systemeinstellungen**, **Datenschutz & Sicherheit**, scroll nach unten und klick auf **Dennoch öffnen**. Das ist nach jeder neuen Version einmal nötig.

## Nach dem Installieren

Mehr brauchst du nicht. ContentOS startet leer: Beim ersten Öffnen führen dich fünf kurze Fragen bis zu deinem ersten Post.

**Claude dazunehmen (freiwillig):** Klick in ContentOS auf „Claude einrichten“. Dort steht jeder Schritt, um [Claude Code](https://code.claude.com/docs/de/setup) zu installieren und dich mit deinem eigenen Claude-Abo anzumelden. Dann funktionieren die Claude-Knöpfe in der App. Planen, Schreiben und Schneiden gehen auch ohne Claude.

**Gut zu wissen**

- **Neue Version:** ContentOS sieht ab und zu bei GitHub nach und zeigt dir einen Hinweis mit Link, abschaltbar in den Einstellungen unter „Allgemein“. Neu herunterladen und genauso installieren, auf dem Mac die alte App ersetzen. Die Inhalte bleiben.
- **Deinstallieren:** unter Windows in den Einstellungen unter „Apps“, auf dem Mac die App aus „Programme“ in den Papierkorb legen. Deine Inhalte im Ordner `ContentOS-Daten` bleiben liegen.
- **Speichern:** Fertige Videos liegen im Ordner „Downloads“. Unter Windows zeigt die Alt-Taste das Menü.
- **Diktieren:** Die Mikrofon-Knöpfe an Textfeldern gibt es nur im Browser. In der App hilft das Diktat von Windows (Windows-Taste und H) oder vom Mac (einschalten unter Systemeinstellungen, „Tastatur“). Die Spracherkennung für Videos ist auch in der App dabei.
- **Umstieg von der Browser-Version:** Projekte, Posts und Schnitte sind sofort da. Ältere Aufnahmen liegen noch im Browser: Öffne ContentOS dort nach dem Update einmal, dann ziehen sie in den Ordner um und sind auch in der App da. Drück in der App einmal neu auf „Mit Claude verbinden“.

## Ohne Installation starten

Du brauchst [Node.js](https://nodejs.org) ab Version 20. Für die Claude-Knöpfe außerdem [Claude Code](https://code.claude.com/docs/de/setup), angemeldet mit deinem Abo.

```
git clone https://github.com/leipdi/ContentOS.git
```

Dann im Ordner doppelklicken:

- **Mac:** `start.command`
- **Windows:** `start.cmd`

ContentOS öffnet sich als eigenes Fenster, wenn Chrome oder Edge installiert ist, sonst im Browser. Das Terminalfenster muss offen bleiben, solange du arbeitest. Im Terminal geht überall `npm start`.

Es gibt nichts zu installieren und keine Zusatzpakete.

Neue Version holen: `git pull` im Ordner, danach neu starten. Deine Inhalte bleiben, wo sie sind.

## Was es kann

![Ein Post in Arbeit: Skript in Abschnitten, daneben das Titelbild](docs/bilder/skript.png)

**Geführter Start.** Beim ersten Öffnen stellt ContentOS fünf kurze Fragen: Projekt, Themen, Rhythmus, Look und die Idee für den ersten Post. Daneben siehst du gleich, wie es aussehen wird. Danach steht dein erster Post im Plan, und „Erste Schritte“ auf der Startseite führt dich weiter. Mit Claude reicht eine kurze Beschreibung, den Rest füllt es aus. Fehlt Claude noch, zeigt „Claude einrichten“ jeden Schritt und prüft, ob es geklappt hat.

**Alles an einem Platz.** Links stehen Projekt, Suche, Bereiche und die Posts, an denen du gerade arbeitest. „Heute“ zeigt den nächsten Schritt und deine Woche als Titelbilder. Im geöffneten Post führen fünf Schritte oben vom Skript bis zum Ergebnis. Die Farbe des Titelbilds stellst du unter „Posten“ ein.

**Blitz.** Karte ziehen, eine halbe Minute reden, fertiges Video. Pausen und Aussetzer fliegen raus, Untertitel und erste Grafiken kommen von selbst.

**Claude arbeitet mit.** Der Knopf „Claude fragen“ (⌘ J oder Strg J) öffnet eine Leiste: „Plan mir die nächsten zwei Wochen“, „Kürze das Skript auf 25 Sekunden“, „Schneide es knackiger“. Claude erledigt es in der App, du siehst jeden Schritt und nimmst es mit einem Klick zurück. Er kommt dabei nur an ContentOS, nicht an andere Dateien.

**Planen ohne Umwege.** Über dem Monat liegt alles, was noch keinen Termin hat: auf einen Tag ziehen, fertig. Ein Rechtsklick auf einen Post ändert Termin und Arbeitsstand, dupliziert oder löscht ihn, jeweils mit „Rückgängig“. Pfeiltasten blättern durch Wochen und Monate, Strg+B klappt die Leiste ein, Strg+Z nimmt die letzte Änderung zurück.

**Skripte umbauen.** Teile lassen sich verschieben, ergänzen und entfernen, schon aufgenommene Stücke wandern mit.

**Lücken finden.** „Ideen“, „Lücken“ kreuzt deine Themen mit den Formaten: was du oft machst, was gut läuft und was du noch nie probiert hast. Zu jeder Lücke gibt es eine Frage, aus deren Antwort die Idee wird. Darunter stehen alte Posts, die gut liefen und sich noch einmal lohnen.

**Serien.** Feste Wochentage für wiederkehrende Formate. Im Plan steht der Platz schon bereit, ein Klick legt die nächste Folge an.

**Skript-Check.** Beim Schreiben zeigt ContentOS, was sich schlecht sprechen lässt: lange Sätze, Füllwörter, Schriftdeutsch, Werbesprache und Teile, die länger dauern als geplant. Ein Klick markiert die Stelle. Das Tempo misst es an deinen geschnittenen Videos.

**Aufnehmen, Teil für Teil.** Dein Text steht über dem Kamerabild und läuft bei langen Teilen im Sprechtempo mit. Du siehst, wie lange du schon sprichst und wie viel geplant war, und ob das Mikrofon dich hört. Kamera und Mikrofon wählst du aus. Mit der Leertaste startest und stoppst du. Jede Aufnahme kannst du gleich ansehen, einzeln verwerfen oder neu machen, und die alte lässt sich zurückholen. Ist alles im Kasten, geht es mit laufender Kamera zum nächsten fertigen Skript. Filmst du mit dem Handy, wird der Laptop zum Teleprompter: Er läuft in deinem Sprechtempo und lässt sich für eine Glasscheibe spiegeln. Das Handyvideo ziehst du danach im selben Schritt hinein, und es geht gleich im Schnitt weiter.

**Schneiden wie in einem Textdokument.** ContentOS hört zu und schreibt mit. Du markierst Wörter und drückst die Löschtaste, dann sind sie auch aus dem Video weg. „Claude schneiden lassen“ kürzt, betont und setzt Grafiken. Alles lässt sich rückgängig machen. Unter „Mehr“ merkst du dir Fassungen und holst sie auch Tage später zurück, vor einem Schnitt durch Claude passiert das von selbst. Drehst du einen Teil neu, bleibt der Schnitt der anderen Teile erhalten. Die Reiter folgen der Arbeit: Text, Look, Untertitel, Bild, Grafik, Clips, Ton. Musik legst du unter „Ton“ darunter, beim nächsten Video steht sie zum Antippen bereit. Findest du etwas nicht, tipp es in die Suche (Strg K), auch aus einem anderen Schritt, zum Beispiel „Endkarte“, und ContentOS springt hin.

**Untertitel in anderen Sprachen.** Claude übersetzt deine Untertitel in acht Sprachen, du liest einmal drüber. Als Datei (SRT) lädst du sie bei YouTube, LinkedIn und Facebook mit hoch, für Instagram und TikTok blendet ContentOS sie unter deinen Untertiteln oder allein im Video ein. Kürzt du danach noch etwas, muss nur das Geänderte neu übersetzt werden. Auch die gesprochene Fassung gibt es als Datei.

**Mehrere Anfänge testen.** Ob jemand bleibt, entscheidet sich in den ersten Sekunden. Unter „Mehr“ im Schnitt legst du bis zu vier Anfänge für dasselbe Video an: anderer Text im Bild, auf Wunsch ein anderer Satz zuerst. Claude schlägt welche vor. ContentOS speichert jede Fassung als eigene Datei, zum Beispiel für Test-Reels bei Instagram, und sagt dir unter „Ergebnis“, welcher Anfang vorn liegt und ob das schon verlässlich ist.

**Anlässe.** Der Plan zeigt Feiertage, bekannte Tage wie Muttertag oder Black Friday und deine eigenen Termine. Zu jedem legst du direkt einen Post an oder holst dir Ideen. Abschalten lässt sich das pro Projekt.

**Kooperationen.** Unter „Plan“ hältst du fest, was mit wem vereinbart ist, bis wann und für wie viel. Zugehörige Posts bekommen „Werbung“ in den Text und sichtbar ins Video, nach dem Leitfaden der Medienanstalten. Das ersetzt keine Rechtsberatung.

**Aus lang wird kurz.** Lade ein langes Video in den Schnitt und lass die Sprache erkennen. ContentOS schlägt Stellen vor, die allein verständlich sind, du schiebst Anfang und Ende satzweise zurecht, und jede wird ein eigener Post mit Untertiteln. Das Original bleibt unverändert.

**Was den Unterschied macht.** Unter „Zahlen“ vergleicht ContentOS deine Posts: Frage am Anfang oder nicht, kurz oder lang, abends oder früher. Es sagt dazu, ob das ein echter Unterschied ist oder Zufall sein kann. Was feststeht, merkst du dir mit einem Klick, und Claude richtet sich danach.

**Mediakit.** Eine Seite für Anfragen bei Firmen, mit Followern, mittleren Aufrufen und deinen besten Posts, in deinen Farben. Speichern als PDF oder Bild.

**34 animierte Grafiken** direkt im Video oder einzeln als Datei: Hook, Plakat, Zahl, Balken, Kurve, Rangliste, Kassenbon, Vergleich, Umfrage, Zeitstrahl, Chat, Kommentar, Termin, von Hand gezeichnete Pfeile und Kreise, Screenshot im Handyrahmen, Vorher und Nachher mit Schieber und mehr. Im Vorschaubild ziehst du sie dorthin, wo sie hingehören, und stellst die Größe ein. Vier Arten Bewegung passen sie an dein Projekt an: federnd, knallig, weich oder wie von Hand.

**Video ohne Kamera.** Im Schritt „Schnitt“ baut ContentOS aus deinem Skript ein ganzes Video nur aus Grafiken, jede Szene passend zum Satz: Aus „7 von 10“ werden Figuren, aus einer Aufzählung eine Liste. Du sortierst die Szenen, änderst Texte und Übergänge, sprichst auf Wunsch eine Stimme dazu, nach der sich die Szenen richten, und legst Musik darunter. Claude baut es auf Zuruf um.

**Karussells, die sich bewegen.** Aus deinen Folien wird auf Wunsch ein Video, das von selbst weiterwischt, mit Balken oben wie bei einer Story.

**Aus dem Video ein Karussell.** Unter „Ergebnis“ macht Claude aus dem, was du im Video sagst, einen zweiten Post mit fertigen Folien und Text. Das Video bleibt, wie es ist.

**Eigene Clips über der Stimme.** Markier im Text ein paar Wörter und leg ein Video oder Bild darüber. Es füllt das ganze Bild, steht vollständig mit unscharfem Rand da oder liegt oben, während du darunter weitersprichst. Stimme und Untertitel laufen weiter, der Ton des Clips lässt sich dazumischen. Claude verschiebt und kürzt sie auf Zuruf.

**Schnitt als eigener Bereich.** Links unter „Schnitt“ liegen alle Videos deines Projekts. Von dort öffnest du nur den Schnitt, ohne die übrigen Schritte des Posts.

**Mehrere Videos in einer Zeitleiste.** Unter „Medien“ fügst du beliebig viele Videos hinzu. Sie warten in der Ablage, bis du sie in die Zeitleiste ziehst: auf den Ton, dann laufen sie dort im Video, oder darüber, dann liegen sie als Clip über deiner Stimme. Dateien aus dem Ordner kannst du direkt hineinziehen. Auch Claude sieht die Ablage und setzt Videos an die passende Stelle.

**Video importieren.** Hast du schon ein Video, tipp links auf „Video importieren“ oder zieh die Datei einfach ins Fenster. ContentOS legt einen Post dazu an und öffnet gleich den Schnitt. Mehrere Clips auf einmal gehen auch.

**Sätze und Clips verschieben.** Markier den stärksten Satz und setz ihn mit einem Klick an den Anfang, oder schieb ihn zeilenweise hoch und runter. Untertitel, Grafiken und Clips wandern mit. Auch Claude kann umstellen.

**Gesicht im Bild halten.** Wird aus einem Quervideo ein Hochvideo, folgt der Ausschnitt auf Wunsch deinem Gesicht: ruhig, solange du dich wenig bewegst, sonst mit einer weichen Fahrt. Die Suche läuft auf deinem Computer, nichts wird hochgeladen.

**Freie Clips suchen.** Zu jeder Idee und an jeder Stelle suchst du direkt im Schnitt bei [Pexels](https://www.pexels.com) und [Pixabay](https://pixabay.com). Dafür brauchst du einmal einen eigenen, kostenlosen Schlüssel des Anbieters, er bleibt auf deinem Computer. An den Anbieter gehen nur deine Suchwörter. Der gewählte Clip wird in deinen Ordner kopiert, die Herkunft steht dabei.

**Geräusche und Ideen für Clips.** Claude liest das Transkript, setzt passende Geräusche auf einzelne Wörter und sagt dir, an welcher Stelle ein Clip hilft und was darauf zu sehen sein soll. Zur Auswahl stehen 69 Geräusche: zehn berechnet der Browser, 59 liegen bei, vom Plattenkratzer über Trommelwirbel und „Ba-dum-tss“ bis zur Kasse. Unter „Ton“ hörst du sie an und ziehst sie in die Zeitleiste. Dort sind es Blöcke zum Verschieben, an beiden Rändern kürzbar, mit eigener Lautstärke. Alle sind frei verwendbar, auch gewerblich und ohne Namensnennung. Ohne Claude setzt ContentOS sie nach einfachen Regeln.

**Texte aus dem Gesprochenen.** Hast du frei gesprochen, schreibt Claude die Beschreibung aus dem, was du im fertigen Video wirklich sagst. Ab einer Minute Länge teilt Claude es auf Wunsch in Kapitel für YouTube ein. Änderst du den Schnitt, ziehen die Zeiten mit.

**Letzter Blick vor dem Posten.** ContentOS sieht und hört sich das fertige Video einmal an und sagt Bescheid, bevor es andere merken: kein oder leiser Ton, Stille am Anfang, schwarzes Bild, zu lang für Shorts, oder du hast den Schnitt danach noch geändert.

**Bildschirm aufnehmen.** Zeig am Computer, wovon du sprichst: Tipp bei der Aufnahme auf „Bildschirm dazu“, dann laufen Kamera und Bildschirm gemeinsam. Im Schnitt liegt der Bildschirm oben und du darunter. Schneidest du etwas heraus, fehlt es in beiden. Ohne Kamera nimmst du „Nur Bildschirm und Stimme“.

**Rauschen entfernen.** Lüfter, Rauschen und Brummen werden auf Wunsch leiser, leicht oder stark. Rauscht deine Aufnahme hörbar, schlägt ContentOS es von selbst vor. Gerechnet wird auf deinem Computer, die Aufnahme bleibt unverändert. Hall und laute Stimmen im Hintergrund bekommt es nicht weg.

**Keyframes.** Taste K setzt am Zeiger einen Keyframe für Zoom und Bildlage, ein zweiter weiter hinten macht daraus eine weiche Fahrt. In der Zeitleiste sind es Rauten zum Verschieben. Auch Deckkraft und Lautstärke der Aufnahme lassen sich so steuern. Grafiken und eigene Clips haben eigene Keyframes: auswählen, K drücken, Werte ändern. Mit S teilst du, mit Q fällt alles davor weg, mit W alles danach, jeweils bis zum nächsten Schnitt. Ein Stück ziehst du mit der Maus an eine andere Stelle, oder du nimmst Alt und die Pfeiltasten.

**Farben von selbst oder von Hand.** Ein Haken gleicht Helligkeit, Kontrast und Farbstich aus, damit Clips aus verschiedenen Räumen zusammenpassen. Dazu fünf fertige Farbstimmungen und Regler für Helligkeit, Kontrast, Sättigung und Wärme. Wer mehr will, nimmt Farbräder für Tiefen, Mitten und Lichter, Kurven oder lädt eine fertige Farbdatei (LUT, Endung `.cube`).

**Schnittvorlage aus einem Beispiel.** Dir gefällt, wie ein Video geschnitten ist? Zieh es unter „Look“ hinein, eine Bildschirmaufnahme reicht. ContentOS misst Tempo, Zoomsprünge, Übergänge, Untertitel, Pausen und Farben und macht daraus eine Vorlage für dein Projekt. Claude verfeinert sie auf Wunsch und hält sich beim Schneiden daran. Bild und Ton des Beispiels werden nicht übernommen.

**Sieben Looks**, zwölf Arten Untertitel, Farbstimmungen, Zooms, zehn Übergänge zwischen Clips und Geräusche. Speichern in 9:16, 4:5, 1:1 und 16:9, Tempo von 0,8 bis 1,5 ohne verstellte Stimme, dazu ein Schnittpaket für DaVinci mit Schnitt, Ausschnitt, Keyframes der Aufnahme, Untertiteln und den Farben als LUT. Jeder Clip mit Sprache kommt gleich laut heraus, so laut wie bei den Plattformen üblich.

**Merkt sich deine Namen.** Hat die Spracherkennung einen Namen oder ein Fachwort falsch verstanden, berichtigst du es einmal per Doppelklick und tippst auf „Immer so schreiben“. Ab dann stimmt es in jedem Video des Projekts.


**Posten ohne Abtippen.** Ein Text für alle oder eigene Texte je Kanal, Bausteine für Wiederkehrendes, Titelbild aus dem Video. Ein Klick kopiert den passenden Text und öffnet den Kanal. Auf dem Mac schickst du das fertige Video per AirDrop direkt aufs Handy.

**Zahlen ohne Abtippen.** Instagram, Facebook, TikTok und YouTube geben dir deine Zahlen als Datei. Zieh sie unter „Zahlen“ in „Datei einlesen“: ContentOS erkennt die Spalten, findet die passenden Posts und zeigt dir die Zuordnung, bevor es etwas einträgt. Die Datei bleibt auf deinem Computer.

**Aus Kommentaren werden Ideen.** Kopier die Kommentare unter einem Post und füg sie in ContentOS ein. Es sucht die Fragen und Wünsche heraus, zählt gleiche zusammen und macht daraus Ideen mit fertiger Gliederung. Im Schnitt steht der Kommentar schon in der Sprechblase.

**Dashboards.** Unter „Zahlen“ siehst du alle Kanäle nebeneinander oder jeden für sich: Follower, Aufrufe, Reaktionen, beste Posts, für 30 Tage, 90 Tage oder alles. Die Zahlen kommen aus den Dateien der Plattformen, aus Screenshots oder direkt von TikTok und YouTube.

**Auf einen Blick.** Neben jedem Kanal steht sein Logo oder ein schlichtes Zeichen: im Plan, beim Posten, in den Zahlen und auf der Handyseite. Das Claude-Zeichen zeigt, wo Claude mitarbeitet.

**TikTok verbinden.** In den Einstellungen unter „Kanäle“ führt dich ContentOS durch die Einrichtung. Danach holt es Follower, Aufrufe, Likes, Kommentare und Geteilt von selbst und schickt ein fertiges Video als Entwurf an deine TikTok-App. Gepostet wird dort, von dir. Du brauchst dafür eine eigene, kostenlose App bei TikTok im Testmodus. Schlüssel und Anmeldung bleiben auf deinem Computer. Mit einem echten TikTok-Konto ist das noch nicht ausprobiert.

**YouTube verbinden.** Ebenfalls unter „Kanäle“. Danach holt ContentOS Abonnenten, Aufrufe, Likes, Kommentare, Geteilt und die Sehdauer: wie lange ein Video angesehen wird, wie viel Prozent davon und wie viele Stunden zusammen. Beim Posten lädst du das fertige Video direkt hoch. Vorgabe ist privat. Du kannst es auch zum Termin des Posts planen, YouTube veröffentlicht es dann von selbst. Claude kann nichts hochladen. Du brauchst dafür ein eigenes, kostenloses Google-Projekt im persönlichen Modus. Schlüssel und Anmeldung bleiben auf deinem Computer. Mit einem echten YouTube-Kanal ist das noch nicht ausprobiert.

**Erinnert dich ans Posten.** Zur geplanten Zeit meldet sich ContentOS, solange es offen ist. Der Plan als Kalenderdatei enthält Erinnerungen fürs Handy. Beides steht in den Einstellungen.

**Auch bei kaputter Festplatte.** In den Einstellungen unter „Sicherung“ wählst du eine externe Festplatte oder deinen Ordner von OneDrive, iCloud, Google Drive oder Dropbox. Dorthin kopiert ContentOS von selbst Posts, Bilder, Aufnahmen und fertige Videos. Auf einem neuen Computer holst du alles beim ersten Start mit „Aus Kopie holen“ zurück.

**Nichts ist gleich weg.** Gelöschte Posts und Projekte liegen 30 Tage im Papierkorb, zu finden in den Einstellungen unter „Sicherung“ oder über die Suche. Ein Klick holt sie samt Aufnahmen zurück.

**Drumherum:** Ideen, Formate, Skripte mit Teleprompter, Plan, Karussells, Zahlen und Erkenntnisse, pro Projekt getrennt.

**Auf mehreren Geräten.** Mit einem eigenen, kostenlosen Supabase-Projekt siehst du dieselben Projekte, Posts und Schnitte auf all deinen Computern. Ohne Internet arbeitest du weiter, später wird nachgeholt. Haben zwei Geräte dasselbe geändert, fragt ContentOS dich.

### Spracherkennung

Beim ersten Mal lädt der Browser einmalig das Modell Whisper von Hugging Face, etwa 0,6 GB. Danach läuft alles auf deinem Computer und auch ohne Internet. Dein Ton wird nirgends hingeschickt. Schnell ist es mit Chrome oder Edge und einer normalen Grafikkarte, zum Beispiel auf jedem Mac mit Apple-Chip. Ohne sie nimmt ContentOS ein kleineres Modell, das langsamer ist und etwas mehr Fehler macht.

## Mit Claude verbinden

In ContentOS: **Einstellungen**, **Claude und vidIQ**, **Verbinden**. Das trägt ContentOS bei Claude Desktop und Claude Code ein. Danach Claude Desktop ganz beenden und neu starten.

Dann kannst du im Chat zum Beispiel sagen:

- „Was steht diese Woche in ContentOS an?“
- „Schreib das Skript für den Post am Donnerstag.“
- „Leg aus dieser Idee drei Posts für mein Projekt an.“
- „Schneide mein aktuelles Video knackiger und blende die Zahlen ein.“
- „Mach aus dem Skript ein Video nur aus Grafiken.“

Änderungen erscheinen sofort in der Oberfläche. ContentOS muss dafür nicht laufen. Claude kann nichts löschen und nichts veröffentlichen.

Von Hand geht es auch. „Konfiguration kopieren“ liefert den Eintrag für `claude_desktop_config.json`. Für Claude Code:

```
claude mcp add contentos --scope user -- node /Pfad/zu/ContentOS/src/mcp.js
```

Andere Programme mit MCP erreichen ContentOS unter `http://localhost:4870/mcp`, solange es läuft.

## Mehrere Geräte verbinden

Freiwillig. In ContentOS: **Einstellungen**, **Konto und Geräte**, **Einrichten**. Die Anleitung führt dich einmal durch die Einrichtung bei [Supabase](https://supabase.com). Auf jedem weiteren Computer fügst du nur den Verbindungscode ein und gibst dein Passwort ein.

**Handy.** Eine kleine Seite fürs Handy zeigt deinen Plan, hält Ideen fest, kopiert fertige Texte und hakt Gepostetes ab, auch ohne Internet. In ContentOS unter **Einstellungen**, **Konto und Geräte**, **Weiteres Gerät verbinden** erscheint ein QR-Bild, sobald die Seite im Netz steht: scannen, Passwort eingeben, fertig. Geschnitten und geschrieben wird weiter am Computer.

Jeder verwaltet sein eigenes Supabase-Projekt, es gibt keinen gemeinsamen Dienst. Das kostenlose Projekt schläft nach einer Woche ohne Nutzung ein, ContentOS sagt dir dann, was zu tun ist. Wie der Abgleich arbeitet und wer was sehen kann, steht in [docs/ABGLEICH.md](docs/ABGLEICH.md).

## Wo liegen meine Inhalte?

Im Ordner `ContentOS-Daten` in deinem Benutzerordner (Mac: `/Users/<du>`, Windows: `C:\Users\<du>`), eine JSON-Datei pro Post. Der Ordner liegt absichtlich außerhalb des Repos, damit nichts Privates auf GitHub landet.

- `verlauf` enthält einen Stand pro Tag, 30 Tage lang, dazu deine Bilder. Zurückholen geht in den Einstellungen unter „Sicherung“. Ist eine Datei beschädigt, sagt ContentOS dir das.
- `papierkorb` enthält Gelöschtes, ebenfalls 30 Tage. Ansehen und zurückholen geht in den Einstellungen unter „Sicherung“. Ändern du und Claude gleichzeitig dasselbe Feld, gilt deine Fassung und der Stand davor landet auch dort.
- `aufnahmen` enthält pro Post, was du in ContentOS aufgenommen hast, und das zuletzt gespeicherte fertige Video. Schon während der Aufnahme wird mitgeschrieben: Bricht etwas ab, fehlt höchstens etwa die letzte Sekunde. Verworfenes liegt 30 Tage im Papierkorb. Wie viel Platz das belegt, steht in den Einstellungen unter „Sicherung“.
- Der tägliche Stand in `verlauf` enthält keine Videos. Mit den Videos sichert dich die zweite Kopie: Sie liegt im gewählten Ordner unter `ContentOS-Sicherung`, ein Unterordner pro Computer. Was du hier löschst, bleibt dort noch 30 Tage. Ist die Festplatte abgezogen, geht es beim nächsten Anschließen weiter, nach einer Woche ohne Kopie warnt ContentOS. Videos, die du von deinem Computer ausgewählt hast, bleiben, wo sie sind, und sind nicht dabei.
- Videos, die du auswählst, werden nicht kopiert. Chrome merkt sich nur, wo sie liegen. Verschiebst du sie, wählst du sie neu aus, der Schnitt bleibt gespeichert.

Anderer Ort: Umgebungsvariable `CONTENTOS_DATA`. Anderer Port: `CONTENTOS_PORT`.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `app` | Oberfläche ohne Framework. `local.js` verbindet sie mit dem Server. |
| `app/clipsuche.js`, `src/clips.js` | Suche nach freien Clips bei Pexels und Pixabay |
| `app/hilfe.js` | Geräusche, Ideen für Clips, automatische Farben |
| `app/tonspur.js` | Geräusche als Blöcke in der Zeitleiste |
| `app/medienablage.js` | Mehrere Videos importieren und in die Zeitleiste ziehen |
| `app/keyframes.js` | Keyframes für Aufnahme, Grafiken und Clips |
| `app/farbe.js` | Farbräder, Kurven und Farbdateien (LUT) |
| `app/sprachen.js` | Untertitel als Datei und in anderen Sprachen |
| `app/kapitel.js` | Texte aus dem Gesprochenen, Kapitel für YouTube |
| `app/blick.js` | Prüft das fertige Video vor dem Posten |
| `app/bildschirm.js` | Bildschirm aufnehmen |
| `app/stimme.js` | Entfernt Rauschen aus der Stimme |
| `app/vorbild.js` | Misst ein Beispielvideo und macht daraus eine Schnittvorlage |
| `app/gesicht.js` | Findet das Gesicht in der Aufnahme |
| `app/edit.js` | Schnittregeln, gemeinsam für Oberfläche und Claude |
| `app/merge.js` | Führt gleichzeitige Änderungen zusammen, gemeinsam für Oberfläche und Server |
| `app/cut.js`, `app/demux.js` | Bild, Ton und Export |
| `app/logos.js` | Logos der Plattformen und von Claude, auch für die Handyseite |
| `app/luecken.js` | Themen und Formate gekreuzt, alte Posts wieder aufgreifen |
| `app/kooperationen.js` | Absprachen und Werbekennzeichnung |
| `app/kurzvideos.js` | Aus einem langen Video mehrere kurze |
| `app/muster.js` | Vergleicht Posts miteinander und prüft auf Zufall |
| `app/mediakit.js` | Eine Seite für Firmen als PDF oder Bild |
| `app/dashboard.js` | Zahlen: alle Kanäle im Vergleich und einzeln |
| `src/tiktok.js`, `app/tiktok.js` | TikTok: anmelden, Zahlen holen, Entwurf schicken |
| `src/youtube.js`, `app/youtube.js` | YouTube: anmelden, Zahlen und Sehdauer holen, hochladen und planen |
| `app/import.js`, `app/importui.js` | Zahlen aus Dateien der Plattformen einlesen |
| `app/motion.js`, `app/szenen.js`, `app/sfx.js` | Grafiken, weitere Vorlagen und Geräusche |
| `app/film.js`, `app/filmui.js` | Video nur aus Grafiken: Regeln (gemeinsam mit dem Server) und Oberfläche |
| `app/suche.js` | Reihenfolge der Treffer in der Suche |
| `app/erinnern.js` | Erinnerung zur geplanten Zeit |
| `app/papierkorb.js`, `src/papierkorb.js` | Gelöschtes ansehen und zurückholen |
| `src/neues.js` | Fragt bei GitHub, ob es eine neue Version gibt |
| `app/medien.js`, `src/medien.js` | Aufnahmen und fertige Videos als Dateien ablegen und wiederfinden |
| `app/ears.js` | Spracherkennung |
| `app/anfaenge.js` | Mehrere Anfänge für dasselbe Video testen |
| `app/fassungen.js` | Fassungen im Schnitt merken und zurückholen |
| `app/skriptcheck.js` | Skript-Check und eigenes Sprechtempo |
| `app/bot.js` | Claude-Leiste in der App |
| `app/kommentare.js` | Aus Kommentaren werden Ideen |
| `app/start.js` | Geführter Start und „Erste Schritte“ |
| `desktop` | Hülle für die App unter Windows und auf dem Mac (Electron) und Bauplan für die Installer |
| `src/server.js` | Lokaler Server, nur auf diesem Computer erreichbar |
| `src/store.js` | Dateien lesen und schreiben, Verlauf, Papierkorb |
| `src/claude.js` | Startet Claude Code für die Knöpfe, ohne Zugriff auf deine Dateien |
| `src/sync.js`, `src/cloud.js`, `app/konto.js`, `supabase` | Konto und Abgleich zwischen Geräten |
| `src/mcp.js` | MCP-Server mit den Werkzeugen für Claude |
| `test` | `npm test` für Server und Regeln, `browser.mjs` für die wichtigsten Wege in einem echten Chrome, dazu `sprache.mjs` für den ganzen Weg auf einem echten Mac |
| `test/desktop.mjs` | Prüft die installierte App unter Windows und auf dem Mac |
| `docs/AUFGABEN.md` | Was als Nächstes gebaut wird |
| `CLAUDE.md` | Regeln und Hinweise für Claude Code |

### Desktop-App selbst bauen

```
cd desktop
npm install
npm start        # App ohne Installer starten
npm run build    # Installer bauen, liegt danach in desktop/fertig
```

Veröffentlichen: Version in `package.json` erhöhen, nach `main` bringen, dann auf GitHub unter [Releases](https://github.com/leipdi/ContentOS/releases/new) eine Veröffentlichung mit einer Marke wie `v5.1.0` anlegen. GitHub baut und prüft die Dateien für Windows und Mac und hängt sie nach ein paar Minuten an.

Die Knöpfe nutzen dein eigenes Claude-Abo über Claude Code. Das ist für deine persönliche Nutzung gedacht. Wenn du ContentOS anderen anbieten willst, brauchen die einen eigenen Zugang oder du einen API-Schlüssel.

## Fremde Teile

Die Gesichtserkennung nutzt den Merkmalsbaum von [pico](https://github.com/nenadmarkus/pico) (Nenad Markuš, MIT-Lizenz, siehe `app/gesicht/LIZENZ.txt`).

Die Geräusche in `app/geraeusche` stammen aus [SFX Kit](https://github.com/wyzowl/sfx-kit) (Wyzowl) und [SoundKit](https://github.com/soundza/soundkit) (Soundza), beide CC0. Die Liste steht in `app/geraeusche/LIZENZ.txt`.

## Marken

Die Logos von Instagram, Facebook, Threads, YouTube, LinkedIn, X, Pinterest und Claude sind Marken ihrer Eigentümer. Sie stehen hier nur, um die jeweilige Plattform zu bezeichnen. ContentOS gehört zu keinem dieser Anbieter und wird von keinem unterstützt. Die Formen stammen aus [Simple Icons](https://simpleicons.org).
