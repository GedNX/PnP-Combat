# Hinweise für KI-Arbeiten

## Projekt

PnP Combat ist eine browserbasierte Angular-Anwendung zur Vorbereitung und Verwaltung von Pen-and-Paper-Kämpfen. Die nutzerorientierte Übersicht und lokale Startanleitung stehen in [`README.md`](README.md); der ausführliche technische Leitfaden befindet sich in [`docs/ai-project-guide.md`](docs/ai-project-guide.md). [`IDEEN.md`](IDEEN.md) sammelt zukünftige und teilweise umgesetzte Ideen samt Status; behandle sie nicht ohne Prüfung als Beschreibung des aktuellen Funktionsumfangs. Für den Ist-Zustand sind Implementierung und Tests maßgeblich.

## Arbeitskonventionen

- Lies für Änderungen am Verhalten zuerst den Leitfaden und verfolge den bestehenden Datenfluss in Implementierung und benachbarten Tests. Code und Tests sind maßgeblich, falls Dokumentation und Implementierung voneinander abweichen.
- Halte Änderungen klein und passend zu den vorhandenen Angular-Standalone-Komponenten, Signals, `OnPush`, SCSS und striktem TypeScript. Nutze bestehende Dienste und Muster, statt dieselbe Zustands- oder Speicherlogik neu einzuführen.
- Spielerzustände werden ohne Spieler-Trefferpunkte verwaltet. Kampfzug, Bibliotheksimport und Persistenz haben fachliche Schutzregeln; prüfe vor Änderungen die relevanten Tests und ergänze oder aktualisiere sie bei Verhaltensänderungen.
- Aktualisiere technische Dokumentation gemeinsam mit Änderungen an Architektur, Speicherformaten, Regeln oder Entwicklungsabläufen. Erfinde keine neuen Produktregeln in Dokumentation oder Code.
- Wenn du funktionale Änderungen in `README.md` dokumentierst, frage die nutzende Person, ob du dazu einen oder mehrere Screenshots erstellen sollst. Erstelle Screenshots nur nach ihrer Zustimmung.

## Prüfungen

Voraussetzung ist eine in `package.json` unterstützte Node.js-Version (`^22.22.3`, `^24.15.0` oder `>=26.0.0`) und npm. Abhängigkeiten lassen sich mit `npm ci` installieren.

```bash
npm test -- --watch=false
npm run build
npm run lint
npm run prettier:check
```

Führe bei Codeänderungen mindestens die passenden benachbarten Tests aus. Bei reinen Dokumentationsänderungen genügt der Markdown-Formatierungscheck für die geänderten Dateien; Build und Anwendungstests sind dafür nicht erforderlich.
