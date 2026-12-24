# UX/UI-Audit – Bestandsaufnahme

**Stand:** 23. Dezember 2026  
**Ergebnis:** Codebasierte Bestandsaufnahme abgeschlossen; visuelle Browserprüfung offen.

## Umfang und Aussagekraft

Untersucht wurden `src/styles.scss`, `src/app/deck/` einschließlich Templates und SCSS, `src/app/shared/theme-toggle/` sowie die zugehörigen Komponenten-Tests. Die Zustandsmatrix verbindet bedingte Template-Zweige und Komponentenlogik mit den vorhandenen Testfällen. Die wichtigsten Hinweise zu Schrift, Buttons und Labels sind an konkrete Fundstellen gebunden.

Die Umgebung meldet Node `v26.15.0` (unterstützt durch das Projekt), aber kein Browser-Binary im `PATH`. Deshalb wurde die laufende Anwendung **nicht** in einem isolierten Browserprofil geöffnet. Es wurden weder Screenshots noch visuelle Messungen von Fokusdarstellung, Kontrast, Überläufen oder tatsächlicher Bedienbarkeit erstellt. Die folgenden Befunde trennen daher bestätigte Codebeobachtungen von noch zu prüfenden visuellen Risiken; sie behaupten keine abgeschlossene Browserprüfung.

## Zustandsmatrix

| Oberfläche                     | Relevante Zustände und Übergänge                                                                                                                                                                                                                                                               | Fundstellen / Testbasis                                                                                                                                                     |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kampfvorbereitung              | Leere Aufstellung; Spieler und Monster getrennt; Teilnehmerformular für Monster oder Spielerfigur; unvollständige Pflichtfelder; Bibliotheksauswahl; Duplikat- und Todesnamensperren; Start nur bei gültiger Initiative und erforderlichen Werten                                              | `deck.component.html`, `deck.component.ts`, `add-participant.component.html`, `add-participant.component.ts`; `deck.component.spec.ts`, `add-participant.component.spec.ts` |
| Kampfsteuerung                 | Kampfstart, laufender Kampf, Runde/aktiver Zug, keine zugberechtigten Teilnehmenden, Kampfende und pausierter Status; Leertaste wechselt den Zug nur außerhalb von Formularen, Buttons, Links und Dialog-/Listenfeldern                                                                        | `combat-controls.component.html`, `combat-controls.component.ts`; `combat-controls.component.spec.ts`                                                                       |
| Teilnehmerkarten               | Vorbereitungs- und Kampfkarten; Spieler ohne TP-Eingabe; Monster-TP; Initiative-/GE-Modifikator-Editor samt Gleichstandskonflikt; Notizen; aktiv, geflüchtet, besiegt, sterbend oder tot; Schaden/Heilung und deaktivierte Aktionen; Bestätigung für Spielerentfernung und tödliche Änderungen | `card.component.html`, `card.component.ts`; `card.component.spec.ts`                                                                                                        |
| Platzierung im laufenden Kampf | Nach Initiative oder direkt nach einer Figur; bei Initiative-Gleichstand zusätzliche GE-Modifikatoren; fehlende oder ungültige Werte; Bibliothekseintrag während des Kampfes auswählen                                                                                                         | `add-participant.component.html`, `add-participant.component.ts`; `add-participant.component.spec.ts`                                                                       |
| Bibliotheksauswahl             | Geschlossen/offen; Suche und Sortierung nach Name/TP; leere Trefferlisten; tote oder bereits teilnehmende Spielerfiguren deaktiviert; Auswahl eines gespeicherten Monsters/einer Spielerfigur                                                                                                  | `library-picker.component.html`, `library-picker.component.ts`; `library-picker.component.spec.ts`                                                                          |
| Bibliothekseditor              | Monster-TP bearbeiten; Änderung oder Löschung mit betroffenen Aufstellungsänderungen bestätigen/abbrechen; veralteter Plan, Speicherfehler und sonstige Ablehnungsgründe; Erfolgsrückmeldung                                                                                                   | `library-editor.component.html`, `library-editor.component.ts`; `library-editor.component.spec.ts`                                                                          |
| Import, Export und Demo        | Bibliotheksbereich auf-/zuklappen; YAML/JSON-Export; Import mit Hinzufügen, Überschreiben oder Ersetzen; Importfehler und Änderungsbericht; Demo-Bibliothek, Demo-Vorbereitung oder Demo-Kampf sowie gesperrte/fehlgeschlagene Erzeugung                                                       | `library-transfer.component.html`, `library-transfer.component.ts`; `library-transfer.component.spec.ts`                                                                    |
| Bestätigungen und Hinweise     | Destruktive Bestätigung; Speicherwarnung; automatische Kampfende-Wiederholung; Sieghinweis; alle Monster besiegt                                                                                                                                                                               | `confirmation-dialog.component.html`, `card.component.html`, `deck.component.html`; `deck.component.spec.ts`, `card.component.spec.ts`                                      |
| Zusatzfenster                  | Vorbereitungs- und Kampfansicht, aktiver Zug, Spielerzustände und Flucht; Rotation 0°/90°/180°/270°; Synchronisierung mit anderem Fenster über Storage-Änderungen                                                                                                                              | `display-view.component.html`, `display-view.component.ts`, `src/styles.scss`; `display-view.component.spec.ts`                                                             |
| Theme                          | Hell/Dunkel umschalten; Status (`aria-pressed`); Synchronisierung externer Themeänderungen                                                                                                                                                                                                     | `src/app/shared/theme-toggle/theme-toggle.component.html`, `theme-toggle.component.ts`; `theme-toggle.component.spec.ts`                                                    |

Diese Matrix beschreibt aus dem Code erreichbare oder bedingt erreichbare Zustände. Sie bestätigt nicht, dass alle Zustände visuell im Browser dargestellt und geprüft wurden.

## Priorisierte Befunde

### P1 – Wesentliche Eingaben dauerhaft sichtbar beschriften

- Das Hinzufügen-Formular zeigt Name und maximale Monster-TP als Platzhalter. Beide Felder haben zwar programmatische `aria-label`s, aber keinen dauerhaft sichtbaren Textlabel (`add-participant.component.html:116–138`).
- Die Schaden-/Heilmenge ist nur über den Platzhalter „TP-Betrag“ beschrieben; am Eingabefeld ist weder ein `<label>` noch ein explizites `aria-label` vorhanden (`card.component.html:174–195`).
- Die Bibliothekssuche ist mit `aria-label` benannt, hat aber kein sichtbares Label (`library-picker.component.html:19–26`). Die Import-Textarea verwendet ebenfalls nur einen Platzhalter; die umgebende Dialogüberschrift beschreibt das Feld nicht programmatisch (`library-transfer.component.html:135–149`).
- Status-/Notizfelder und die meisten Platzierungs- sowie Editorfelder sind dagegen in `<label>`-Elemente eingeschlossen und bilden ein brauchbares bestehendes Muster.
- **Empfehlung:** Für Eingaben, deren Funktion auch nach der Eingabe erkennbar bleiben muss, sichtbare und zugeordnete Beschriftungen verwenden. Platzhalter nur für Beispiele nutzen; Fehlermeldungen mit den Feldern verknüpfen und ihre Darstellung anschließend im Browser prüfen.

### P2 – Typografie besitzt noch keine durchgängige semantische Skala

- Die gemeinsame Deck-Stylesheet definiert einzelne Werte für Überschriften, Rollen und Hinweise (`_deck-shared.scss:1–37`), während Karten, Formulare, Statusfelder und das Zusatzfenster weitere lokale Größen festlegen (`card.component.scss:35–38, 82–100`, `add-participant.component.scss:36–68`, `display-view.component.scss:7–16`).
- Globale `!important`-Überschreibungen setzen Feldlabels und Teilnehmerkartenfelder erneut um (`src/styles.scss:401–419`). Dadurch ist die wirksame Hierarchie nicht an einer zentralen semantischen Skala ablesbar.
- **Empfehlung:** Bei der späteren Konzeptumsetzung wenige benannte Schriftstufen einführen und begründete Sonderfälle für die gut lesbare Zusatzansicht bewusst erhalten.

### P2 – Buttonvarianten und Größen sind nur teilweise vereinheitlicht

- Ein gemeinsamer Basissatz existiert (`.btn`, `.btn-primary`, `.btn-outline-secondary`, `.btn-danger` in `_deck-shared.scss:45–75`). Daneben definieren Komponenten eigene Buttonbehandlungen und Größen, etwa die Kartenheilung (`card.component.scss:120–123`), den Initiative-Editor (`src/styles.scss:277–326`), Bibliotheksaktionen (`src/styles.scss:422–443`) und Bestätigungsbuttons (`confirmation-dialog.component.scss:31–50`).
- Das gemeinsame Schema enthält keine explizite Ghost-Variante. Fokus-/Hover- und Disabled-Regeln sind auf globale, gemeinsame und lokale Styles verteilt. Der Auswahlmenü-Fokus setzt `outline: none` (`add-participant.component.scss:144–149`) und überschreibt damit die globale Fokusregel (`src/styles.scss:676–682`).
- **Empfehlung:** Primary, Secondary, Ghost und destruktive Warnvariante als nachvollziehbare gemeinsame Zustände definieren; sichtbaren Tastaturfokus für jedes Menü und jeden Dialog erhalten.

### P2 – Globale Formularregeln und Einzelkorrekturen konkurrieren

- `input`, `textarea` und `select` erhalten zunächst globale Farben, Rand und Radius (`src/styles.scss:661–674`); `input` und `select` werden später nochmals mit Padding und Breite deklariert (`src/styles.scss:696–711`).
- Die Bibliotheksaktionen werden zuerst als Flexzeile gestaltet und später global mit `display: block !important` überschrieben (`src/styles.scss:422–428, 623–629`). Für Kartenfelder greifen zusätzlich mehrere `!important`-Regeln (`src/styles.scss:405–419`).
- **Empfehlung:** Kaskade bereinigen und gemeinsame Feld-/Abstandstokens vor Komponentenabweichungen festlegen; die resultierende Darstellung für beide Themes und mobile Breiten visuell gegenprüfen.

### P3 – Responsive und thematische Sonderfälle brauchen Browserverifikation

- Vorbereitungskarten beginnen bei `350px` Mindestbreite; das Formular nutzt ein mehrspaltiges Raster, das erst unter `700px` wechselt (`deck.component.scss:112–115, 157–183`, `add-participant.component.scss:18–25, 161–169`). Kampfkarten und Zusatzfenster haben getrennte Raster und Rotation (`card.component.scss:124–168, 284–310`, `src/styles.scss:113–138`).
- Die Heilvariante verwendet eine feste grüne Farbe (`card.component.scss:120–123`), während andere Zustände Themevariablen nutzen. Aus dem Quelltext allein lassen sich Kontrast und Eignung in beiden Themes nicht bestätigen.
- **Empfehlung:** Bei der Browserprüfung schmale und breite Fenster, lange Namen, Fehlermeldungen, Karten ohne TP, beide Themes und gedrehte Zusatzansicht auf Überläufe, Lesbarkeit und Kontrast prüfen. Ein konkreter Überlauf oder Kontrastfehler wurde in diesem Audit nicht visuell festgestellt.

## Reproduzierbarer Browser-Prüfablauf

Die folgenden Schritte sind für die noch ausstehende Prüfung vorbereitet. Sie wurden in dieser Umgebung **nicht ausgeführt**.

1. `npm start` starten und die App in einem eigens dafür angelegten Browserprofil öffnen. Kein vorhandenes Profil und keinen bestehenden Anwendungsspeicher verwenden.
2. Aufstellungsansicht zunächst leer und anschließend mit den Demo-Daten für Vorbereitung öffnen. Bei Desktopbreite und schmaler mobiler Breite beide Themes durchgehen; auf Typohierarchie, Gruppen, Kartenraster, Feldlabels und Bedienflächen achten.
3. Im isolierten Profil Demo-Kampf laden und aktiven Zug, pausierten Zustand, Spieler-/Monsterkarten, Flucht, Zustandsauswahl, Initiativeeditor, Tie-Konflikt sowie deaktivierte Aktionen durchgehen. Tastaturfokus mit Tab/Shift+Tab verfolgen und Leertaste auch bei fokussiertem Eingabefeld testen.
4. Bibliotheksauswahl mit Suche, Sortierung, leeren Treffern und deaktivierten Spielerfiguren prüfen; Bibliothekseditor mit Bearbeitung/Abbruch und angezeigter Änderungsbestätigung prüfen.
5. Export und Importfehler sowie einen erfolgreichen Importbericht im isolierten Profil prüfen; Bestätigungsdialoge, Speicherwarnung und Demo-Fehlerzustände nur mit geeigneten isolierten Szenarien auslösen.
6. Zusatzfenster öffnen, beide Themes und alle Rotationen prüfen; auf schmaler und breiter Fenstergröße, lange Namen, Lesbarkeit, Fokus, Dialogüberläufe und semantische Labels achten.

## Noch offene Prüfung

- **Blockiert:** echte Browserdarstellung mit isoliertem Profil; im verfügbaren `PATH` ist kein Browser-Binary vorhanden.
- Auch `ux-preview/index.html` wurde nicht in einem echten Browser geöffnet. Die Node-/JSDOM-Tests prüfen Interaktionszustände, aber kein CSS-Layout; responsive Darstellung, Themekontrast, Fokusbilder und Überläufe der drei Vorschauen sind daher weiterhin visuell zu prüfen.
- Der erste Direktaufruf der Vorschau zeigte im Nutzerbrowser wirkungslose Tabs. `ux-preview/app.js` initialisiert die Interaktionen jetzt beim Scriptstart; 8 Node-Tests bestätigen diesen Codepfad, aber die tatsächliche Tabnavigation muss nach Neuladen im Browser noch bestätigt werden.
- Kontrastwerte, sichtbarer Tastaturfokus, tatsächliche Klickziele, Umbruch/Überlauf und mobile Touch-Bedienbarkeit sind nicht gemessen.
- Vor einer Designentscheidung die obigen Prüfschritte mit einem verfügbaren Browserprofil ausführen und Beobachtungen ergänzen. Die isolierten Entwurfsvorschauen sollen keine echten Services oder Browser-Speicher verwenden.
