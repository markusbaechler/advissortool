# Radar

Persönliche App zum Entdecken und Verfolgen von Anlageideen. Themen werden als recherchierte Dossiers erzählt (Problem, Warum jetzt, Wer löst es, Hype-Check, Wette). Die App handelt nicht und ist keine Anlageberatung.

## Aufbau

- `index.html`, `css/app.css`, `js/app.js`: statische Web-App ohne Build-Schritt.
- `content/index.json`: Liste der Themen. Ein Thema mit `id` hat ein Dossier.
- `content/<id>.json`: Dossier eines Themas mit Stand-Datum (`asOf`) und Quellen (`sources`).

Persönliche Daten (Wetten, Beträge) liegen nur im Browser des Geräts (localStorage) und nie in diesem Repository.

## Lokal starten

```
python3 -m http.server 8000
```

Dann `http://localhost:8000` öffnen.

## Top 10 und Fundament-Genius

- `tools/ranking_data.py` enthält die Rohdaten der Ranglisten (stockanalysis.com, Datum je Titel). `python3 tools/build_ranking.py` rechnet die Punkte und schreibt den Block `ranking` in die Dossiers.
- `content/fundament.json` enthält Lagebild, ETF-Auswahl, Stresstest und Kosten für den Fundament-Genius, je mit Quelle und Datum.
- `node tools/check.js` prüft alle Inhalte.

## Entscheidungssystem

Advocatus Diaboli mit Pre-Mortem und 48 Stunden Bedenkzeit, Thesen-Wächter, Scoreboard mit Kalibrierung, Durchblick-Analyse, Szenario-Simulator, Verhaltens-Spiegel, Monatsbrief und Steuer-Ampel. Alles rechnet im Browser aus `radar.state` und `content/fundament.json`. Aktuelle Kurse werden von Hand im Cockpit eingetragen.

## Zweite Themenserie und Rückkehrzeit

Sieben Themen (Wasser, Stromnetze, Rohstoffe, Ernährung, Alternde Gesellschaft, Antibiotikaresistenz, Klimaanpassung) werden ganz aus `tools/themes_new.py` (Texte, Quellen, Titel) und `tools/data/` (Kennzahlen, Jahresband) erzeugt. `python3 tools/build_ranking.py` schreibt die Dossiers neu. Die Begründungen der Top 3 entstehen dort aus den Zahlen.

Die Rückkehrzeit im Fundament (Abschnitt 5) rechnet 1500 Verläufe mit festem Startwert. Annahmen stehen im Code bei `RKVOL` und `RKRET` und in der App unter der Tabelle.

## Simulator

Seite `#simulator`: sechs Regler, Blick nach vorn (800 Zufallsverläufe) und Zeitreise mit echten Monatswerten seit Dezember 1995. Die Reihen stehen in `content/historie.json` und entstehen mit `python3 tools/build_history.py` aus den öffentlichen Datensätzen in `tools/data/` (S&P 500 nach Shiller mit Dividenden, Gold, Franken je Dollar). Aktien sind dort US-Aktien in Franken, als Näherung für Weltaktien.

Auf dem Handy (bis 700 px) werden alle Tabellen der Klasse `rk` zu Karten. Die Spaltentitel setzt `labelTables()` nach jedem Rendern.

## Zweite Quelle, Punktzahl und Spielstand

- `python3 tools/build_depth.py <Pfad zu anlageideen/app/data>` ordnet die Titel der Schwester-App «Anlageideen» zu (Ticker plus Börse) und schreibt `tools/data/tiefe.json`. Danach `python3 tools/build_ranking.py`.
- Punktzahl neu aus sechs Bausteinen: Wachstum 20, Bewertung 20, Qualität 20, Bilanz 10, Analysten 15, Themenbezug 15. Qualität und Bilanz kommen aus der zweiten Quelle.
- Zur Laufzeit liest die App `/anlageideen/data/` (gleiche Herkunft auf GitHub Pages): Tageskurse für alle zugeordneten Titel, im Steckbrief Kurschart, Kennzahlen, zweites Kursziel, Bankenänderungen und Meldungen. Fehlt die Quelle, läuft die App mit den gespeicherten Werten weiter.
- Spielstand (`game()`): Punkte für geöffnete Themen, geschriebene Gegenargumente, abgewartete 48 Stunden, verworfene Ideen, Simulator und Sicherung. Nichts davon belohnt Käufe.

## Aufbau ab Etappe 1 des Gesamtkonzepts

Drei Räume: `#` Inspirieren (`inspire()`), `#investieren-<schritt>` (`invest()`, Schritte auswaehlen, merken, aufteilen, einsteigen), `#kontrollieren[-balancing]` (`control()`). Über jedem Raum steht `nextStep()`. Die Räume setzen sich aus den Abschnitten der früheren Seiten zusammen (`cut(html, ids)`). Alte Adressen (`#wetten`, `#fundament`, `#cockpit`, `#vergleich`) leiten um.

## Etappe 2: eine Karte je Titel

Jeder Titel hat genau eine Karte (`ideaDialog`) mit fünf Stationen (`STN`, `stationOf`): Entdeckt, Gemerkt, Geprüft, Gekauft, Überwacht. Oben steht ein Urteil in einem Satz (`verdict`). Der Tiefenregler (`depthCtl`, `applyDepth`, `state.depth`) schaltet in der ganzen App zwischen Einfach, Genau und Profi; Inhalte tragen dafür die Klassen `d2` und `d3`. Die Einstiegs-Ampel (`amp`) prüft bei vorgemerkten Titeln vier eigene Regeln.

## Etappe 3: ein Simulator, Ritual, Suche

Der Simulator (`#simulator`) enthält jetzt auch Stresstest, Rückkehrzeit und die fünf Szenarien. Das Monatsritual (`ritual()`, `briefPage()`, `state.ritual`) hat vier Haken und zählt eine Serie. Scoreboard, Kalibrierung und Verhaltens-Spiegel erscheinen ab drei ausgewerteten Wetten oder in der Stufe Profi. Die Suche (`searchOpen`, `searchHits`, `PLACES`) findet Titel, Themen und Funktionen. Beim ersten Besuch erklärt eine Karte die drei Räume (`state.intro`), danach öffnet die App im Raum des nächsten Schritts.
