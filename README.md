# 🐾 RottyAtlas DACH – Rottweiler Züchter & Wurfplanungen

👉 **Live-Seite:** **[https://sebigentner.github.io/rotty/](https://sebigentner.github.io/rotty/)**

Interaktiver Überblick über registrierte Rottweiler-Züchter und aktuelle Wurfplanungen in **Deutschland, Österreich und der Schweiz (D/A/CH)** – inklusive Karte, Umkreissuche, Kontakt-Assistent, Kauf-Ratgeber und Fachglossar.

---

## ✨ Features

- 🗺️ **Interaktive D/A/CH-Karte:** *Dark Navi*, *Satellit (Navi)* und *Karte (Hell)* mit Marker-Clustern und farblicher Hervorhebung aktiver Wurfplanungen.
- 📍 **Umkreissuche & Entfernung:** Suche per PLZ, Stadt oder aktuellem Browser-Standort – mit Entfernungsangabe (`km`) bei jedem Ergebnis.
- 📅 **Wurfplanungs-Zeitraum:** Automatische Berechnung von **erwartetem Wurftermin** (+63 Tage) und **voraussichtlicher Abgabe** (+8 Wochen) aus offiziellen Deckakten.
- ✉️ **Kontakt- & Anfrage-Assistent:** Vorab gesammelte Kontaktdaten (E-Mail, Telefon, validierte Websites) sowie ein persönlicher Anfrage-Generator (Standardwunsch: *Rüde*).
- ⭐ **Favoriten & Notizen:** Züchter und Würfe lokal im Browser merken und eigene Notizen festhalten.
- 🏷️ **Tag-Bubbles & Tooltips:** Gesundheits- und Prüfungskürzel (`HD-Frei`, `ED-Frei`, `JLPP-N/N`, `IPO/IGP III`, `BH`, `ZTP`) als farbige Tags mit sofortigen Mouseover-Erklärungen.

---

## 📚 Subpages

- 🛡️ **[Ratgeber & Recht (D/A/CH)](https://sebigentner.github.io/rotty/ratgeber.html):** Interaktiver Bundesland-/Kanton-Check, 15-Wochen-Importregel, Gesundheits- & Wesenswissen, Kosten und Besuchs-Checkliste.
- 📖 **[Glossar](https://sebigentner.github.io/rotty/glossar.html):** Durchsuchbares Nachschlagewerk für alle ADRK-/VDH-/Zucht-Abkürzungen.
- 🔗 **[Quellen & Datenstand](https://sebigentner.github.io/rotty/quellen.html):** Transparente Übersicht aller Datenquellen, Verbände und des letzten Sync-Zeitpunkts.

---

## 🔄 Datenquellen & Updates

- **ADRK e.V.:** Züchterverzeichnis & aktuelle Deckakte (`adrk.de`)
- **Rottweiler.de:** Verzeichnisse für Deutschland, Österreich und die Schweiz (`rottweiler.de`)
- **Deine-Tierwelt:** Direktsuch-Verlinkung nach Suchort (`deine-tierwelt.de`)

Eine GitHub Action (`.github/workflows/pages.yml`) synchronisiert die Daten täglich automatisch, prüft auf neue Wurfplanungen (`scripts/check-alerts.mjs`) und deployt auf GitHub Pages.

---

## 💻 Lokal starten

```bash
npm run sync   # Daten von ADRK & Rottweiler.de aktualisieren + geocodieren
npm start      # Lokalen Server auf http://localhost:3456 starten
```
