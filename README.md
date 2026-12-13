# PnP Combat

PnP Combat ist eine browserbasierte Kampfverwaltung für Pen-and-Paper-Runden, insbesondere für Pathfinder und Dungeons & Dragons. Sie unterstützt Spielleitungen dabei, Teilnehmer vorzubereiten und während des Kampfes Initiative, Züge und Trefferpunkte im Blick zu behalten.

## Funktionen

- Spielerfiguren und Monster anlegen und aus einer durchsuchbaren Bibliothek auswählen.
- Initiative und Geschicklichkeitsmodifikator erfassen; bei gleicher Initiative entscheidet der höhere Geschicklichkeitsmodifikator.
- Runden und aktive Züge verwalten und auch während eines Kampfes Teilnehmer hinzufügen.
- Trefferpunkte verwalten sowie Schaden, Heilung und Notizen pro Figur eintragen.
- Eine separate Anzeige für die Spielrunde öffnen und bei Bedarf drehen.
- Die Bibliothek als JSON oder YAML exportieren und importieren.

## Screenshots

### Kampfverwaltung

![Laufender Kampf mit Initiativereihenfolge, Trefferpunkten und Statusnotizen](docs/screenshots/kampfverwaltung.png)

_Runde und aktive Figur bleiben zusammen mit TP und Notizen im Blick._

### Bibliothek

![Bibliotheksexport mit YAML-Vorschau und JSON-Option](docs/screenshots/bibliothek.png)

_Der Bibliothekstext kann als YAML oder JSON kopiert und gesichert werden._

### Zusatzfenster

![Separate Anzeige mit Runde, aktivem Zug und Teilnehmern](docs/screenshots/zusatzfenster.png)

_Die kompakte Anzeige eignet sich als separate Übersicht für die Spielrunde._

## Erste Schritte

1. Spielerfiguren und Monster hinzufügen oder aus der Bibliothek auswählen. Für Monster sind maximale Trefferpunkte erforderlich; bei Spielerfiguren sind sie optional.
2. Für alle Teilnehmer eine Initiative eintragen und bei Bedarf den Geschicklichkeitsmodifikator für Gleichstände setzen.
3. Den Kampf starten. Die Anwendung sortiert die Teilnehmer nach Initiative und zeigt die aktuelle Runde und den aktiven Zug an.
4. Züge weiterschalten und bei Bedarf Schaden, Heilung oder Notizen erfassen. Weitere Teilnehmer können auch während des Kampfes hinzugefügt werden.
5. Optional die separate Anzeige für die Spielrunde öffnen. Beim Beenden des Kampfes bleiben Spielerfiguren in der Aufstellung; Monster werden daraus entfernt.

## Datenschutz und Speicherung

Die Anwendung läuft im Browser. Spiel- und Bibliotheksdaten werden im lokalen Browserspeicher (`localStorage`) gespeichert und von der Anwendungslogik nicht an ein Backend oder einen Drittanbieter übertragen. Gelöschte Browserdaten können dabei zum Verlust der gespeicherten Daten führen.

Zur Sicherung lässt sich die **Bibliothek** als JSON- oder YAML-Text exportieren und später durch Einfügen des Textes wieder importieren. Der Export sichert nicht den gesamten Kampfzustand.

Beim Laden und gegebenenfalls Aktualisieren der Anwendung werden eigene Anwendungsdateien vom Hosting-Server abgerufen; dabei können Verbindungsdaten beim Hosting-Anbieter anfallen. Verwendete Drittanbieter-Bibliotheken sind Bestandteil der ausgelieferten Anwendung und werden nicht zur Laufzeit von Drittanbietern nachgeladen.

## Lokale Entwicklung

Voraussetzungen sind npm und eine der in [`package.json`](package.json) angegebenen Node.js-Versionen: `^22.22.3`, `^24.15.0` oder `>=26.0.0`.

```bash
git clone https://github.com/GedNX/PnP-Combat.git
cd PnP-Combat
npm ci
npm start
```

Anschliessend die Anwendung unter <http://localhost:4200/> öffnen.

Weitere Befehle:

```bash
npm run build                 # Produktions-Build erstellen
npm test -- --watch=false     # Vitest-Tests einmalig ausführen
npm run lint                  # TypeScript und Templates prüfen
npm run prettier:check        # Formatierung prüfen
```

## Mitwirken

Beiträge und Verbesserungsvorschläge sind willkommen. Änderungen können über GitHub als Issue oder Pull Request eingebracht werden.

## Lizenz

Dieses Projekt steht unter der [MIT-Lizenz](LICENSE).
