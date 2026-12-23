# RottyAtlas – Acceptance Criteria & Learnings

## Acceptance Criteria (ACs)

### AC-1: Datenbasis, D/A/CH-Abdeckung & Transparenz
- [x] Züchter aus **Deutschland (DE), Österreich (AT) und der Schweiz (CH)** werden aus `adrk.de` und `rottweiler.de` zusammengeführt, dedupliziert und per PLZ geocodiert.
- [x] Die letzten 3 ADRK-Deckakt-Monate werden kombiniert und um **SRC (Schweiz)** ergänzt; erwarteter Wurftermin (+63 Tage) und voraussichtliche Welpenabgabe (+8 Wochen) werden berechnet.
- [x] Öffentliche Kontaktdaten (E-Mail, Telefon, live-validierte Websites) werden beim Sync vorab in `breeders.json` gespeichert, sodass sie auch statisch auf GitHub Pages verfügbar sind.
- [x] Alle hinterlegten Quell- und Züchter-Profil-URLs sind auf Erreichbarkeit geprüft (`HTTP 2xx/3xx`).
- [x] Datenstand (Datum, Uhrzeit) und Herkunft werden als einheitliche Status-Leiste im Header und auf `quellen.html` transparent angezeigt.

### AC-2: Karte, Navigation & Google Maps
- [x] Interaktive Karte (Leaflet + MarkerCluster) mit **Dark Navi** (`Esri World Dark Gray Canvas`), **Satellit (Navi)** und **Karte (Hell)**.
- [x] Karte ist mit aktiven Tag-/Wurffiltern synchron (zeigt bei aktiven Filtern bzw. im Tab *Wurfplanungen* nur passende Züchter mit Würfen).
- [x] 1-Klick **Google Maps ↗** Routen-Link auf allen Karten, Popups und im Kontakt-Dialog.

### AC-3: Suche, Filter & Persistenz
- [x] Alle Such- und Filter-Controls liegen kompakt auf **einer einzigen horizontalen Zeile** (`PLZ / Stadt + Radius + 📍` | `Wurfzeitraum` | `Zwinger, Hund…` | `♥ Favoriten` | `Tags` | `Filter`).
- [x] Der Standard-Wurfzeitraum **„Ab heute (+4 Mon.)“** startet immer exakt am heutigen Datum; heutige Daten werden als `Heute (TT.MM.JJJJ)` markiert.
- [x] Letzte Suche (`PLZ`, `Radius`, `Wurfzeitraum`, `Land`) wird im `localStorage` gespeichert und beim Reload automatisch wiederhergestellt.
- [x] Kategorisierte Tag-Filter (`Gesundheit`, `Prüfungen`, `Zucht & Titel`) sowie einzelne Sichtbarkeits-Schalter, um Tag-Kategorien auf Ergebnis-Karten auszublenden.

### AC-4: Kontakt-Assistent, Favoriten & Alerts
- [x] Kontakt-Dialog (`<dialog>`) mit persönlichem **Anfrage-Generator** (Standardwunsch: **„Rüde“**), 1-Klick-Kopieren und `mailto:`.
- [x] Favoriten nutzen ein **Herz-Icon**; eigene Subpage `favoriten.html` für gespeicherte Würfe, Züchter und persönliche Notizen.
- [x] Täglicher GitHub-Action-Sync inkl. konfigurierbarem **Wurf-Alert** (`ALERT_PLZ=70567`, `ALERT_RADIUS_KM=250` als GitHub-Actions-Variablen mit dynamischer PLZ-Auflösung).

### AC-5: UX, Barrierefreiheit & Subpages
- [x] Rottweiler-Farbpalette (Black & Mahagoni-Tan), generiertes `RottyAtlas`-Header-Logo (`rotty-icon.jpg`), Herz-Favicon (`rotty-fav.svg`), ♂/♀-Eltern-Icons und globale Top-Layer-Tooltips (`#floating-tooltip`).
- [x] Konsistente, sticky Topbar-Navigation über alle 5 Seiten (`index.html`, `favoriten.html`, `ratgeber.html`, `glossar.html`, `quellen.html`) und Mobile-Umschalter (`📋 Liste | 🗺️ Karte`).
- [x] Skip-Link, `:focus-visible`-Ringe, `>= 40px` Touch-Targets, `prefers-reduced-motion` und `autocomplete`-Attribute.

---

## Learnings aus der Session

1. **Karten-Kacheln immer visuell im Browser prüfen:** CARTO `dark_all` lieferte `HTTP 200`, zeigte im Browser aber Wasserzeichen (*„API KEY REQUIRED“*). `Esri World Dark Gray Canvas` liefert ohne API-Key ein ruhiges Anthrazit-Kartenbild statt schmutziger `invert()`-Farben auf OSM.
2. **`overflow: clip` auf Parent-Panels bricht Popover & Tooltips:** `::after`-Tooltips in `overflow-y: auto` und `position: absolute`-Popover in `overflow: clip` werden abgeschnitten. Lösung: globales `position: fixed` `#floating-tooltip` am `<body>`-Ende (`z-index: 10000`) sowie `overflow: visible` + Light-Dismiss für Dropdown-Popover.
3. **Topbar-Stabilität durch 3 feste Flex-Zonen:** Navigation direkt neben dem Brand verankern (`topbar__meta` mit `margin-inline-start: auto`), damit die Menü-Position beim Wechsel zwischen Haupt- und Unterseiten nicht springt.
4. **Alle Such-/Filter-Controls in eine horizontale Zeile:** Eine einzige schlanke Toolbar-Zeile spart vertikalen Platz und verhindert Verwechslungen zwischen Umkreissuche und Textfilter.
5. **Browser-Favicon-Cache umgehen:** Browser cachen `favicon.svg` hartnäckig; ein neuer Dateiname mit Cache-Buster (`rotty-fav.svg?v=1`) erzwingt sofortiges Neuladen.
6. **Dual-Betrieb & Bot-Schutz:** Mit relativen Pfaden, vorab gesammelten Kontaktdaten und Client-Geocoding läuft die App lokal und auf GitHub Pages; Portale mit Captcha (`deine-tierwelt.de`) werden respektiert und als dynamische Direktsuch-Links eingebunden.
