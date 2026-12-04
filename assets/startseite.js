// Startseite: liest die Liste in index.html und die von Jekyll erzeugte Dateiliste (assets/dateien.json),
// gruppiert nach Klasse und Block, hängt PDFs an und baut Filter, Suche und QR-Code.
// Läuft komplett im Browser und lädt nur Dateien von dieser Seite.
(function () {
  'use strict';
  var K = window.STARTSEITE || {};
  var ARTEN = ['Simulation', 'Messplatz', 'Trainer', 'Material'];
  var main = document.querySelector('main');
  if (!main) return;

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function el(tag, attr, kinder) {
    var e = document.createElement(tag);
    for (var k in attr || {}) {
      if (k === 'text') e.textContent = attr[k];
      else if (k === 'cls') e.className = attr[k];
      else e.setAttribute(k, attr[k]);
    }
    (kinder || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }
  function norm(s) { return String(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss'); }
  function stammVon(pfad) { return pfad.split('/').pop().replace(/\.[a-z]+$/i, ''); }

  // ---------- Ableitungen aus Dateiname und Titel ----------
  function blockAus(stamm, titel) {
    var m = /(?:^|_)([bu])(\d{2})(?=_|$)/i.exec(stamm);
    if (m) return m[1].toUpperCase() + m[2];
    m = /\bBlock (\d{1,2})\b/.exec(titel || '');
    return m ? 'B' + ('0' + parseInt(m[1], 10)).slice(-2) : null;
  }
  function artAus(stamm, titel) {
    var t = (titel || '').toLowerCase(), n = stamm.toLowerCase();
    if (/trainer/.test(t) || /trainer/.test(n)) return 'Trainer';
    if (/^([bu]\d{2}\s+)?simulation\b/.test(t)) return 'Simulation';
    if (/^([bu]\d{2}\s+)?(messplatz|planungsplatz)\b/.test(t)) return 'Messplatz';
    if (/messplatz|planungsplatz/.test(t + ' ' + n)) return 'Messplatz';
    return 'Simulation';
  }
  function themaAus(titel) {
    var t = titel
      .replace(/^[BU]\d{2}\s+(Simulation|Messplatz)\s*:\s*/, '')
      .replace(/^Simulation Block \d+\s*:\s*/, '')
      .replace(/^(Messplatz|Simulation)\s*:\s*/, '')
      .replace(/^Messplatz\s+(?=\S)/, '')
      .replace(/^Klassenarbeitstrainer(\s+\d+)?\s*:\s*/, '')
      .replace(/\s*\((?:E\dEG |1BK1T )?(?:Block )?[BU]?\d{1,2}(?: und \d{1,2})?\)\s*$/, '')
      .replace(/\?\s*Simulation 1BK1T B\d+$/, '?')
      .replace(/^[\s:]+|[\s:]+$/g, '');
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : titel;
  }
  function titelAusDateiname(stamm) {
    var t = stamm.replace(/^\d+_/, '').replace(/^(sim(ulation)?_)?(eg\d_)?/i, '').replace(/_+/g, ' ').trim();
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  function pdfArt(stamm) {
    var n = stamm.toLowerCase();
    if (/loesung|lösung/.test(n)) return 'Lösungen';
    if (/anleitung/.test(n)) return 'Anleitung';
    return 'Arbeitsblatt';
  }

  // ---------- 1. Bestehende Liste aus index.html lesen ----------
  var alteKnoten = Array.prototype.slice.call(main.children);
  var klassenName = {}, reihenfolge = [], seiten = {}, klasse = null;
  alteKnoten.forEach(function (n) {
    if (n.tagName === 'H2') klasse = n.textContent.trim();
    else if (n.matches && n.matches('a.karte')) {
      var pfad = decodeURI(n.getAttribute('href') || '');
      var ordner = pfad.split('/')[0];
      if (!klassenName[ordner]) { klassenName[ordner] = (K.klassen && K.klassen[ordner]) || klasse || ordner.toUpperCase(); reihenfolge.push(ordner); }
      seiten[pfad] = { pfad: pfad, titel: n.textContent.trim() };
    }
  });

  // ---------- 2. Jekyll-Dateiliste holen (fehlt sie, reicht die Liste oben) ----------
  function dateiliste() {
    if (!window.fetch || location.protocol === 'file:') return Promise.resolve([]);
    return fetch('assets/dateien.json', { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (l) { return Array.isArray(l) ? l : []; })
      .catch(function () { return []; });
  }

  dateiliste().then(function (liste) {
    var pdfs = [], fehlendeTitel = [];
    var ausblenden = {};
    (K.ausblenden || []).forEach(function (p) { ausblenden[p] = true; });
    liste.forEach(function (pfad) {
      var teile = pfad.split('/');
      if (teile.length !== 2 || ausblenden[pfad]) return;
      var ordner = teile[0];
      if (!/^[a-z0-9][a-z0-9_-]*$/i.test(ordner)) return;
      if (/\.pdf$/i.test(pfad)) { pdfs.push(pfad); return; }
      if (!seiten[pfad]) { seiten[pfad] = { pfad: pfad, titel: null }; fehlendeTitel.push(pfad); }
      if (!klassenName[ordner]) { klassenName[ordner] = (K.klassen && K.klassen[ordner]) || ordner.toUpperCase(); reihenfolge.push(ordner); }
    });
    var daten = aufbereiten(pdfs, ausblenden);
    zeichnen(daten);
    // Titel neuer Seiten, die noch nicht in index.html stehen, aus der Seite selbst lesen
    fehlendeTitel.forEach(function (pfad) {
      fetch(encodeURI(pfad)).then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) {
        var m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(t);
        if (!m) return;
        var d = document.createElement('textarea'); d.innerHTML = m[1].replace(/\s+/g, ' ').trim();
        var e = daten.nachPfad[pfad]; if (!e || (K.eintraege && K.eintraege[pfad] && K.eintraege[pfad].thema)) return;
        e.titel = d.value; e.thema = themaAus(e.titel); e.art = artAus(e.stamm, e.titel); e.block = e.block || blockAus(e.stamm, e.titel);
        zeichnen(daten);
      }).catch(function () {});
    });
  });

  // ---------- 3. Einträge aufbereiten ----------
  function aufbereiten(pdfs, ausblenden) {
    var zusatz = K.eintraege || {}, alle = [], nachPfad = {};
    Object.keys(seiten).forEach(function (pfad) {
      if (ausblenden[pfad]) return;
      var s = seiten[pfad], stamm = stammVon(pfad);
      var titel = s.titel || titelAusDateiname(stamm);
      var e = { pfad: pfad, ordner: pfad.split('/')[0], stamm: stamm, titel: titel, block: blockAus(stamm, titel),
        art: artAus(stamm, titel), thema: themaAus(titel), anhaenge: [], veraltet: false, hinweis: '' };
      var z = zusatz[pfad] || {};
      for (var k in z) e[k] = z[k];
      alle.push(e); nachPfad[pfad] = e;
    });
    pdfs.sort().forEach(function (pfad) {
      var stamm = stammVon(pfad), ordner = pfad.split('/')[0];
      var inOrdner = alle.filter(function (e) { return e.ordner === ordner && !e.pdfgruppe; });
      var ziel = inOrdner.filter(function (e) { return stamm.toLowerCase().indexOf(e.stamm.toLowerCase() + '_') === 0; })[0];
      var basis = stamm.replace(/_(loesungen?|lösungen?)$/i, '');
      var b = blockAus(basis, '');
      if (!ziel && b) {
        var imBlock = inOrdner.filter(function (e) { return e.block === b; });
        if (imBlock.length === 1) ziel = imBlock[0];
      }
      if (!ziel) ziel = alle.filter(function (e) { return e.pdfgruppe === ordner + '/' + basis; })[0];
      if (ziel) { ziel.anhaenge.push({ pfad: pfad, art: pdfArt(stamm) }); return; }
      var thema = basis.replace(/^[BU]\d{2}_/i, '').replace(/_+/g, ' ').replace(/ue/g, 'ü');
      var e = { pfad: pfad, ordner: ordner, stamm: basis, pdfgruppe: ordner + '/' + basis, titel: thema, thema: thema,
        block: b, art: 'Material', pdf: pdfArt(stamm), anhaenge: [], veraltet: false, hinweis: '' };
      var z = (K.eintraege || {})[pfad] || {};
      for (var k in z) e[k] = z[k];
      alle.push(e); nachPfad[pfad] = e;
    });
    alle.forEach(function (e) { e.anhaenge.sort(function (a, b) { return (a.art === 'Lösungen') - (b.art === 'Lösungen') || (a.pfad < b.pfad ? -1 : 1); }); });
    neuMarkieren(alle);
    return { alle: alle, nachPfad: nachPfad };
  }

  // "Neu" = seit dem ersten Besuch auf diesem Gerät dazugekommen und jünger als neuTage.
  function neuMarkieren(alle) {
    var jetzt = Date.now(), tage = (K.neuTage || 14) * 864e5, speicher = null;
    try { speicher = JSON.parse(localStorage.getItem('unterricht.gesehen') || 'null'); } catch (e) { speicher = null; }
    var erstbesuch = !speicher || !speicher.gesehen;
    if (erstbesuch) speicher = { start: jetzt, gesehen: {} };
    alle.forEach(function (e) {
      if (!speicher.gesehen[e.pfad]) speicher.gesehen[e.pfad] = jetzt;
      var t = speicher.gesehen[e.pfad];
      e.neu = !erstbesuch && !e.veraltet && t > speicher.start && jetzt - t < tage;
    });
    try { localStorage.setItem('unterricht.gesehen', JSON.stringify(speicher)); } catch (e) {}
  }

  // ---------- 4. Zeichnen ----------
  var z = { klasse: '', art: '', neu: false, q: '' }, karten = [], gezeichnet = false;
  (function ausAdresse() {
    var p = new URLSearchParams(location.search);
    z.klasse = p.get('klasse') || ''; z.art = p.get('art') || ''; z.neu = p.get('neu') === '1'; z.q = p.get('q') || '';
  })();

  function blockSort(b) { return b ? [0, parseInt(b.slice(1), 10), b.charAt(0)] : [1, 999, '']; }
  function vergleich(a, b) { for (var i = 0; i < a.length; i++) { if (a[i] < b[i]) return -1; if (a[i] > b[i]) return 1; } return 0; }

  function karte(e) {
    var kopf = el('a', { cls: 'haupt', href: encodeURI(e.pfad), title: e.titel }, [
      el('span', { cls: 'thema', text: e.thema }),
      el('span', { cls: 'art', text: e.pdf ? e.pdf + ' · PDF' : e.art }),
      e.neu ? el('span', { cls: 'neu', text: 'neu' }) : null
    ]);
    var anh = e.anhaenge.length ? el('span', { cls: 'anh' }, e.anhaenge.map(function (a) {
      return el('a', { href: encodeURI(a.pfad), text: a.art + ' (PDF)' });
    })) : null;
    var k = el('div', { cls: 'karte' }, [kopf, anh, e.hinweis ? el('span', { cls: 'hinweis', text: e.hinweis }) : null]);
    var nr = e.block ? parseInt(e.block.slice(1), 10) : null;
    k._text = norm([e.titel, e.thema, e.block || '', nr !== null ? 'block ' + ('0' + nr).slice(-2) + ' ' + nr : '',
      e.stamm.replace(/^\d+_/, '').replace(/_/g, ' '), e.art, klassenName[e.ordner], e.pdf ? 'pdf ' + e.pdf : '']
      .concat(e.anhaenge.map(function (a) { return a.art + ' pdf'; })).join(' '));
    k._e = e; k._klasse = klassenName[e.ordner];
    return k;
  }

  function zeichnen(daten) {
    var reihen = {}; ARTEN.forEach(function (a, i) { reihen[a] = i; });
    var inhalt = el('div', { id: 'liste' });
    karten = [];
    reihenfolge.forEach(function (ordner) {
      var eintr = daten.alle.filter(function (e) { return e.ordner === ordner; });
      if (!eintr.length) return;
      var aktiv = eintr.filter(function (e) { return !e.veraltet; }), alt = eintr.filter(function (e) { return e.veraltet; });
      var sek = el('section', { cls: 'klasse', id: ordner }, [
        el('h2', {}, [document.createTextNode(klassenName[ordner] + ' '), el('span', { cls: 'zahl', text: String(aktiv.length) })])
      ]);
      var bloecke = {}, schluessel = [];
      aktiv.forEach(function (e) { var b = e.block || ''; if (!bloecke[b]) { bloecke[b] = []; schluessel.push(b); } bloecke[b].push(e); });
      schluessel.sort(function (a, b) { return vergleich(blockSort(a), blockSort(b)); }).forEach(function (b) {
        var liste = bloecke[b].sort(function (x, y) { return (reihen[x.art] - reihen[y.art]) || x.thema.localeCompare(y.thema, 'de'); });
        var ks = liste.map(karte); karten = karten.concat(ks);
        sek.appendChild(el('div', { cls: 'block' }, [
          el('div', { cls: 'bnr', text: b || '–', title: b ? 'Block ' + b : 'blockübergreifend' }),
          el('div', { cls: 'bliste' }, ks)
        ]));
      });
      if (alt.length) {
        var ks = alt.sort(function (a, b) { return vergleich(blockSort(a.block), blockSort(b.block)); }).map(karte);
        ks.forEach(function (k) { k._alt = true; }); karten = karten.concat(ks);
        sek.appendChild(el('details', { cls: 'alt' }, [el('summary', { text: 'Ältere Versionen (' + alt.length + ')' })].concat(ks)));
      }
      inhalt.appendChild(sek);
    });
    inhalt.appendChild(el('p', { id: 'leer', text: 'Keine Treffer.' }));

    if (!gezeichnet) {
      alteKnoten.forEach(function (n) { if (n.tagName === 'H2' || (n.matches && n.matches('a.karte'))) n.remove(); });
      var alterFilter = $('#filter'); if (alterFilter) alterFilter.remove();
      main.appendChild(filterleiste());
      main.appendChild(inhalt);
      document.body.appendChild(el('footer', { id: 'fuss' }));
      document.body.appendChild(qrDialog());
      gezeichnet = true;
    } else {
      $('#liste').replaceWith(inhalt);
    }
    chipsAktualisieren();
    var anzahl = karten.filter(function (k) { return !k._alt; }).length;
    $('#fuss').innerHTML = '';
    $('#fuss').appendChild(document.createTextNode(anzahl + ' Einträge'));
    $('#fuss').appendChild(el('span', { cls: 'nodruck', text: ' · Taste / springt ins Suchfeld' }));
    anwenden(false);
    if (location.hash && !zeichnen._gesprungen) { zeichnen._gesprungen = true; var ziel = document.getElementById(location.hash.slice(1)); if (ziel) ziel.scrollIntoView(); }
  }

  // ---------- 5. Filter ----------
  function filterleiste() {
    var suche = el('input', { type: 'search', id: 'suche', placeholder: 'Suchen, z. B. Spule, U12, Block 13 …', 'aria-label': 'Durchsuchen', autocomplete: 'off' });
    suche.value = z.q;
    suche.addEventListener('input', function () { z.q = suche.value; anwenden(true); });
    suche.addEventListener('keydown', function (e) { if (e.key === 'Escape') { suche.value = ''; z.q = ''; anwenden(true); } });
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && document.activeElement !== suche && !e.ctrlKey && !e.metaKey && !/input|textarea/i.test(document.activeElement.tagName)) { e.preventDefault(); suche.focus(); }
    });
    var qr = el('button', { type: 'button', cls: 'knopf', id: 'qrknopf', title: 'QR-Code für diese Ansicht', text: 'QR-Code' });
    qr.addEventListener('click', qrZeigen);
    return el('div', { id: 'filter', role: 'search' }, [
      el('div', { cls: 'suchzeile' }, [suche, qr]),
      el('div', { cls: 'zeile', id: 'fk' }, [el('span', { cls: 'lbl', text: 'Klasse' })]),
      el('div', { cls: 'zeile', id: 'fa' }, [el('span', { cls: 'lbl', text: 'Art' })]),
      el('div', { id: 'treffer', 'aria-live': 'polite' })
    ]);
  }

  function chipsAktualisieren() {
    var klassen = reihenfolge.filter(function (o) { return karten.some(function (k) { return k._e.ordner === o; }); }).map(function (o) { return klassenName[o]; });
    var arten = ARTEN.filter(function (a) { return karten.some(function (k) { return k._e.art === a; }); });
    var mitNeu = karten.some(function (k) { return k._e.neu; });
    function chip(ziel, text, wert, schl) {
      var b = el('button', { type: 'button', cls: 'chip', text: text });
      b.dataset.schl = schl; b.dataset.wert = wert;
      b.addEventListener('click', function () { if (schl === 'neu') z.neu = !z.neu; else z[schl] = wert; anwenden(true); });
      ziel.appendChild(b);
    }
    var fk = $('#fk'), fa = $('#fa');
    $$('.chip', fk).concat($$('.chip', fa)).forEach(function (c) { c.remove(); });
    chip(fk, 'Alle', '', 'klasse'); klassen.forEach(function (k) { chip(fk, k, k, 'klasse'); });
    chip(fa, 'Alle', '', 'art'); arten.forEach(function (a) { chip(fa, a, a, 'art'); });
    if (mitNeu) chip(fa, 'Nur neue', '1', 'neu');
    if (z.klasse && klassen.indexOf(z.klasse) < 0) z.klasse = '';
    if (z.art && arten.indexOf(z.art) < 0) z.art = '';
    if (!mitNeu) z.neu = false;
  }

  function anwenden(url) {
    var w = norm(z.q).split(/\s+/).filter(Boolean), n = 0, gesamt = 0;
    karten.forEach(function (k) {
      var ok = (!z.klasse || k._klasse === z.klasse) && (!z.art || k._e.art === z.art) && (!z.neu || k._e.neu) &&
        w.every(function (x) { return k._text.indexOf(x) >= 0; });
      k.classList.toggle('verborgen', !ok);
      if (!k._alt) { gesamt++; if (ok) n++; }
    });
    $$('#liste .block, #liste details.alt, #liste section.klasse').forEach(function (b) {
      b.classList.toggle('verborgen', !$('.karte:not(.verborgen)', b));
    });
    $$('#filter .chip').forEach(function (b) {
      var an = b.dataset.schl === 'neu' ? z.neu : b.dataset.wert === z[b.dataset.schl];
      b.setAttribute('aria-pressed', String(an));
    });
    var tr = $('#treffer'); tr.textContent = n + ' von ' + gesamt + ' Einträgen';
    if (z.klasse || z.art || z.neu || z.q) {
      var r = el('button', { type: 'button', text: 'Filter zurücksetzen' });
      r.addEventListener('click', function () { z = { klasse: '', art: '', neu: false, q: '' }; $('#suche').value = ''; anwenden(true); });
      tr.appendChild(r);
    }
    $('#leer').style.display = $('#liste .karte:not(.verborgen)') ? 'none' : 'block';
    if (url && history.replaceState) {
      var q = new URLSearchParams();
      if (z.klasse) q.set('klasse', z.klasse); if (z.art) q.set('art', z.art); if (z.neu) q.set('neu', '1'); if (z.q) q.set('q', z.q);
      var s = q.toString();
      history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash);
    }
  }

  // ---------- 6. QR-Code (Bibliothek lokal in assets/qrcode.js) ----------
  function qrDialog() {
    var zu = el('button', { type: 'button', cls: 'knopf', id: 'qrzu', text: 'Schließen' });
    var d = el('dialog', { id: 'qr', 'aria-labelledby': 'qrtitel' }, [
      el('h2', { id: 'qrtitel', text: 'Diese Ansicht öffnen' }), el('div', { id: 'qrbild' }), el('p', { id: 'qrtext' }), zu
    ]);
    zu.addEventListener('click', function () { d.close ? d.close() : d.removeAttribute('open'); });
    d.addEventListener('click', function (e) { if (e.target === d && d.close) d.close(); });
    return d;
  }
  function qrZeigen() {
    function los() {
      var adr = location.href, qr = window.qrcode(0, 'M');
      qr.addData(adr); qr.make();
      $('#qrbild').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
      $('#qrtext').textContent = adr;
      var d = $('#qr'); if (d.showModal) d.showModal(); else d.setAttribute('open', '');
    }
    if (window.qrcode) return los();
    var s = document.createElement('script'); s.src = 'assets/qrcode.js'; s.onload = los; document.head.appendChild(s);
  }
})();
