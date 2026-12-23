# Wie der Abgleich zwischen Geräten funktioniert

Kurz: Jeder Computer behält seine eigenen Dateien. Das Konto ist der Treffpunkt, an dem sie Änderungen austauschen. Fällt das Internet aus, arbeitest du normal weiter.

## Drei Fassungen statt zwei

Sieht ein Post auf zwei Geräten verschieden aus, muss man wissen, **wer** etwas geändert hat. Deshalb merkt sich ContentOS zu jedem Eintrag auch den letzten gemeinsamen Stand:

| gemeinsamer Stand | dieses Gerät | Konto | Ergebnis |
| --- | --- | --- | --- |
| Titel „Alt“ | „Neu“ | „Alt“ | Hier wurde geändert: „Neu“ wird hochgeladen |
| Titel „Alt“ | „Alt“ | „Neu“ | Dort wurde geändert: „Neu“ kommt hierher |
| Titel „Alt“ | „A“ | „B“ | Beide haben geändert: ContentOS fragt dich |

Das passiert Feld für Feld. Schreibst du am PC den Titel und am Laptop den Text, bleibt beides. Im Skript geht es sogar Abschnitt für Abschnitt. Nur einen Videoschnitt mischt ContentOS nie, weil Wörter, Stellen und Grafiken zusammengehören.

Bei gemessenen Zahlen (Follower, Aufrufe, Likes) fragt ContentOS nicht nach. Haben zwei Geräte sie kurz nacheinander geholt, gilt die höhere. Beim nächsten Holen stimmt sie ohnehin wieder.

## Wer zuerst kommt

Jeder Eintrag im Konto hat eine Nummer, die beim Schreiben hochzählt. Ein Gerät schreibt nur, wenn die Nummer noch die ist, die es kennt. War ein anderes schneller, wird das Schreiben abgewiesen, die neue Fassung geholt und wieder zusammengeführt. Uhrzeiten spielen keine Rolle, eine falsch gestellte Uhr richtet also nichts an.

## Löschen

Gelöschtes hinterlässt im Konto eine leere Zeile, damit die anderen Geräte davon erfahren. Dort landet der Eintrag im Papierkorb und bleibt 30 Tage.

- Hat ein anderes Gerät am gelöschten Eintrag weitergearbeitet, bleibt er erhalten.
- Fehlt nur die Datei, ohne dass du in ContentOS gelöscht hast, holt der Abgleich sie zurück.

## Wer kann was sehen?

- Die Daten liegen in deinem eigenen Supabase-Projekt. Die Datenbank selbst prüft bei jeder Zeile, ob sie dir gehört. Die Regeln stehen in `supabase/schema.sql`.
- Der „Publishable key“ ist öffentlich und öffnet allein nichts. Entscheidend ist dein Passwort. ContentOS speichert es nicht, nur einen Ausweis, der sich erneuert. Er liegt in `.contentos` in deinem Benutzerordner. Wer Zugriff auf dein Benutzerkonto am Computer hat, kommt auch an diesen Ausweis.
- Gerät verloren? In den Einstellungen unter „Passwort und Sicherheit“ meldest du alle anderen Geräte ab oder änderst dein Passwort. Ein Ausweis, der schon ausgestellt ist, gilt noch höchstens eine Stunde.
- Die Inhalte sind auf dem Weg verschlüsselt. In der Datenbank kann sie lesen, wer Zugang zu deinem Supabase-Konto hat, also du und technisch auch Supabase.
- Neben dem Inhalt wird nur der Name deines Computers gespeichert, damit du bei einer Frage weißt, woher die andere Fassung kommt.

## Was nicht mitkommt

Videos und Aufnahmen. Den Schnitt siehst du überall, das Video wählst du auf dem anderen Gerät noch einmal aus.

Der Grund ist der Platz: Im kostenlosen Tarif von Supabase sind [1 GB Dateien und höchstens 50 MB pro Datei](https://supabase.com/pricing) enthalten (Stand Dezember 2026). Das füllen wenige Videos. Gegen eine kaputte Festplatte hilft die zweite Kopie in den Einstellungen unter „Sicherung“, sie braucht kein Supabase.

## Das Handy

Die Handyseite ist eine einfache Webseite ohne eigenen Server. Sie besteht nur aus Programmteilen, Inhalte stehen dort keine. Nach der Anmeldung holt dein Handy die Inhalte direkt aus deinem Supabase-Projekt.

- Der QR-Code öffnet die Seite und bringt Adresse, öffentlichen Schlüssel und E-Mail mit. Dieser Teil steht hinter dem `#` und wird vom Browser nie an die Webseite geschickt. Dein Passwort gibst du selbst ein, es wird nicht gespeichert.
- Das Handy merkt sich den letzten Stand, damit du ihn auch ohne Internet siehst. Was du änderst, wartet dort und wird einzeln auf den neuesten Stand im Konto angewendet. Löschen kann das Handy nichts.
- Der Ausweis für die Anmeldung und dieser Stand liegen im Speicher des Browsers. Wer dein entsperrtes Handy hat, kommt daran. Abmelden löscht beides.
- Auf dem iPhone vergisst Safari Webseiten nach etwa einer Woche ohne Besuch. Mit ContentOS auf dem Startbildschirm passiert das nicht.
- Alle Seiten unter derselben Adresse `….github.io` teilen sich den Speicher des Browsers. Veröffentliche dort also keine fremden Programme.

## Wo steht was?

| Datei | Aufgabe |
| --- | --- |
| `supabase/schema.sql` | Tabellen, Zugriffsregeln, Bilderspeicher |
| `src/cloud.js` | Anmelden und Anfragen an Supabase |
| `src/sync.js` | Der Abgleich: holen, zusammenführen, hochladen |
| `app/merge.js` | Drei Fassungen vergleichen (`three`) |
| `app/konto.js` | Einrichten, Anmelden, Fragen bei zwei Fassungen |
| `handy/` | Die Handyseite, `daten.js` holt und ändert, `handy.js` zeigt an |
| `app/qr.js` | Zeichnet das QR-Bild |
| `ContentOS-Daten/.abgleich` | Letzter gemeinsamer Stand, eine Datei pro Eintrag |

Geprüft wird das in `test/abgleich.js` mit nachgestellten Geräten, auch zufällig und mit abbrechender Verbindung, und in `test/konto.mjs` mit einem echten Supabase.
