# RottyAtlas DACH – Acceptance Criteria & Learnings

## Acceptance Criteria (ACs)

### AC-1: Datenbasis, DACH-Abdeckung & Transparenz
- [x] Züchter aus **Deutschland (DE), Österreich (AT) und der Schweiz (CH)** werden aus `adrk.de` und `rottweiler.de` zusammengeführt, dedupliziert und per PLZ geocodiert.
- [x] Aktuelle ADRK-Deckakte werden automatisch um **erwarteten Wurftermin (+63 Tage)** und **voraussichtliche Welpenabgabe (+8 Wochen)** ergänzt.
- [x] Alle hinterlegten Quell- und Züchter-Profil-URLs sind auf Erreichbarkeit geprüft (`HTTP 2xx/3xx`).
- [x] Datenstand (Datum, Uhrzeit, relatives Alter) und Herkunft (`adrk.de`, `rottweiler.de`, ADRK-Periode) werden im Header und auf `quellen.html` transparent angezeigt.

### AC-2: Karte & Navigation
- [x] Interaktive Deutschland-/DACH-Karte (Leaflet + MarkerCluster) mit Standard-Ansicht **Satellit (Navi)** (Esri World Imagery + Straßennetz + Ortsnamen) und Umschalter auf **Karte (Dark)**.
- [x] Farblich unterscheidbare Pins für Züchter mit aktueller Wurfplanung vs. allgemeine Züchterstandorte.

### AC-3: Suche & Filter
- [x] **Umkreissuche** per PLZ, Stadtname oder Browser-Standort (`📍`) mit Radius-Auswahl (`25`–`250 km`), Suchkreis auf der Karte und km-Anzeige.
- [x] **Datums-Range-Suche** nach *Erwarteter Wurftermin*, *Voraussichtliche Abgabe (~8 Wo.)* oder *Deckdatum* inkl. Presets (*Aktuell*, *+3 Mon.*, *+6 Mon.*, *Alle 2026*).
- [x] Filter nach **Land (D/A/CH)**, Region/Bundesland, Freitext, **Mit Wurf**, **ADRK** und **Favoriten (`★`)**.

### AC-4: Kontakt-Assistent & Welpenwunsch
- [x] Kontakt-Dialog (`<dialog>`) lädt öffentliche Kontaktdaten (E-Mail, Telefon, live-validierte Websites) und verlinkt ADRK, Rottweiler.de sowie Google.
- [x] Persönlicher **Anfrage-Generator** speichert Käufer-Profil lokal im Browser, nutzt standardmäßig **„Rüde“** als Wunschgeschlecht und bietet 1-Klick-Kopieren sowie `mailto:`.

### AC-5: Favoriten & Notizen
- [x] Wurfplanungen und Züchter lassen sich auf Karten und im Kontakt-Dialog als Favorit (`★`) markieren und filtern.
- [x] Pro Favorit lässt sich eine persönliche Notiz lokal im Browser speichern.

### AC-6: UX, Wissen & Subpages
- [x] Dark Mode, luftiges Layout mit `16px`-Basisschrift, SVG-Icons und farbigen Tag-Bubbles inkl. Mouseover-Tooltips.
- [x] Eigene Subpages: `ratgeber.html` (Kaufwissen & Recht DE/AT/CH inkl. 15-Wochen-Importregel + Checkliste), `glossar.html` (durchsuchbares Abkürzungs-Glossar) und `quellen.html` (alle Quellen, Verbände & Datenstand).
- [x] Live-Deployment auf GitHub Pages (`https://sebigentner.github.io/rotty/`) mit automatischem täglichen Sync via GitHub Actions.

---

## Learnings aus der Session

1. **Karten-Kacheln immer visuell im Browser prüfen:** CARTO `dark_all` lieferte zwar `HTTP 200`, zeigte im Browser aber Wasserzeichen (*„API KEY REQUIRED“*). OpenStreetMap mit CSS-Dark-Filter sowie Esri World Imagery + Reference-Overlays funktionieren zuverlässig ohne API-Key.
2. **Bot-Schutz respektieren (`deine-tierwelt.de`):** Portale mit Anti-Bot-/Captcha-Sperre nicht umgehen, sondern über dynamische Direktsuch-Links (mit dem gewählten Suchort) einbinden.
3. **ADRK-Endpunkte sind sauber strukturierbar:** `adrk.de` bietet über `suche-zuechter` und `com_adrkmanager&view=deckakte` strukturierte Tabellen mit Zwingern, PLZ, Ort, Deckdatum, Zuchtklasse und Gesundheitswerten (`HD`, `ED`, `JLPP`).
4. **Dual-Betrieb (Lokal + GitHub Pages):** Mit relativen Pfaden und statischem JSON-Fallback (`data/*.json` + Client-Side-Geocoding über Zippopotam/Nominatim) läuft die App sowohl lokal mit Node-Backend als auch rein statisch auf GitHub Pages.
5. **Fachkürzel direkt übersetzen:** Abkürzungen wie `JLPP-N/N`, `IPO/IGP III`, `Gek.b.` oder `KLZ` brauchen für Welpenkäufer sofort sichtbare Tag-Bubbles mit Tooltips und ein eigenes Glossar.
