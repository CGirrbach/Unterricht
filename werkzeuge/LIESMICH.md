# Startseite

Die Startseite wird beim Veröffentlichen (GitHub Action) aus den Dateien in den Klassenordnern erzeugt.
Die `index.html` im Repo bleibt im alten Format, damit das Upload-Werkzeug weiter funktioniert. Sie ist nur der Rückfall.

- Titel kommt aus `<title>` der Datei, Block aus dem Dateinamen (`b13`, `U12`, `B07`) oder aus „Block 13“ im Titel.
- Art: „trainer“ → Trainer, „Messplatz“/„Planungsplatz“ → Messplatz, sonst Simulation.
- PDFs hängen an der Seite mit gleichem Namensanfang oder an der einzigen Seite im selben Block.
- „neu“ = in den letzten `neu_tage` Tagen zum ersten Mal hochgeladen.

Anpassen in `startseite.json`:

```json
"eintraege": {
  "e1eg/datei.html": {"thema": "Anderer Titel", "art": "Messplatz", "block": "B22", "veraltet": true, "hinweis": "…"}
},
"ausblenden": ["1bk1t/B10_Programmieruebungen_Einheit1_Loesungen.pdf"]
```

Vorschau lokal: `python3 werkzeuge/startseite.py --ausgabe vorschau.html`
