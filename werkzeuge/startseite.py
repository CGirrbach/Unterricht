#!/usr/bin/env python3
"""Erzeugt die Startseite aus den Dateien im Repo.

Aufruf (aus dem Repo-Ordner):
    python3 werkzeuge/startseite.py --ausgabe index.html [--basis-url https://…/unterricht/]

Liest jede HTML- und PDF-Datei in den Klassenordnern, nimmt Titel aus <title>,
leitet Block, Art und Thema ab und sortiert nach Klasse und Block.
Anpassungen (Titel, Art, Block, veraltet, ausblenden) stehen in werkzeuge/startseite.json.
Nur Python-Standardbibliothek. Die fertige Seite lädt nichts von außen.
"""
import argparse
import datetime as dt
import html
import json
import re
import subprocess
from pathlib import Path

WURZEL = Path(__file__).resolve().parent.parent
HIER = Path(__file__).resolve().parent
ARTEN = ["Simulation", "Messplatz", "Trainer", "Material"]


def git_daten():
    """Datum, an dem jede Datei zum ersten Mal ins Repo kam (braucht vollen Verlauf)."""
    daten = {}
    try:
        aus = subprocess.run(
            ["git", "log", "--diff-filter=A", "--format=@%cs", "--name-only", "--no-renames"],
            cwd=WURZEL, capture_output=True, text=True, check=True).stdout
        flach = subprocess.run(["git", "rev-parse", "--is-shallow-repository"],
                               cwd=WURZEL, capture_output=True, text=True).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return {}
    if flach == "true":
        return {}  # Bei flachem Klon wären alle Dateien "neu"
    datum = None
    for zeile in aus.splitlines():
        if zeile.startswith("@"):
            datum = dt.date.fromisoformat(zeile[1:])
        elif zeile.strip() and datum:
            daten[zeile.strip()] = datum  # git log läuft rückwärts: das letzte ist das erste Hinzufügen
    return daten


def titel_aus(datei):
    try:
        text = datei.read_text(encoding="utf-8", errors="replace")[:20000]
    except OSError:
        return None
    m = re.search(r"<title[^>]*>(.*?)</title>", text, re.S | re.I)
    return html.unescape(re.sub(r"\s+", " ", m.group(1)).strip()) if m else None


def block_aus(name, titel):
    m = re.search(r"(?:^|_)([bu])(\d{2})(?=_|$)", name, re.I)
    if m:
        return m.group(1).upper() + m.group(2)
    m = re.search(r"\bBlock (\d{1,2})\b", titel or "")
    if m:
        return "B%02d" % int(m.group(1))
    return None


def art_aus(name, titel):
    t, n = (titel or "").lower(), name.lower()
    if "trainer" in t or "trainer" in n:
        return "Trainer"
    if re.match(r"^([bu]\d{2}\s+)?simulation\b", t):
        return "Simulation"
    if re.match(r"^([bu]\d{2}\s+)?(messplatz|planungsplatz)\b", t):
        return "Messplatz"
    if re.search(r"messplatz|planungsplatz", t + " " + n):
        return "Messplatz"
    return "Simulation"


def thema_aus(titel, art):
    t = titel
    t = re.sub(r"^[BU]\d{2}\s+(Simulation|Messplatz)\s*:\s*", "", t)
    t = re.sub(r"^Simulation Block \d+\s*:\s*", "", t)
    t = re.sub(r"^(Messplatz|Simulation)\s*:\s*", "", t)
    t = re.sub(r"^Messplatz\s+(?=\S)", "", t)
    t = re.sub(r"^Klassenarbeitstrainer(\s+\d+)?\s*:\s*", "", t)
    t = re.sub(r"\s*\((?:E\dEG |1BK1T )?(?:Block )?[BU]?\d{1,2}(?: und \d{1,2})?\)\s*$", "", t)
    t = re.sub(r"\?\s*Simulation 1BK1T B\d+$", "?", t)
    t = t.strip(" :")
    return t[:1].upper() + t[1:] if t else titel


def pdf_art(name):
    n = name.lower()
    if "loesung" in n or "lösung" in n:
        return "Lösungen"
    if "anleitung" in n:
        return "Anleitung"
    return "Arbeitsblatt"


def sammeln(konf, heute):
    daten = git_daten()
    ausblenden = set(konf.get("ausblenden", []))
    zusatz = konf.get("eintraege", {})
    neu_grenze = heute - dt.timedelta(days=int(konf.get("neu_tage", 14)))
    klassen = []
    for ordner, anzeige in konf["klassen"].items():
        pfad = WURZEL / ordner
        if not pfad.is_dir():
            continue
        eintraege, pdfs = [], []
        for datei in sorted(pfad.iterdir()):
            rel = f"{ordner}/{datei.name}"
            if rel in ausblenden or not datei.is_file():
                continue
            if datei.suffix.lower() == ".html":
                titel = titel_aus(datei) or datei.stem.replace("_", " ")
                e = {"pfad": rel, "stamm": datei.stem, "titel": titel,
                     "block": block_aus(datei.stem, titel), "art": art_aus(datei.stem, titel),
                     "anhaenge": [], "veraltet": False, "hinweis": ""}
                e["thema"] = thema_aus(titel, e["art"])
                e.update(zusatz.get(rel, {}))
                d = daten.get(rel)
                e["neu"] = bool(d and d >= neu_grenze and not e["veraltet"])
                eintraege.append(e)
            elif datei.suffix.lower() == ".pdf":
                pdfs.append((rel, datei.stem))
        # PDFs: an passende Seite hängen (gleicher Namensanfang), sonst eigener Eintrag
        for rel, stamm in pdfs:
            ziel = next((e for e in eintraege if stamm.lower().startswith(e["stamm"].lower() + "_")), None)
            if ziel:
                ziel["anhaenge"].append({"pfad": rel, "art": pdf_art(stamm)})
                continue
            basis = re.sub(r"_(loesungen?|lösungen?)$", "", stamm, flags=re.I)
            b = block_aus(basis, "")
            imblock = [e for e in eintraege if b and e["block"] == b and not e.get("pdfgruppe")]
            if len(imblock) == 1:
                imblock[0]["anhaenge"].append({"pfad": rel, "art": pdf_art(stamm)})
                continue
            gruppe = next((e for e in eintraege if e.get("pdfgruppe") == basis), None)
            if gruppe:
                gruppe["anhaenge"].append({"pfad": rel, "art": pdf_art(stamm)})
                continue
            thema = re.sub(r"^[BU]\d{2}_", "", basis).replace("_", " ")
            thema = thema.replace("ue", "ü") if "uebung" in thema.lower() else thema
            e = {"pfad": rel, "stamm": basis, "pdfgruppe": basis, "titel": thema,
                 "thema": thema, "block": block_aus(basis, ""), "art": "Material",
                 "anhaenge": [], "veraltet": False, "hinweis": "", "pdf": pdf_art(stamm)}
            e.update(zusatz.get(rel, {}))
            d = daten.get(rel)
            e["neu"] = bool(d and d >= neu_grenze)
            eintraege.append(e)
        # Lösungen ans Ende der Anhänge
        for e in eintraege:
            e["anhaenge"].sort(key=lambda a: (a["art"] == "Lösungen", a["pfad"]))
        klassen.append({"id": ordner, "name": anzeige, "eintraege": eintraege})
    return klassen


def blocksortierung(b):
    if not b:
        return (1, 999, "")
    return (0, int(b[1:]), b[0])


def karte(e, k):
    esc = html.escape
    art = e["art"]
    neu = '<span class="neu">neu</span>' if e["neu"] else ""
    nr = f'block {int(e["block"][1:]):02d} {int(e["block"][1:])}' if e["block"] else ""
    stamm = re.sub(r"^\d+_", "", e["stamm"]).replace("_", " ")
    suche = " ".join([e["titel"], e["thema"], e["block"] or "", nr, stamm, art, k["name"]]
                     + [a["art"] + " pdf" for a in e["anhaenge"]] + (["pdf", e["pdf"]] if e.get("pdf") else []))
    if e.get("pdf"):
        kopf = (f'<a class="haupt" href="{esc(e["pfad"])}"><span class="thema">{esc(e["thema"])}</span>'
                f'<span class="art">{esc(e["pdf"])} · PDF</span>{neu}</a>')
    else:
        kopf = (f'<a class="haupt" href="{esc(e["pfad"])}" title="{esc(e["titel"])}">'
                f'<span class="thema">{esc(e["thema"])}</span><span class="art">{esc(art)}</span>{neu}</a>')
    anh = ""
    if e["anhaenge"]:
        anh = '<span class="anh">' + "".join(
            f'<a href="{esc(a["pfad"])}">{esc(a["art"])} (PDF)</a>' for a in e["anhaenge"]) + "</span>"
    hinweis = f'<span class="hinweis">{esc(e["hinweis"])}</span>' if e.get("hinweis") else ""
    return (f'<div class="karte" data-art="{esc(art)}" data-neu="{1 if e["neu"] else 0}" '
            f'data-suche="{esc(suche.lower())}">{kopf}{anh}{hinweis}</div>')


def inhalt(klassen):
    teile = []
    reihen = {a: i for i, a in enumerate(ARTEN)}
    for k in klassen:
        aktiv = [e for e in k["eintraege"] if not e["veraltet"]]
        alt = [e for e in k["eintraege"] if e["veraltet"]]
        bloecke = {}
        for e in aktiv:
            bloecke.setdefault(e["block"], []).append(e)
        teile.append(f'<section class="klasse" id="{k["id"]}" data-klasse="{html.escape(k["name"])}">'
                     f'<h2>{html.escape(k["name"])} <span class="zahl">{len(aktiv)}</span></h2>')
        for b in sorted(bloecke, key=blocksortierung):
            liste = sorted(bloecke[b], key=lambda e: (reihen.get(e["art"], 9), e["thema"].lower()))
            marke = html.escape(b) if b else "–"
            teile.append(f'<div class="block"><div class="bnr" title="{"Block " + marke if b else "ohne Block"}">'
                         f'{marke}</div><div class="bliste">'
                         + "".join(karte(e, k) for e in liste) + "</div></div>")
        if alt:
            teile.append('<details class="alt"><summary>Ältere Versionen (' + str(len(alt)) + ')</summary>'
                         + "".join(karte(e, k) for e in sorted(alt, key=lambda e: blocksortierung(e["block"])))
                         + "</details>")
        teile.append("</section>")
    return "\n".join(teile)


def meta(konf, basis):
    esc = html.escape
    t = esc(konf["titel"] + " · " + konf["schule"])
    zeilen = [f'<meta name="description" content="{esc(konf["beschreibung"])}">',
              f'<meta property="og:title" content="{t}">',
              f'<meta property="og:description" content="{esc(konf["beschreibung"])}">',
              '<meta property="og:type" content="website">',
              '<meta property="og:locale" content="de_DE">']
    if basis:
        basis = basis.rstrip("/") + "/"
        zeilen += [f'<meta property="og:url" content="{esc(basis)}">',
                   f'<meta property="og:image" content="{esc(basis)}assets/vorschau.png">',
                   '<meta property="og:image:width" content="1200">',
                   '<meta property="og:image:height" content="630">',
                   '<meta name="twitter:card" content="summary_large_image">',
                   f'<link rel="canonical" href="{esc(basis)}">']
    return "\n".join(zeilen)


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--ausgabe", required=True, help="Zieldatei, z. B. index.html")
    ap.add_argument("--basis-url", default="", help="Adresse der veröffentlichten Seite (für Vorschau-Tags)")
    ap.add_argument("--heute", default="", help="Datum für 'neu' (JJJJ-MM-TT), Standard: heute")
    a = ap.parse_args()
    konf = json.loads((HIER / "startseite.json").read_text(encoding="utf-8"))
    heute = dt.date.fromisoformat(a.heute) if a.heute else dt.date.today()
    klassen = sammeln(konf, heute)
    anzahl = sum(1 for k in klassen for e in k["eintraege"] if not e["veraltet"])
    vorlage = (HIER / "startseite_vorlage.html").read_text(encoding="utf-8")
    seite = (vorlage.replace("{{TITEL}}", html.escape(konf["titel"]))
             .replace("{{SCHULE}}", html.escape(konf["schule"]))
             .replace("{{META}}", meta(konf, a.basis_url))
             .replace("{{STAND}}", heute.strftime("%d.%m.%Y"))
             .replace("{{ANZAHL}}", str(anzahl))
             .replace("{{INHALT}}", inhalt(klassen)))
    Path(a.ausgabe).write_text(seite, encoding="utf-8")
    print(f"{a.ausgabe}: {anzahl} Einträge in {len(klassen)} Klassen")


if __name__ == "__main__":
    main()
