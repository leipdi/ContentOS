// Gemeinsame Grundlagen für Oberfläche und Server (der Server liest diese Datei in src/shared.js ein).
// Nur reine Daten: Kanäle, Arbeitsschritte, Formate, Schriften, Projektvorlagen.
// Kanal-Katalog. Eigene Kanäle kommen aus den Einstellungen dazu (config/main). Farben fest pro Platz, damit Diagramme stabil bleiben
const CATALOG={instagram:["Instagram","https://business.facebook.com/latest/content_calendar","Meta Business Suite"],youtube:["YouTube","https://studio.youtube.com/","YouTube Studio"],tiktok:["TikTok","https://www.tiktok.com/tiktokstudio/upload","TikTok Studio"],linkedin:["LinkedIn","https://www.linkedin.com/feed/","LinkedIn"],facebook:["Facebook","https://business.facebook.com/latest/content_calendar","Meta Business Suite"],threads:["Threads","https://www.threads.net/","Threads"],x:["X","https://x.com/compose/post","X"],pinterest:["Pinterest","https://www.pinterest.com/pin-creation-tool/","Pinterest"],podcast:["Podcast","",""],newsletter:["Newsletter","",""],blog:["Blog","",""]};
const ST=[["idee","Idee"],["skript","Skript steht"],["dreh","Gedreht"],["schnitt","Geschnitten"],["bereit","Bereit"],["live","Gepostet"]];
const FMT=[
{id:"mythos",name:"Mythos und Fakt",use:"Räumt mit einem Irrtum auf. Bringt oft Kommentare, weil Leute widersprechen wollen.",m:"mythos",b:[["Hook",3,"Den Irrtum als klare Behauptung sagen"],["Warum alle das glauben",5,"Ein Satz, in dem man sich wiederfindet"],["Was stimmt",12,"Ein Beispiel statt Theorie"],["So machst du es",7,"Eine Sache zum Nachmachen"],["Frage",3,"Woran hast du bisher geglaubt?"]]},
{id:"drei",name:"Drei Dinge",use:"Schnell gedreht und leicht zu speichern. Gut für Tage mit wenig Zeit.",m:"liste",b:[["Hook",3,"Die Zahl und das Ergebnis nennen"],["Erstens",7,"Das Einfachste zuerst"],["Zweitens",7,"Kurz zeigen, nicht nur sagen"],["Drittens",9,"Das Überraschendste zum Schluss"],["Aufforderung",3,"Speichern oder ergänzen lassen"]]},
{id:"build",name:"Bau-Update",use:"Zeigt ein echtes Projekt im Entstehen. Braucht keine perfekten Bilder, nur einen ehrlichen Stand.",m:"zahl",b:[["Hook",3,"Das Problem oder das Ergebnis zeigen"],["Stand",7,"Was ist seit dem letzten Mal passiert?"],["Was schiefging",10,"Der ehrlichste Teil"],["Lösung",12,"Bildschirm oder Objekt zeigen"],["Nächster Schritt",5,"Was kommt als Nächstes, und warum dranbleiben?"]]},
{id:"tutorial",name:"Anleitung in drei Schritten",use:"Löst ein konkretes Problem. Wird oft gesucht und gespeichert.",m:"liste",b:[["Hook",3,"Das fertige Ergebnis zuerst zeigen"],["Was du brauchst",5,"Kurz halten"],["Schritt 1",10,""],["Schritt 2",10,""],["Schritt 3",10,""],["Ergebnis",5,"Vorher und nachher nebeneinander"]]},
{id:"test",name:"Test mit Wertung",use:"Serie mit festem Aufbau: immer dieselben Kategorien, jedes Mal ein anderer Ort, ein anderes Produkt oder eine andere Methode.",m:"wertung",b:[["Hook",3,"Was du testest, aus dem besten Winkel"],["Erste Kategorie",8,"Nah ran und ausprobieren"],["Zweite Kategorie",7,"Der Unterschied zu anderen"],["Stimme von außen",6,"Jemanden vor Ort oder Nutzer fragen"],["Wertung",5,"Punkte von 10 pro Kategorie"],["Aufforderung",3,"Was soll als Nächstes getestet werden?"]]},
{id:"szene",name:"Kurze Szene",use:"Eine Situation, die jeder kennt, ohne Erklärung. Kürzestes Format, gut zum Teilen.",m:"hook",b:[["Situation",3,"Text im Bild: Wenn du …"],["Steigerung",6,"Es wird schlimmer oder lustiger"],["Auflösung",5,"Ein Blick, ein Schnitt, fertig"]]},
{id:"pov",name:"Stimmung mit Text",use:"Ein Gang, ein Ort, ein Satz im Bild. Kein Sprechen nötig, in zehn Minuten gedreht.",m:"hook",b:[["Satz im Bild",4,"Stell dir vor: …"],["Weg oder Ort",6,"Eine ruhige Aufnahme aus deiner Sicht, Originalton"],["Letztes Bild",3,"So enden, dass es wieder von vorn passt"]]},
{id:"serie",name:"Tag 1 von …",use:"Eine Herausforderung mit festem Ende. Jede Folge macht neugierig auf die nächste.",m:"zahl",b:[["Hook",3,"Tag X von Y, und das Ziel"],["Was heute passiert ist",12,"Zeigen statt erzählen"],["Zahl des Tages",5,"Ein ehrlicher Messwert"],["Morgen",4,"Was als Nächstes kommt"]]},
{id:"antwort",name:"Antwort auf einen Kommentar",use:"Beantwortet eine echte Frage. Du weißt schon, dass sie jemanden interessiert.",m:"kommentar",b:[["Frage",3,"Vorlesen und als Sprechblase zeigen"],["Kurze Antwort",5,"Ein Satz, ohne Umweg"],["Warum",10,"Ein Beispiel oder kurz zeigen"],["Nächste Frage",3,"Was willst du noch wissen?"]]},
{id:"karussell",name:"Karussell, ohne Dreh",use:"Folien für Instagram. Du schreibst nur, die Bilder entstehen im Look deines Projekts.",m:"liste",kar:true,b:[["Titelfolie",0,"Ein Satz, der zum Wischen bringt"],["Punkt 1",0,"Ein Gedanke pro Folie"],["Punkt 2",0,""],["Punkt 3",0,""],["Punkt 4",0,""],["Letzte Folie",0,"Speichern, teilen oder antworten lassen"]]},
{id:"lang",name:"YouTube-Video",use:"Für Themen, die mehr als eine Minute brauchen. Liefert Material für mehrere Shorts.",m:"hook",b:[["Hook",20,"Was bekommt man am Ende?"],["Ausgangslage",60,"Warum das Thema gerade zählt"],["Punkt 1",120,""],["Punkt 2",120,""],["Punkt 3",120,""],["Fazit",40,"Ein Satz zum Mitnehmen"],["Nächstes Video",20,"Auf ein passendes Video verweisen"]]}];
const FONTS=["Schibsted Grotesk","Bricolage Grotesque","DM Sans","Anton","Archivo Black"];
const TPL_PROJ=[
{id:"person",n:"Personal Brand",d:"Du als Person: Wissen, Projekte, Meinung",tone:"Direkt, ehrlich, wie im Gespräch mit einem Freund",pillars:["Was ich weiß: Praktisches aus meinem Fach","Was ich mache: Projekte im Entstehen","Was ich gelernt habe: Fehler und Erkenntnisse"],ideas:["Was ich heute anders machen würde", "Woran ich gerade arbeite und warum", "Eine Frage, die mir ständig gestellt wird"]},
{id:"marke",n:"Marke oder Produkt",d:"Ein Unternehmen, eine App, ein Shop",tone:"Freundlich, klar, ohne Werbesprache",pillars:["Problem und Lösung: Wobei wir helfen","Hinter den Kulissen: Wie es entsteht","Kunden und Community: Echte Situationen","Wissen: Nützliches rund ums Thema"],ideas:["Das Problem, das wir jeden Tag lösen", "So entsteht unser Produkt in 30 Sekunden", "Der häufigste Irrtum über unser Thema"]},
{id:"lokal",n:"Lokales Geschäft",d:"Café, Studio, Praxis, Handwerk",tone:"Herzlich und nahbar, mit Bezug zum Ort",pillars:["Vor Ort: Alltag und Menschen","Handwerk: So entsteht, was wir machen","Tipps: Fragen, die Kunden oft stellen"],ideas:["So sieht es bei uns vor dem Öffnen aus", "Ein Handgriff, den sonst niemand sieht", "Die Frage, die Kunden am häufigsten stellen"]},
{id:"verein",n:"Verein oder Community",d:"Sport, Kultur, Ehrenamt, Gruppe",tone:"Einladend, begeistert, auf Augenhöhe",pillars:["Mitmachen: Termine und Einladungen","Menschen: Wer dabei ist und warum","Momente: Was gerade passiert ist"],ideas:["Warum ich hier dabei bin", "So läuft ein ganz normaler Abend bei uns", "Drei Dinge, die Neue oft nicht wissen"]},
{id:"serie",n:"Kanal oder Serie",d:"Ein Thema, feste Folgen",tone:"Neugierig und erzählend",pillars:["Folgen: Das Hauptformat","Ausschnitte: Kurze Stücke aus Folgen","Fragen: Aus den Kommentaren"],ideas:["Folge 1: Darum geht es hier", "Die Frage, mit der alles angefangen hat", "Was ich in dieser Serie herausfinden will"]},
{id:"leer",n:"Leer anfangen",d:"Alles selbst festlegen",tone:"",pillars:[],ideas:["Warum ich hiermit anfange", "Ein Fehler, den ich nicht noch einmal mache", "Eine Frage, die mir oft gestellt wird"]}];

// Grafiken fürs Video. Diese Liste nutzen die Motion-Seite, der Schnitt und Claude über MCP.
// Felder: [Kennung, Beschriftung, Eingabe, Beispiel]. mode: "voll" ersetzt das Bild, "ueber" liegt über dem Video. scrim: wie stark das Video dahinter abgedunkelt wird
// Vorlagen mit eigenem Bild kann nur die Person füllen, nicht Claude
const needsPic=t=>t.fields.some(f=>f[2]==="image");
// So viele Sekunden braucht man mindestens, um eine Grafik zu lesen. mark wiederholt nur ein Wort aus dem Text
const readMin=(t,v)=>{const n=t.fields.filter(([k,,ty])=>k!=="mark"&&(ty==="input"||ty==="textarea")).reduce((a,[k])=>a+String(v[k]||"").split(/\s+/).filter(x=>/[\p{L}\p{N}]/u.test(x)).length,0);return Math.min(9,Math.round((n/3.2+.8)*10)/10)};
const GFX={
hook:{name:"Hook-Titel",g:"Text",dur:3,mode:"ueber",scrim:.45,snd:"wusch",use:"Kernsatz groß im Bild, ein Wort markiert",fields:[["text","Text","textarea","Das macht jeder falsch"],["mark","Markiertes Wort","input","falsch"]]},
wort:{name:"Wort für Wort",g:"Text",dur:3.5,mode:"voll",snd:"tick",use:"Kurzer Satz, Stück für Stück bildfüllend. Stücke mit Zeilenumbruch trennen",fields:[["text","Eine Zeile pro Bild","textarea","Nicht\nmehr\nposten.\nBesser\nposten."]]},
plakat:{name:"Plakat",g:"Text",dur:3.5,mode:"voll",snd:"wusch",use:"Kurze, starke Aussage. Jede Zeile füllt die ganze Breite, ein Wort ist hervorgehoben",fields:[["text","Eine Zeile pro Reihe","textarea","Mach es\neinfach\nfertig"],["mark","Hervorgehobenes Wort","input","einfach"]]},
zitat:{name:"Zitat",g:"Text",dur:4,mode:"voll",snd:"wusch",use:"Eine Aussage mit Namen",fields:[["text","Zitat","textarea","Fertig ist besser als perfekt."],["sub","Von wem","input",""]]},
textstelle:{name:"Textstelle",g:"Text",dur:5,mode:"voll",snd:"wusch",use:"Absatz auf Papier, wichtige Stellen werden mit Textmarker angestrichen. Für Belege, Artikel und Definitionen",fields:[["text","Text","textarea","Wer jede Woche ein Video zeigt, lernt schneller als jemand, der ein Jahr lang plant."],["mark","Anstreichen, eine Stelle pro Zeile","textarea","jede Woche ein Video\nlernt schneller"],["sub","Quelle","input",""]]},
laufband:{name:"Laufband",g:"Text",dur:4,mode:"ueber",scrim:0,snd:"wusch",use:"Zwei Bänder mit laufendem Text schräg im Bild, für Ankündigungen",fields:[["text","Text","input","Neue Folge"]]},
punkt:{name:"Kapitel",g:"Text",dur:2.5,mode:"ueber",scrim:0,snd:"plopp",use:"Nummer und kurzer Titel oben im Bild, für Aufzählungen und neue Abschnitte",fields:[["num","Nummer","input","1"],["text","Titel","input","Fang mit dem Ergebnis an"]]},
bauch:{name:"Bauchbinde",g:"Text",dur:4,mode:"ueber",scrim:0,snd:"wusch",use:"Name und Funktion einer Person",fields:[["text","Name","input","Dein Name"],["sub","Zusatz","input","Was du machst"]]},
zahl:{name:"Zahl",g:"Zahlen",dur:3,mode:"ueber",scrim:.5,snd:"zaehler",use:"Eine einzelne Zahl, die hochzählt",fields:[["num","Zahl","input","30"],["unit","Einheit","input","Tage"],["text","Text dazu","input","so lange habe ich getestet"]]},
balken:{name:"Balken",g:"Zahlen",dur:4.5,mode:"voll",snd:"wusch",use:"Zwei bis sechs Werte vergleichen",fields:[["text","Titel","input","Aufrufe pro Post"],["items","Name und Wert, einer pro Zeile","textarea","Mit Pausen 420\nOhne Pausen 1350"],["unit","Einheit","input",""]]},
kurve:{name:"Kurve",g:"Zahlen",dur:4.5,mode:"voll",snd:"wusch",use:"Entwicklung über die Zeit",fields:[["text","Titel","input","Follower"],["items","Zeitpunkt und Wert, einer pro Zeile","textarea","Jan 120\nFeb 180\nMär 260\nApr 240\nMai 510"],["unit","Einheit","input",""]]},
wertung:{name:"Wertung",g:"Zahlen",dur:5,mode:"voll",snd:"wusch",use:"Punkte von 10 in mehreren Kategorien mit Gesamtnote",fields:[["text","Titel","input","Der Test"],["items","Kategorie und Punkte von 10, eine pro Zeile","textarea","Qualität 8\nPreis 6\nBedienung 9"]]},
countdown:{name:"Countdown",g:"Zahlen",dur:3,mode:"ueber",scrim:.4,snd:"tick",use:"Zählt herunter, eine Sekunde pro Zahl",fields:[["num","Von","input","3"]]},
anteil:{name:"Anteil",g:"Zahlen",dur:4,mode:"voll",snd:"plopp",use:"So viele von so vielen, als Menschen oder als Ring mit Prozent",fields:[["num","So viele","input","7"],["of","Von","input","10"],["text","Text dazu","input","schauen ohne Ton"],["art","Darstellung","select:Menschen,Ring","Menschen"]]},
rangliste:{name:"Rangliste",g:"Zahlen",dur:5,mode:"voll",snd:"plopp",use:"Zwei bis sechs Plätze, vom letzten bis zum ersten. Platz 1 steht in der ersten Zeile",fields:[["text","Titel","input","Meine Top 4"],["items","Platz 1 zuerst, eine Zeile pro Platz","textarea","Gutes Licht\nRuhiger Ton\nKurze Sätze\nTeure Kamera"]]},
bon:{name:"Kassenbon",g:"Zahlen",dur:5,mode:"voll",snd:"zaehler",use:"Kosten oder Zeiten untereinander, unten zählt die Summe hoch",fields:[["text","Titel","input","Mein Setup"],["items","Name und Wert, einer pro Zeile","textarea","Mikrofon 49\nStativ 25\nLicht 30"],["unit","Einheit","input","€"],["sub","Beschriftung der Summe","input","Summe"]]},
liste:{name:"Liste",g:"Aufbau",dur:5,mode:"voll",snd:"plopp",use:"Zwei bis sechs kurze Punkte mit Haken",fields:[["text","Titel","input","3 Dinge"],["items","Punkte, einer pro Zeile","textarea","Hook zuerst\nPausen raus\nFrage am Ende"]]},
schritte:{name:"Schritte",g:"Aufbau",dur:5,mode:"voll",snd:"plopp",use:"Ablauf in fester Reihenfolge, als Weg von oben nach unten",fields:[["text","Titel","input","So geht's"],["items","Schritte, einer pro Zeile","textarea","Idee aufschreiben\nEinmal aufnehmen\nPausen raus\nPosten"]]},
zeitstrahl:{name:"Zeitstrahl",g:"Aufbau",dur:6,mode:"voll",snd:"wusch",use:"Stationen einer Geschichte, die Kamera fährt von Jahr zu Jahr",fields:[["text","Titel","input",""],["items","Zeitpunkt und Ereignis, eine Zeile pro Station","textarea","2022 Erste Idee\n2023 Alles verworfen\n2024 Neu angefangen\n2026 Fertig"]]},
vergleich:{name:"Vergleich",g:"Aufbau",dur:5,mode:"voll",snd:"wusch",use:"Links falsch oder vorher, rechts richtig oder nachher",fields:[["left","Links","input","Vorher"],["right","Rechts","input","Nachher"],["items","Links | Rechts, eine Zeile pro Paar","textarea","Langes Intro | Direkt rein\nJeden Tag | Zweimal pro Woche\nPerfekt | Fertig"]]},
mythos:{name:"Mythos und Fakt",g:"Aufbau",dur:5,mode:"voll",snd:"wusch",use:"Irrtum wird durchgestrichen, darunter kommt die Richtigstellung",fields:[["text","Mythos","textarea","Du musst jeden Tag posten"],["sub","Fakt","textarea","Zweimal pro Woche reicht"]]},
umfrage:{name:"Umfrage",g:"Aufbau",dur:5,mode:"voll",snd:"plopp",use:"Frage mit zwei bis vier Antworten. Mit Zahlen füllen sich die Balken, ohne Zahlen bleibt es offen für die Kommentare",fields:[["text","Frage","textarea","Hochkant oder quer?"],["items","Antworten, auf Wunsch mit Zahl, eine pro Zeile","textarea","Hochkant 72\nQuer 28"]]},
kommentar:{name:"Kommentar",g:"Szenen",dur:3.5,mode:"ueber",scrim:0,snd:"plopp",use:"Frage oder Reaktion von außen, als Sprechblase",fields:[["name","Name","input","Eine Frage"],["text","Kommentar","textarea","Wie machst du das eigentlich?"]]},
chat:{name:"Chat",g:"Szenen",dur:6,mode:"voll",snd:"plopp",use:"Kurzer Dialog. Eigene Zeilen beginnen mit ich:",fields:[["name","Mit wem","input","Alex"],["items","Nachrichten, eine pro Zeile","textarea","Kommst du heute?\nich: Fehlt noch wer?\nZwei Plätze sind frei\nich: Bin dabei"]]},
suche:{name:"Suche",g:"Szenen",dur:4,mode:"ueber",scrim:.45,snd:"tippen",use:"Jemand tippt eine Suchanfrage, darunter Vorschläge",fields:[["text","Suchanfrage","input","wie fange ich an"],["items","Vorschläge, einer pro Zeile","textarea","wie fange ich mit videos an\nwie fange ich ein gespräch an"]]},
hinweis:{name:"Benachrichtigung",g:"Szenen",dur:3.5,mode:"ueber",scrim:0,snd:"ding",use:"Mitteilung, die von oben ins Bild fällt",fields:[["app","App","input","Deine App"],["text","Titel","input","Neue Nachricht"],["sub","Text","input","Du hast eine Antwort bekommen"]]},
ort:{name:"Ort",g:"Szenen",dur:3.5,mode:"ueber",scrim:.4,snd:"plopp",use:"Pin mit Ortsname",fields:[["text","Ort","input","Am Stadtpark"],["sub","Zusatz","input",""]]},
termin:{name:"Termin",g:"Szenen",dur:4,mode:"ueber",scrim:.5,snd:"plopp",use:"Kalenderblatt blättert bis zum Datum, darunter Anlass und Uhrzeit",fields:[["num","Tag","input","24"],["unit","Monat","input","Mai"],["text","Anlass","input","Es geht los"],["sub","Uhrzeit oder Ort","input","18 Uhr"]]},
symbol:{name:"Symbol",g:"Szenen",dur:3,mode:"ueber",scrim:.45,snd:"plopp",use:"Ein Symbol zeichnet sich von selbst, dazu ein bis drei Wörter",fields:[["form","Symbol","select:Idee,Herz,Stern,Haken,Kreuz,Frage,Achtung,Uhr,Geld,Ziel,Blitz,Trend,Kamera,Handy,Mensch,Haus,Schloss,Buch","Idee"],["text","Text","input","Kleiner Trick"]]},
zeigen:{name:"Pfeil und Kreis",g:"Szenen",dur:2.5,mode:"ueber",scrim:0,snd:"wusch",use:"Von Hand gezeichneter Hinweis auf etwas im Video. Die Stelle legt die Person selbst fest",fields:[["form","Form","select:Pfeil rechts,Pfeil links,Kreis,Kasten,Unterstrich,Kreuz","Pfeil rechts"],["text","Text","input","Genau hier"]]},
feier:{name:"Konfetti",g:"Szenen",dur:3.5,mode:"ueber",scrim:.3,snd:"bumm",use:"Konfetti für Erfolge und Meilensteine, mit kurzem Text",fields:[["text","Text","input","Geschafft!"]]},
bild:{name:"Bild oder Screenshot",g:"Szenen",dur:4,mode:"voll",snd:"wusch",use:"Eigenes Bild im Handyrahmen, im Fenster oder randlos. Braucht ein hochgeladenes Bild, Claude kann es nicht selbst einsetzen",fields:[["src","Bild","image",""],["frame","Rahmen","select:Handy,Fenster,Randlos","Handy"],["text","Titel","input",""]]},
schieber:{name:"Vorher und Nachher",g:"Szenen",dur:5,mode:"voll",snd:"wusch",use:"Zwei eigene Bilder übereinander, eine Linie fährt darüber und zeigt den Unterschied. Braucht hochgeladene Bilder",fields:[["src","Bild vorher","image",""],["src2","Bild nachher","image",""],["a","Beschriftung vorher","input","Vorher"],["b","Beschriftung nachher","input","Nachher"],["text","Titel","input",""]]},
ende:{name:"Endkarte",g:"Szenen",dur:3.5,mode:"voll",snd:"wusch",use:"Aufforderung am Schluss mit Logo und Profilname",fields:[["text","Aufforderung","input","Folge für mehr"],["sub","Name oder Handle","input",""]]}};
// Ein Tipp stellt Schnitt, Untertitel und Bild zusammen ein. Alles bleibt danach einzeln änderbar
const STYLES={
knackig:{name:"Knackig",use:"Schnelle Schnitte, markierte Untertitel, Zoom bei jedem Schnitt",E:{feel:"federnd",pause:.28,sens:.45,zoom:true,push:false,hit:true,capStyle:"mark",capSize:84,capMax:3,capY:.66,capUp:false,grade:"klar",bar:false}},
gross:{name:"Ein Wort",use:"Ein großes Wort nach dem anderen",E:{feel:"knall",pause:.28,sens:.45,zoom:true,push:false,hit:false,capStyle:"gross",capSize:92,capMax:1,capY:.6,capUp:true,grade:"klar",bar:false}},
ruhig:{name:"Ruhig",use:"Lässt Luft, schlichte Untertitel, langsamer Zoom",E:{feel:"weich",pause:.7,sens:.6,zoom:false,push:true,hit:false,capStyle:"plain",capSize:64,capMax:5,capY:.74,capUp:false,grade:"warm",bar:false}},
erklaer:{name:"Erklären",use:"Gut lesbar im Kasten, Fortschritt unten",E:{feel:"federnd",pause:.45,sens:.5,zoom:true,push:false,hit:false,capStyle:"box",capSize:66,capMax:5,capY:.72,capUp:false,grade:"klar",bar:true}},
kino:{name:"Kino",use:"Schwarze Balken, feine Schrift, gedeckte Farben",E:{feel:"weich",pause:.8,sens:.65,zoom:false,push:true,hit:false,capStyle:"fein",capSize:54,capMax:6,capY:.78,capUp:false,grade:"kino",bar:false}},
karaoke:{name:"Mitlesen",use:"Die Farbe läuft mit der Stimme durch den Satz",E:{feel:"federnd",pause:.4,sens:.5,zoom:true,push:false,hit:true,capStyle:"karaoke",capSize:78,capMax:4,capY:.68,capUp:false,grade:"natur",bar:false}},
zettel:{name:"Handgemacht",use:"Jedes Wort klebt als Streifen im Bild, Grafiken wackeln wie von Hand",E:{feel:"hand",pause:.35,sens:.5,zoom:true,push:false,hit:false,capStyle:"etikett",capSize:74,capMax:4,capY:.68,capUp:false,grade:"natur",bar:false}}};
// Übergänge zwischen zwei Clips im Schnitt
const TURNS={hart:"Harter Schnitt",zoom:"Zoom",schwenk:"Schwenk",flaeche:"Farbfläche",kreis:"Kreis",blitz:"Blitz",blende:"Abblenden",unscharf:"Unschärfe",dreh:"Drehung",stoerung:"Bildstörung",licht:"Lichtstreif"};
// Geräusche: Name, Hinweis für Claude, Gruppe und Vorlauf in Sekunden, bis der Klang trifft (fehlt er, trifft er sofort).
// Ohne Gruppe berechnet sfx.js den Klang selbst, alle anderen liegen als geraeusche/<Kennung>.flac bei
const SOUNDS={wusch:["Wusch","schneller Wechsel, Bewegung"],plopp:["Plopp","etwas erscheint, ein Punkt einer Aufzählung"],ding:["Ding","Lösung, gute Nachricht"],tick:["Tick","kleine Betonung"],zaehler:["Zähler","eine Zahl wächst"],tippen:["Tippen","Nachricht, Suche, Schreiben"],bumm:["Bumm","schwere Aussage, Wendepunkt"],anlauf:["Anlauf","Spannung direkt vor einer Auflösung","",1.15],klick:["Kamera","Foto, Beispiel, Beweis"],falsch:["Falsch","Fehler, Irrtum, schlechtes Beispiel"],
 luftzug:["Luftzug","sehr schneller Schnitt, etwas huscht vorbei","Bewegung",.1],
 schwung:["Schwung","großer Wechsel zu einem neuen Abschnitt","Bewegung",.2],
 sog:["Sog","zieht in einen Schnitt hinein, bricht genau darauf ab","Bewegung",.68],
 zisch:["Zisch","Text oder Symbol fliegt kurz herein","Bewegung",.08],
 fallen:["Abfallen","etwas sinkt, endet oder geht verloren","Bewegung"],
 feder:["Feder","Boing, etwas springt auf, verspielt","Bewegung"],
 spulen:["Zurückspulen","Rückblende, noch mal von vorn","Bewegung"],
 steigen:["Steigerung","zwei Sekunden Aufbau vor einer großen Enthüllung","Spannung und Wucht",1.98],
 trommelwirbel:["Trommelwirbel","zweieinhalb Sekunden Spannung vor Gewinner oder Ergebnis","Spannung und Wucht",2.45],
 becken:["Becken rückwärts","knapp zwei Sekunden Sog vor einem Wechsel","Spannung und Wucht",1.82],
 beckenschlag:["Beckenschlag","heller Akzent auf einem Höhepunkt","Spannung und Wucht"],
 aufprall:["Aufprall","etwas Schweres landet, harte Aussage","Spannung und Wucht"],
 pauke:["Pauke","großer Titel, dramatischer Moment","Spannung und Wucht"],
 wumms:["Wumms","tiefer Schlag für die eine überraschende Aussage","Spannung und Wucht"],
 bass:["Bass-Drop","der Moment nach einem Aufbau","Spannung und Wucht"],
 kino:["Kino-Braam","bedrohlich wie im Trailer, auch ironisch","Spannung und Wucht"],
 donner:["Donner","Schock, Unheil, große Wendung","Spannung und Wucht"],
 kratzer:["Plattenkratzer","abrupter Stopp: Moment mal, falsche Annahme","Lustig"],
 tusch:["Ba-dum-tss","direkt nach einer Pointe","Lustig"],
 wahwah:["Wah-wah","Enttäuschung, etwas ging schief, dreieinhalb Sekunden","Lustig"],
 buzzer:["Quiz-Buzzer","falsche Antwort wie in einer Spielshow","Lustig"],
 piep:["Zensur-Piep","über einem Wort, das man nicht hören soll","Lustig"],
 korken:["Korken","Plopp einer Flasche, feiern, öffnen","Lustig"],
 blase:["Blase","weiches Blubb, etwas erscheint verspielt","Lustig"],
 puff:["Puff","etwas verschwindet wie durch Zauberei","Lustig"],
 richtig:["Richtig","zwei Glocken: richtige Antwort, erledigt","Erfolg"],
 fanfare:["Fanfare","großer Erfolg, dreieinhalb Sekunden","Erfolg"],
 klatschen:["Klatschen","Lob, etwas geschafft","Erfolg"],
 jubel:["Jubel","Applaus im Stadion, ganz großer Erfolg","Erfolg"],
 konfetti:["Partyknaller","Geburtstag, Jubiläum, Start","Erfolg"],
 feuerwerk:["Feuerwerk","Rakete steigt eine Sekunde und platzt auf dem Wort","Erfolg",.99],
 glitzer:["Glitzern","schönes Ergebnis, etwas Besonderes","Erfolg"],
 harfe:["Harfe","Traum, Rückblende, Zauber","Erfolg"],
 kasse:["Kasse","Ka-tsching: Verkauf, Umsatz, Preis","Geld und Zeit",.09],
 muenze:["Münze","kleiner Betrag, sparen","Geld und Zeit"],
 scheine:["Geldscheine","viel Geld wird gezählt","Geld und Zeit"],
 uhr:["Tickende Uhr","Zeit läuft ab, warten","Geld und Zeit"],
 wecker:["Wecker","früh aufstehen, Weckruf","Geld und Zeit"],
 countdown:["Countdown","drei Töne im Sekundentakt, der vierte ist der Start","Geld und Zeit"],
 mikrowelle:["Mikrowelle","Pling, fertig","Geld und Zeit"],
 mausklick:["Mausklick","Klick in einer Anleitung am Computer","Alltag und Büro"],
 tastatur:["Tastatur","echtes schnelles Tippen, Arbeit am Computer","Alltag und Büro"],
 glocke:["Schreibmaschine","Glöckchen am Zeilenende, Punkt gesetzt","Alltag und Büro"],
 stift:["Textmarker","etwas Wichtiges anstreichen","Alltag und Büro"],
 papier:["Papier","Brief, Vertrag, Unterlagen","Alltag und Büro"],
 seite:["Umblättern","nächster Punkt, neues Kapitel","Alltag und Büro"],
 riss:["Papier zerreißen","verwerfen, Schluss damit","Alltag und Büro"],
 schere:["Schere","wegschneiden, kürzen, Kosten senken","Alltag und Büro",.16],
 schnipsen:["Fingerschnipsen","so einfach geht das, plötzlich verändert","Alltag und Büro"],
 tuerklingel:["Türklingel","jemand kommt, Lieferung","Alltag und Büro"],
 platsch:["Platsch","etwas fällt ins Wasser","Alltag und Büro"],
 nachricht:["Nachricht","eine Nachricht kommt an","Handy und Technik"],
 vibrieren:["Vibrieren","Handy vibriert auf dem Tisch","Handy und Technik"],
 telefon:["Telefon","altes Telefon klingelt, Anruf","Handy und Technik"],
 serienbild:["Blitzlichter","viele Fotos hintereinander, Presse, Star","Handy und Technik"],
 stoerung:["Störung","kurzer digitaler Fehler, harter Schnitt","Handy und Technik"],
 rauschen:["Rauschen","Fernseher ohne Bild, Verbindung weg","Handy und Technik"],
 vhs:["Videorekorder","alte Aufnahme, früher","Handy und Technik"],
 abschalten:["Ausschalten","Gerät geht aus, Energie weg","Handy und Technik"]};
// Anlässe: Feiertage, die in ganz Deutschland gelten, und bekannte Tage, für jedes Jahr ausgerechnet. Dazu kommen eigene Termine des Projekts (events), einmalig oder jährlich
const Days=(()=>{const p=n=>String(n).padStart(2,"0"),key=d=>`${d.getUTCFullYear()}-${p(d.getUTCMonth()+1)}-${p(d.getUTCDate())}`,at=(y,m,d)=>new Date(Date.UTC(y,m-1,d)),plus=(d,n)=>new Date(+d+n*864e5);
 // Ostersonntag nach der gregorianischen Osterformel
 const easter=y=>{const a=y%19,b=Math.floor(y/100),c=y%100,h=(19*a+b-Math.floor(b/4)-Math.floor((b-Math.floor((b+8)/25)+1)/3)+15)%30,l=(32+2*(b%4)+2*Math.floor(c/4)-h-c%4)%7,m=Math.floor((a+11*h+22*l)/451),n=h+l-7*m+114;return at(y,Math.floor(n/31),n%31+1)};
 // Der n-te Wochentag w (0 = Sonntag) ab einem Datum
 const nth=(d,w,n)=>plus(d,(w-d.getUTCDay()+7)%7+(n-1)*7);
 function known(y){const E=easter(y),A=nth(at(y,11,27),0,1);return[[at(y,1,1),"Neujahr",1],[at(y,2,14),"Valentinstag"],[plus(E,-48),"Rosenmontag"],[at(y,3,8),"Weltfrauentag"],[nth(at(y,3,25),0,1),"Sommerzeit beginnt"],[plus(E,-2),"Karfreitag",1],[E,"Ostersonntag"],[plus(E,1),"Ostermontag",1],[at(y,5,1),"Tag der Arbeit",1],[nth(at(y,5,1),0,2),"Muttertag"],[plus(E,39),"Christi Himmelfahrt, Vatertag",1],[plus(E,49),"Pfingstsonntag"],[plus(E,50),"Pfingstmontag",1],[at(y,10,3),"Tag der Deutschen Einheit",1],[nth(at(y,10,25),0,1),"Sommerzeit endet"],[at(y,10,31),"Halloween"],[plus(nth(at(y,11,1),4,4),1),"Black Friday"],...[1,2,3,4].map(n=>[plus(A,(n-1)*7),n+". Advent"]),[at(y,12,6),"Nikolaus"],[at(y,12,24),"Heiligabend"],[at(y,12,25),"1. Weihnachtstag",1],[at(y,12,26),"2. Weihnachtstag",1],[at(y,12,31),"Silvester"]].map(([d,n,f])=>({d:key(d),n,...(f?{free:true}:{})}))}
 const valid=s=>/^\d{4}-\d\d-\d\d$/.test(s||"")&&!isNaN(Date.parse(s))&&key(new Date(s+"T00:00Z"))===s;
 // Alle Anlässe eines Projekts von a bis b, beide Tage eingeschlossen. Ein jährlicher 29. Februar rückt in anderen Jahren auf den 28.
 function between(pr,a,b){const L=[];for(let y=+a.slice(0,4);y<=+b.slice(0,4);y++){if(!pr?.noDays)L.push(...known(y));for(const e of pr?.events||[]){if(!valid(e.d))continue;const m=e.d.slice(5),d=e.y?y+"-"+(m==="02-29"&&!valid(y+"-02-29")?"02-28":m):e.d;if(+d.slice(0,4)===y&&(!e.y||d>=e.d))L.push({d,n:e.n,own:e.id})}}
  return L.filter(x=>x.d>=a&&x.d<=b).sort((x,y)=>x.d<y.d?-1:x.d>y.d?1:(y.own?1:0)-(x.own?1:0))}
 return{between,valid}})();
