# Technischer Projektleitfaden für KI-Arbeiten

Dieser Leitfaden ergänzt die nutzerorientierte [`README.md`](../README.md). Die ergänzende [`IDEEN.md`](../IDEEN.md) sammelt mögliche und teilweise umgesetzte Weiterentwicklungen samt Status; sie ist keine verlässliche Beschreibung des aktuellen Funktionsumfangs. Prüfe den jeweiligen Status und gleiche Anforderungen für Änderungen mit Implementierung und Tests ab, die für das bestehende Verhalten maßgeblich bleiben.

## Projekt auf einen Blick

PnP Combat ist eine browserbasierte Angular-Anwendung zur Vorbereitung und Verwaltung von Pen-and-Paper-Kämpfen. Die Anwendung verwendet Standalone-Komponenten, Angular-Signals und `OnPush`; Spiel-, Bibliotheks- und Kampfzustand werden über `localStorage` gespeichert. Ein Backend ist nicht Teil des Datenflusses.

| Bereich                           | Einstiegspunkte                                                                                                                                                           |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App-Einstieg und Routen           | `src/main.ts`, `src/app/app.component.ts`, `src/app/app.routes.ts`                                                                                                        |
| Konfiguration                     | `src/app/app.config.ts`, `angular.json`, `tsconfig.json`                                                                                                                  |
| Kampfoberfläche                   | `src/app/deck/deck.component.ts` und die Komponenten in `src/app/deck/`                                                                                                   |
| Zusatzfenster                     | `src/app/deck/display-view/display-view.component.ts`                                                                                                                     |
| Kurzzeitige Erfolgsmeldungen      | `src/app/shared/notification.service.ts`, `src/app/shared/notification/`                                                                                                  |
| Charakter- und Bibliotheksmodelle | `src/app/model/character.model.ts`                                                                                                                                        |
| Fachliche Zustandsverwaltung      | `src/app/shared/character.service.ts`, `src/app/shared/combat.service.ts`                                                                                                 |
| Kampfregeln                       | `src/app/shared/combat-rules.ts`                                                                                                                                          |
| Kampfvorlagen                     | `src/app/shared/encounter-template.service.ts`, `src/app/deck/encounter-template-picker/`, `src/app/deck/encounter-templates/`                                            |
| Bibliothek und sichere Änderungen | `src/app/shared/character-library.service.ts`, `src/app/shared/library-rules.ts`, `src/app/shared/library-change.service.ts`, `src/app/shared/library-editing.service.ts` |
| Persistenz und Browser-Speicher   | `src/app/shared/character-storage.service.ts`, `src/app/shared/browser-storage.service.ts`                                                                                |
| Tests                             | `*.spec.ts` jeweils neben der Implementierung                                                                                                                             |

## Architektur und Datenfluss

### Kampf und Teilnehmende

- `DeckComponent` verbindet die Vorbereitungs- und Kampfoberfläche mit `CharacterService` und `CombatService`. Startvoraussetzungen für den Kampf, aktiver Teilnehmer, Persistenzmeldungen und das Öffnen des Zusatzfensters werden dort dargestellt bzw. koordiniert.
- `CharacterService` verwaltet die Teilnehmerliste, ihre Änderungen und den Wechsel zwischen Vorbereitung und Kampf. Im Kampf werden Teilnehmer in der Session gespeichert; außerhalb des Kampfes wird die Vorbereitung gespeichert. Er enthält auch Abläufe für Schaden, Heilung, Spielerzustände, Flucht und Kampfende.
- `CombatService` hält den Kampfstatus sowie `round` und `activeId`. Der Dienst speichert den Zugzustand und wählt beim Weiterschalten den nächsten zugfähigen Teilnehmer. Ein neuer Zug wird erst nach erfolgreichem Schreiben im Signal veröffentlicht; Beginnen oder Beenden gilt nur dann als erfolgreich, wenn die erforderlichen Speicherschritte abgeschlossen sind.
- `combat-rules.ts` enthält wiederverwendbare, zustandsfreie Regeln zum Parsen von Initiative, optionalen Zahlen und Trefferpunkten sowie zur Auflösung der aktiven Teilnehmer-ID und zum Namensvergleich.
- `Character` in `character.model.ts` definiert die fachlichen Zustände und Ableitungen. IDs bleiben beim Klonen erhalten; neue IDs werden beim Erzeugen vergeben.

### Bibliothek

- `CharacterLibraryService` erstellt Charaktere aus Bibliothekseinträgen und verarbeitet JSON- sowie YAML-Importe und -Exporte für Bibliothek und Kampfvorlagen. Importmodi sind `add`, `overwrite` und `replace`; `library-rules.ts` stellt die gemeinsame Namensnormalisierung `normalizeLibraryName` (NFKC plus Kleinschreibung) bereit.
- `EncounterTemplateService` plant Speichern, Löschen und Laden gegen einen gemeinsamen Speicher-Snapshot. `EncounterTemplatesComponent` verwaltet eigenständig benannte Vorlagen; aus der Vorbereitungsübersicht kann eine Monsteraufstellung ohne Spieler direkt als Vorlage übernommen und nach Eingabe nur des Namens gespeichert werden. Die vollständige Monsterbearbeitung bleibt über „Neue Vorlage“ und „Bearbeiten“ verfügbar. `EncounterTemplatePickerComponent` stellt die durchsuchbare Ladeauswahl neben der Bibliotheksauswahl bereit. Die Ladebestätigung zeigt nur entfernte und hinzukommende Monster; beim Commit bleiben alle Spielerfiguren mit Identität und Zustand erhalten. Vorlagenmonster erhalten neue IDs, maximale/aktuelle TP aus der Vorlage und noch nicht gesetzte Initiative.
- `LibraryPickerComponent` bietet neben der Teilnehmerauswahl einen Monster-only-Modus für Karten im Vorlageneditor. Die Karten verwenden die Monsterdarstellung der Kampfvorbereitung; das Entfernen erfolgt über einen beschrifteten Iconbutton nahe dem Kartentitel.
- `LibraryTransferComponent` ist die Oberfläche für Ein-/Ausgabe und Demo-Daten. `LibraryEditorComponent` bearbeitet bzw. löscht Einträge. Während eines Kampfes sind Vorlagenverwaltung, Laden, Import und Export gesperrt.
- `NotificationService` und `NotificationComponent` zeigen Erfolgsmeldungen einheitlich als höfliche Live-Infobox für fünf Sekunden; sie kann auch manuell geschlossen werden. Der Host wird sowohl am App-Einstieg als auch innerhalb nativer Editordialoge dargestellt, damit Meldungen nicht hinter der Top-Layer-Dialogfläche verschwinden. Fehler und ausführliche Importberichte bleiben dauerhaft bzw. bis zur Bestätigung sichtbar.
- Änderungen im Editor, Importe und indirekte Monsteränderungen beim Hinzufügen eines Teilnehmers laufen über `LibraryChangeService`: zunächst wird ein Änderungsplan auf Basis eines Speicher-Snapshots erzeugt; anschließend kann die Oberfläche Änderungen gemeinsam bestätigen und den Plan übernehmen. Der Dienst schützt Vorlagenreferenzen beim Löschen, übernimmt geerbte TP-Werte und lehnt veraltete Pläne ab, statt neuere Daten zu überschreiben.
- Das gemeinsame `LibraryPreparationState` (Version `2`) enthält Bibliothek, Vorbereitung, Vorlagen und normalisierte Namen verstorbener Spielfiguren. Version `1` wird beim Lesen verlustfrei als Zustand mit leerer Vorlagenliste behandelt; erst ein erfolgreicher snapshotgeprüfter Schreibvorgang migriert das Speicherformat. Der Export enthält Bibliothek und Vorlagen samt Todesmarkierungen, nicht den gesamten Kampfzustand.

### Persistenz und Zusatzfenster

- `BrowserStorageService` kapselt `localStorage`. Lese-, Schreib- und Löschoperationen behandeln Browser-/Quota-Fehler und geben bei nicht möglicher Speicherung `false` bzw. einen Fallback zurück. `writeIfUnchanged` und `removeIfUnchanged` erlauben zusätzlich Snapshot-Prüfungen.
- `CharacterStorageService` validiert und normalisiert gespeicherte Zustände, einschließlich eindeutiger Vorlagennamen und gültiger Monsterreferenzen, unterscheidet Vorbereitung und aktive Kampf-Session und migriert ältere Speicherformate in den gemeinsamen versionierten Zustand. Für Monster sind fehlende oder `null`-Trefferpunkte als Legacy-Fallback zulässig; vorhandene Werte müssen endliche, nicht negative Zahlen sein. Spieler-Trefferpunkte bleiben ungenutzt. Fehlerhafte Zustände werden nicht stillschweigend mit gültigen Daten überschrieben; bei einer Migration bleiben alte Daten bis zur sicheren Übernahme erhalten.
- `DisplayViewComponent` verwendet dieselben Services wie die Hauptansicht. Bei einem Browser-`storage`-Ereignis lädt es Kampf- und Teilnehmerzustand erneut, damit Änderungen aus einem anderen Fenster/Tab angezeigt werden. `ThemeService` synchronisiert externe Theme-Änderungen und das Entfernen des Theme-Schlüssels ebenfalls über dieses Ereignis. Die Rotation des Displays wird separat gespeichert.
- `app.routes.ts` definiert `/` für den Kampfbereich und `/display` für das Zusatzfenster. `app.config.ts` aktiviert Hash-Routing; der Service Worker wird laut Konfiguration nur außerhalb des Entwicklungsmodus aktiviert.

## Fachliche Fallstricke

### Spielerzustände und Zugberechtigung

- Spieler haben in `Character` keinen Anwendungs-Trefferpunktestand (`maxHitPoint` und `currentHitPoint` sind `null`). Schaden und Heilung in `CharacterService` gelten für Monster; Spieler werden über `PlayerState` (`normal`, `dying`, `stable`, `dead`) verwaltet.
- `canTakeTurn` ist für tote oder geflüchtete Teilnehmende `false`. Sterbende und stabilisierte Spieler sind nicht automatisch tot und bleiben daher zugfähig. Bei einem ungültigen oder nicht mehr vorhandenen `activeId` zeigt `resolveActiveId` den ersten zugfähigen Teilnehmer als Fallback an.
- Der aktive Zug wird über eine stabile Charakter-ID gespeichert. Historische Schlüssel werden bei der Zustandsnormalisierung berücksichtigt; Änderungen an Identitäten oder Migrationen müssen deshalb zusammen mit `CharacterStorageService` und den dazugehörigen Tests geprüft werden.
- Der Tod einer Spielerfigur wird bestätigt und als Todesmarkierung in der Bibliothek gespeichert; tote Namensschlüssel verhindern, dass eine Figur durch bloßes erneutes Hinzufügen wiederbelebt wird. Für konkrete Abläufe siehe `CharacterService.setPlayerState` und `character-library.service.spec.ts`.
- Monster mit null Trefferpunkten sind besiegt. Die Tests stellen sicher, dass ein besiegtes Monster durch spätere Heilung oder Trefferpunktkonfiguration nicht wiederbelebt wird. Bestätigungs- und automatisches Kampfende-Verhalten ist in `CharacterService` und `character.service.spec.ts` abgedeckt.
- Geflüchtete Monster können weder Schaden erhalten noch geheilt werden; nach ihrer Rückkehr sind beide Aktionen wieder möglich.

### Initiative und Kampfablauf

- Initiative muss eine endliche, nicht negative Zahl sein. Ein Geschicklichkeitsmodifikator ist optional, kann aber bei Gleichständen erforderlich sein; die Validierung und Platzierung liegen in `CharacterService`.
- In der Vorbereitung wird Initiative bereits beim `input`-Ereignis gespeichert, damit die Kampfstartfreigabe ohne Fokuswechsel reagiert. Leere oder ungültige Eingaben setzen den Wert auf den nicht startfähigen Sentinel `-1`; negative Werte bleiben ebenfalls nicht startfähig. Gleichstände werden weiterhin über `CharacterService` geprüft.
- `CombatService.nextTurn` überspringt Teilnehmer, die nicht `canTakeTurn` erfüllen, und erhöht die Runde beim Überschreiten des Listenendes. Änderungen an Sortierung, Gleichständen, aktiver ID oder später hinzugefügten Teilnehmenden sollten daher sowohl `combat-rules.spec.ts` als auch `combat.service.spec.ts` berücksichtigen.
- Bibliotheksbearbeitung und Kampf sind gegeneinander geschützt. Beim Kampfstart und bei Bibliotheksänderungen dürfen die Prüfungen in `CombatService`, `LibraryEditingService` und `LibraryChangeService` nicht voneinander abgekoppelt werden.

### Bibliothek, Import und Persistenz

- JSON und YAML werden akzeptiert; ungültige Einträge, leere oder doppelte Vorlagennamen, Vorlagen ohne Monster, ungültige Monsterreferenzen und widersprüchliche Todesmarkierungen führen zur Ablehnung des gesamten Imports. Fachliche Vorlagenfehler werden gesammelt; Zeilennummern stammen aus YAML-Dokumentknoten und gelten auch für JSON. Änderungen können Bibliothek, Vorbereitung und Vorlagen betreffen, deshalb sind Importpläne keine reine Bibliotheksänderung.
- `add` behält bereits vorhandene Einträge und Vorlagen; `overwrite` aktualisiert passende Einträge; `replace` ersetzt Vorlagen nur, wenn die Datei eine explizite Vorlagenliste enthält. Fehlt die Liste in einer älteren Datei, bleiben vorhandene Vorlagen erhalten; fehlen danach benötigte Monster, wird der Import abgelehnt. Explizit importierte Lebensmarkierungen können abhängig vom Modus Todesmarkierungen aufheben; ein bereits toter Kampfteilnehmer wird dadurch nicht automatisch wiederbelebt. Vor Änderungen an diesem Verhalten zuerst `README.md`, `CharacterLibraryService` und `LibraryChangeService` samt Tests abgleichen.
- Namen werden für Gleichheit mit NFKC normalisiert. Legacy-Migrationen dürfen kompatibilitätsgleiche Namen nicht stillschweigend zusammenführen oder verwerfen; bestehende Einträge und Migrationsschutztests sind maßgeblich.
- Speicherfehler sind Teil des Anwendungszustands: `CharacterService.persistenceError` stellt Meldungen für ungültige oder nicht speicherbare Daten bereit. Fehlgeschlagene Speicheroperationen nicht als Erfolg behandeln oder durch einen unbedingten Folgeschreibvorgang übergehen.
- Snapshot-Vergleiche schützen vor Änderungen aus einem anderen Tab bzw. veralteten Bestätigungsdialogen. Neue schreibende Abläufe sollten erwartete Snapshots weiterreichen und Fehlerfälle testen, statt einen zwischenzeitlich geänderten Stand zu überschreiben.
- Migrationen müssen wiederholbar und verlustarm bleiben. Tests in `character-storage.service.spec.ts` dokumentieren, dass ungültige Altbestände erhalten bleiben, vorhandene Einträge Vorrang haben und alte Schlüssel erst nach sicherer Übernahme entfernt werden.

## Typische Einstiegspunkte und passende Tests

| Änderung                                                | Implementierung zuerst prüfen                                                                                                  | Naheliegende Tests                                                                                                           |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Kampfregeln, aktive Figur, Zugwechsel                   | `src/app/shared/combat-rules.ts`, `src/app/shared/combat.service.ts`, `src/app/shared/character.service.ts`                    | `combat-rules.spec.ts`, `combat.service.spec.ts`, `character.service.spec.ts`                                                |
| Teilnehmerkarten und Kampfsteuerung                     | `src/app/deck/card/`, `src/app/deck/combat-controls/`, `src/app/deck/deck.component.ts`                                        | die jeweilige Komponenten-`*.spec.ts`, `deck.component.spec.ts`                                                              |
| Bibliotheksvorlagen und Import/Export                   | `src/app/shared/character-library.service.ts`, `src/app/shared/library-change.service.ts`, `src/app/deck/library-transfer/`    | `character-library.service.spec.ts`, `library-change.service.spec.ts`, `library-transfer.component.spec.ts`                  |
| Kampfvorlagen und Ladevorschau                          | `src/app/shared/encounter-template.service.ts`, `src/app/deck/encounter-template-picker/`, `src/app/deck/encounter-templates/` | `encounter-template.service.spec.ts`, `encounter-template-picker.component.spec.ts`, `encounter-templates.component.spec.ts` |
| Bibliothekseditor und Vorschau                          | `src/app/deck/library-editor/`, `src/app/shared/library-change.service.ts`                                                     | `library-editor.component.spec.ts`, `library-change.service.spec.ts`                                                         |
| Speicherung, Migration und Mehrfenster-Synchronisierung | `src/app/shared/browser-storage.service.ts`, `src/app/shared/character-storage.service.ts`, `src/app/deck/display-view/`       | `browser-storage.service.spec.ts`, `character-storage.service.spec.ts`, `display-view.component.spec.ts`                     |
| Routen oder globale Angular-Konfiguration               | `src/app/app.routes.ts`, `src/app/app.config.ts`, `angular.json`                                                               | `app.routes.spec.ts` sowie gegebenenfalls betroffene Komponenten-Tests                                                       |

## Entwicklungs- und Prüfkonventionen

- Neue Angular-Komponenten sind Standalone und verwenden SCSS sowie `OnPush`; die Defaults sind in `angular.json` festgelegt. Vorhandene Komponenten nutzen Angular-Signals und, wo passend, signalbasierte Formulare. Bestehende Muster beibehalten, statt parallel ein anderes Zustands- oder Formularmodell einzuführen. Der Vorlageneditor begrenzt die Dialoggeometrie; Liste und Editor scrollen unabhängig, damit hinzugefügte Monsterkarten die Textanordnung nicht verschieben. Die Übernahme aus der Vorbereitung prüft vor dem Namensschritt, dass alle Monster gültige Werte und eine Bibliotheksreferenz haben.
- Globale Design-Tokens für Typografie, Abstände, Radien, Fokus und Button-Zustände liegen in `src/styles.scss` und sind auf beide Themes abgebildet. Aktionsbuttons verwenden die Varianten `.btn-primary`, `.btn-secondary`, `.btn-ghost`, `.btn-danger` oder `.btn-success`; `.btn-outline-secondary` bleibt ein Alias für bestehende Templates. Komponentenregeln sollen gemeinsame Button-Basics nicht überschreiben; lokale Größen oder Typografie sind nur bei begründetem Platz- oder Lesbarkeitsbedarf sinnvoll. Das gedrehte Zusatzfenster behält aus Lesbarkeitsgründen eine größere Schriftstufe.
- TypeScript und Angular-Templates sind strikt konfiguriert (`tsconfig.json`, `tsconfig.app.json`). Typen und Rückgabewerte explizit halten und Compiler-/Templatefehler beheben, nicht umgehen.
- Unit-Tests verwenden Vitest und Angular `TestBed`; die Testkonfiguration liegt in `angular.json` und `tsconfig.spec.json`. Fachliche Regeln direkt testen und Komponentenverhalten in den benachbarten `*.spec.ts` absichern.
- Node.js und npm sind erforderlich. Die unterstützten Node-Versionen stehen in `package.json` (`^22.22.3`, `^24.15.0` oder `>=26.0.0`); `npm ci` installiert die im Lockfile festgehaltenen Abhängigkeiten.

```bash
npm start
npm test -- --watch=false
npm run build
npm run lint
npm run prettier:check
```

Bei einer reinen Dokumentationsänderung sind Build und Anwendungstests nicht erforderlich. Markdown-Änderungen mit dem vorhandenen Prettier prüfen. Bei Verhaltensänderungen mindestens die passenden Tests aus der Tabelle ausführen; weitere Befehle und die Einstiegsschritte für Nutzer stehen in der [`README.md`](../README.md).

## Wartung dieses Leitfadens

Bei Änderungen an Architektur, Speicherformaten, fachlichen Regeln, Entwicklungsbefehlen oder Testkonventionen diesen Leitfaden zusammen mit dem Code aktualisieren. Vorhandene Implementierung und Tests haben Vorrang vor hier festgehaltenen Beschreibungen; relative Links und Dateinamen bei Umstrukturierungen mitprüfen.
