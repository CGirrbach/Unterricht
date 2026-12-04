// Einstellungen für die Startseite (gelesen von assets/startseite.js).
// Pfade immer relativ zum Repo, z. B. "e1eg/datei.html".
window.STARTSEITE = {
  // Wie lange ein Eintrag als "neu" markiert bleibt, nachdem dieses Gerät ihn zum ersten Mal gesehen hat.
  neuTage: 14,

  // Anzeigenamen für Klassenordner (fehlt einer, wird der Ordnername groß geschrieben).
  klassen: { "1bk1t": "1BK1T", "e1eg": "E1EG", "e2eg": "E2EG", "e3eg": "E3EG" },

  // Dateien, die gar nicht erscheinen sollen.
  ausblenden: [],

  // Anpassungen einzelner Einträge: thema, art ("Simulation", "Messplatz", "Trainer"),
  // block (z. B. "B22"), veraltet (true = unter "Ältere Versionen"), hinweis (kleiner Text).
  eintraege: {
    "e1eg/08_klassenarbeitstrainer_1.html": { veraltet: true, hinweis: "Vorgänger des Trainers aus Block 19" },
    "e3eg/B10_Klassenarbeitstrainer_Kompensation.html": { veraltet: true, hinweis: "Vorgänger von v2 (nur Brüche anders gesetzt)" }
  }
};
