# PnP Combat

PnP Combat ist eine browserbasierte Kampfverwaltung für Pen-and-Paper-Runden, insbesondere für Pathfinder und Dungeons & Dragons. Sie unterstützt Spielleitungen dabei, Teilnehmer vorzubereiten und während des Kampfes Initiative, Züge, Spielerzustände und Monster-Trefferpunkte im Blick zu behalten.

Technische Orientierung für KI-Werkzeuge und Entwicklungsarbeiten bietet die [KI-Projektdokumentation](docs/ai-project-guide.md).

## Funktionen

- 🧙 Spielerfiguren und Monster anlegen und aus einer durchsuchbaren Bibliothek auswählen.
- 🎲 Initiative und Geschicklichkeitsmodifikator erfassen; bei gleicher Initiative entscheidet der höhere Geschicklichkeitsmodifikator.
- 🔄 Runden und aktive Züge verwalten und auch während eines Kampfes Teilnehmer hinzufügen.
- ❤️ Trefferpunkte, Schaden und Heilung für Monster sowie Notizen für alle Figuren verwalten.
- 🛡️ Spielerzustände ohne Trefferpunkte verwalten; die Spieler führen Schaden und Heilung selbst nach.
- 🕯️ Todesmarkierungen bestätigen und verstorbene Spielerfiguren in der Bibliothek sichtbar halten.
- 🗂️ Kampfvorlagen mit wiederverwendbaren Monsteraufstellungen und individuellen TP/Status pro Exemplar verwalten.
- 🖥️ Eine separate Anzeige für die Spielrunde öffnen und bei Bedarf drehen.
- 📦 Bibliothek und Kampfvorlagen als JSON oder YAML exportieren und importieren.
- 🧪 Gekennzeichnete Demo-Daten für Bibliothek, Vorbereitung oder einen laufenden Beispielkampf erstellen.

## Screenshots

### Kampfverwaltung

![Laufender Demo-Kampf mit Initiativereihenfolge, Monster-Trefferpunkten und Spielerzuständen](docs/screenshots/kampfverwaltung.png)

_Runde und aktive Figur bleiben zusammen mit Spielerzuständen, Monster-TP und Notizen im Blick._

### Bibliothek

![Bibliotheksbearbeitung mit Monster- und Spielervorlagen](docs/screenshots/bibliothek.png)

_Monster-TP lassen sich anpassen; die Spielerfiguren werden mit ihrem Lebensstatus aufgeführt._

### Demo-Vorbereitung

![Vorbereitete Demo-Begegnung mit Spielerfiguren und Monstern](docs/screenshots/demo-vorbereitung.png)

_Die Begegnung zeigt Initiativen, Monster-Trefferpunkte und Statusnotizen vor dem Kampfstart._

### Zusatzfenster

![Zusatzfenster mit Initiativereihenfolge und Demo-Spielerzuständen](docs/screenshots/zusatzfenster.png)

_Die kompakte Anzeige zeigt die Teilnehmenden und ihre Zustände als separate Übersicht für die Spielrunde._

## Erste Schritte

1. Spielerfiguren und Monster hinzufügen oder aus der Bibliothek auswählen. Für Monster sind maximale Trefferpunkte erforderlich; Spielerfiguren haben keine Trefferpunkte in der Anwendung.
2. Für alle Teilnehmer eine Initiative eintragen und bei Bedarf den Geschicklichkeitsmodifikator für Gleichstände setzen.
3. Den Kampf starten. Die Anwendung sortiert die Teilnehmer nach Initiative und zeigt die aktuelle Runde und den aktiven Zug an.
4. Züge weiterschalten, Monster-Schaden und -Heilung erfassen und bei Bedarf Spielerzustände oder Notizen ändern. Weitere Teilnehmer können auch während des Kampfes hinzugefügt werden.
5. Optional die separate Anzeige für die Spielrunde öffnen. Beim manuellen Kampfende bleiben überlebende Spielerfiguren vorbereitet; tote Spielerfiguren und Monster werden aus der Aufstellung entfernt.

## Kampfvorlagen

Begegnungen lassen sich unabhängig von der aktuellen Aufstellung vorbereiten. Öffne im Vorbereitungsbereich das Buchsymbol rechts neben **Aus Kampfvorlage laden**, um Vorlagen anzulegen und zu bearbeiten. Wähle zum Laden im benachbarten Dropdown **Aus Kampfvorlage laden** und suche nach dem Vorlagennamen. Erstelle eine benannte Vorlage, wähle Bibliotheksmonster über die durchsuchbare Auswahl aus oder übernimm Monster aus der Vorbereitung. Mehrere Exemplare desselben Monsters sind möglich; maximale Trefferpunkte und Beschreibung/Status werden pro Exemplar gespeichert. Spielerfiguren und Initiativen gehören nicht zur Vorlage.

Beim Laden zeigt eine Vorschau die bisherigen Teilnehmer, die entfernt werden, und die Monster, die hinzukommen. Erst nach Bestätigung wird die gesamte Vorbereitung einschliesslich Spielerfiguren ersetzt. Geladene Monster erhalten eigene Identitäten, volle gespeicherte Trefferpunkte und noch keine Initiative. Während eines Kampfes sind Vorlagenverwaltung und Laden gesperrt.

Änderungen an Bibliotheksmonstern werden bei betroffenen Vorlagen gemeinsam mit vorbereiteten Teilnehmern bestätigt. Individuell angepasste Trefferpunkte und Status bleiben erhalten. Ein Monster, das noch in einer Vorlage vorkommt, kann nicht einzeln aus der Bibliothek gelöscht werden.

## Demo-Daten

In der aufgeklappten Bibliothek lassen sich Demo-Spielerfiguren und Monster nur zur Bibliothek hinzufügen, zusätzlich als Begegnung vorbereiten oder direkt als laufenden Demo-Kampf starten. Alle Demo-Namen tragen das 🧪-Emoji. Vorhandene Bibliothekseinträge werden nicht überschrieben; bei einer Vorbereitung oder einem Demo-Kampf muss die aktuelle Aufstellung leer sein. Verstorbene oder gesperrte Spielerfiguren werden nicht wiederbelebt.

## Spielerzustände und Kampfende

Spielerfiguren können im Kampf «normal», «sterbend», «stabilisiert» oder «tot» sein. Sterbende und stabilisierte Figuren bleiben zugfähig; tote nicht. Die Markierung «tot» erfordert eine Bestätigung im modalen Dialog und kann innerhalb der Anwendung nicht rückgängig gemacht werden. Abbrechen oder Escape belässt den bisherigen Zustand. Auch tödlicher Schaden an Monstern muss bestätigt werden.

Verstorbene Spielerfiguren bleiben bis zum Kampfende sichtbar und danach als nicht auswählbare Einträge in der Bibliothek erhalten. Bereits teilnehmende Spielerfiguren sind in der Bibliotheksauswahl ebenfalls sichtbar, aber deaktiviert. Stirbt die aktive Spielerfigur, folgt automatisch der nächste zugfähige Teilnehmer. Gibt es nach dem Tod einer Spielerfigur keinen zugfähigen Teilnehmer mehr, endet der Kampf automatisch und alle Teilnehmer werden entfernt; eine Meldung nennt Figur und Grund. Bleibt der Kampf wegen eines Speicherfehlers aktiv, kann der automatische Abschluss erneut versucht werden.

Beim manuellen Kampfende werden überlebende Spielerfiguren auf «normal» zurückgesetzt und für den nächsten Kampf vorbereitet; tote Spielerfiguren und Monster werden aus der Aufstellung entfernt.

## Datenschutz und Speicherung

Die Anwendung läuft im Browser. Spiel- und Bibliotheksdaten werden im lokalen Browserspeicher (`localStorage`) gespeichert und von der Anwendungslogik nicht an ein Backend oder einen Drittanbieter übertragen. ⚠️ Gelöschte Browserdaten können dabei zum Verlust der gespeicherten Daten führen.

Zur Sicherung lassen sich **Bibliothek und Kampfvorlagen** als JSON- oder YAML-Text exportieren und später durch Einfügen des Textes wieder importieren. Der Export sichert nicht die aktuelle Vorbereitung oder den laufenden Kampf.

Beim Import gelten die Modi «Hinzufügen», «Hinzufügen und überschreiben» und «Ersetzen» auch für Kampfvorlagen. Eine ältere Datei ohne Vorlagenliste lässt vorhandene Vorlagen unverändert; fehlt danach ein benötigtes Bibliotheksmonster, wird der Import vollständig abgelehnt. Leere oder doppelte Vorlagennamen, Vorlagen ohne Monster und ungültige Monsterreferenzen werden ebenfalls abgelehnt. Import und Export sind während eines Kampfes gesperrt.

Der Export enthält auch die Lebensmarkierung von Spielerfiguren. Beim Import behält «Hinzufügen» bestehende Einträge; «Hinzufügen und überschreiben» und «Ersetzen» übernehmen den importierten Stand. Dadurch kann ein älteres Backup eine Todesmarkierung in der Bibliothek aufheben; bereits tote Teilnehmer werden dabei nicht wiederbelebt. Importierte Todesmarkierungen werden auf vorhandene Teilnehmer angewandt.

Alte Monster- und Spielervorlagen im Browserspeicher werden einmalig in die gemeinsame Bibliothek übernommen; vorhandene Bibliothekseinträge haben Vorrang. Erfolgreich übernommene, unveränderte alte Speicherstände werden entfernt. Frühere Spieler-Trefferpunkte werden ignoriert.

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

Beiträge und Verbesserungsvorschläge sind willkommen. In [`IDEEN.md`](IDEEN.md) sammeln wir mögliche und teilweise umgesetzte Weiterentwicklungen samt Status. Änderungen können über GitHub als Issue oder Pull Request eingebracht werden.

## Lizenz

Dieses Projekt steht unter der [MIT-Lizenz](LICENSE).
