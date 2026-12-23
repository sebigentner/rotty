# 🐾 RottyAtlas – Rottweiler Züchter & Wurfplanungen (D/A/CH)

👉 **Live-Seite:** **[https://sebigentner.github.io/rotty/](https://sebigentner.github.io/rotty/)**

Interaktiver Überblick über registrierte Rottweiler-Züchter und aktuelle Wurfplanungen in **🇩🇪 Deutschland, 🇦🇹 Österreich und 🇨🇭 der Schweiz** – mit Dark-Navi- & Satelliten-Karte, 1000-km-Umkreis-Regler, Welpen-Countdown, Kontakt-Assistent, Favoriten-Tracker, Kauf-Ratgeber und Fachglossar.

---

## ✨ Features

- 🗺️ **Interaktive Karte:** *Dark Navi* (`Esri World Dark Gray`), *Satellit (Navi)* und *Karte (Hell)* (inkl. automatischer Popup-Helligkeit) sowie 1-Klick **Google Maps Route ↗**.
- 📍 **Live-Umkreis-Regler (`0–1000 km`):** Suche per PLZ, Stadt oder Browser-Standort – inkl. Entfernung (`km`) auf allen Ergebnissen und Speicherung der letzten Suche im Browser.
- ⏳ **Welpen-Countdown & Zeitraum:** Automatische Berechnung von **Gedeckt am**, **Geburt ca.** (+63 Tage) und **Auszug ab** (+8 Wochen) mit Live-Countdown (*„Geburt in X Tagen“*, *„Welpen ca. X Wo.“*, *„Abgabe in X Tg.“*).
- ✉️ **Kontakt- & Anfrage-Assistent:** Vorab gesammelte Kontaktdaten, Top-Gesundheitswerte-Indikator (`HD/ED-Frei & JLPP-N/N`), Direktlinks zu **working-dog.com** (Fotos & Stammbäume) sowie persönlicher Anfrage-Generator (Standardwunsch: *Rüde*).
- ❤️ **Favoriten & Bewerbungs-Tracker:** Herz-Favoriten mit Status (*Gemerkt*, *Angeschrieben*, *Telefoniert*, *Warteliste*, *Besuchstermin*, *Absage*), Notizen sowie **CSV (Excel)-Export, JSON-Export & JSON-Import**.
- 🏷️ **Klickbare Tag-Bubbles & Top-Layer-Tooltips:** Gesundheits- und Prüfungskürzel mit sofortigen Erklärungen beim Hovern, Filterung per Klick und ausblendbaren Karten-Kategorien.

---

## 📚 Seitenübersicht

- 🗺️ **[Karte & Würfe](https://sebigentner.github.io/rotty/):** Interaktive D/A/CH-Karte, horizontale Such-Pill, Tag-Filter und Kontakt-Dialog.
- ❤️ **[Favoriten](https://sebigentner.github.io/rotty/favoriten.html):** Gespeicherte Würfe & Züchter mit Status-Tracker, Notizen, Kontakt-Link und CSV/JSON Export & Import.
- 🛡️ **[Ratgeber & Recht](https://sebigentner.github.io/rotty/ratgeber.html):** Interaktiver Bundesland-/Kanton-Check (🇩🇪/🇦🇹/🇨🇭), 15-Wochen-Importregel, Gesundheits- & Wesenswissen, Kosten und persistente Checkliste.
- 📖 **[Glossar](https://sebigentner.github.io/rotty/glossar.html):** Durchsuchbares Nachschlagewerk für alle ADRK-/VDH-/Zucht-Abkürzungen.
- 🔗 **[Quellen & Datenstand](https://sebigentner.github.io/rotty/quellen.html):** Transparente Übersicht aller Primärquellen, Verbände und ergänzender Portale (*VDH Welpenfinder*, *edogs*, *working-dog*, *honestdog*).

---

## 🔄 Datenquellen, Alerts & Updates

- **Primärquellen:** `adrk.de` (Züchterverzeichnis & 3-Monats-Deckakte), `rottweiler.de` (DE/AT/CH), `rottweilerhunde-club.ch` (SRC Schweiz).
- **Täglicher Sync & Alerts:** `.github/workflows/pages.yml` aktualisiert die Daten täglich um `06:00 UTC` und erstellt bei neuen Deckakten im konfigurierten Umkreis (`ALERT_PLZ` / `ALERT_RADIUS_KM` unter *Repo Settings → Variables*) automatisch ein GitHub-Issue-Alert.

---

## 💻 Lokal starten

```bash
npm run sync   # Daten von ADRK, Rottweiler.de & SRC aktualisieren + geocodieren
npm start      # Lokalen Server auf http://localhost:3456 starten
```
