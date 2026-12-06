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
