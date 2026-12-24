# Ideen für die Zukunft

💡 Hier sammeln wir Ideen, die wir später gemeinsam besprechen und umsetzen können.

## Ideensammlung

Für jede neue Idee können die folgenden Angaben ergänzt werden:

### Titel der Idee

- **Beschreibung:** Was soll entstehen oder verbessert werden?
- **Nutzen:** Welches Problem löst die Idee?
- **Offene Fragen:** Was müssen wir noch klären?
- **Status:** 💡 Idee

### Spielerfiguren ohne Trefferpunkte verwalten

- **Beschreibung:** Für Spielerfiguren entfallen Trefferpunkte vollständig. Schaden und Heilung verwalten die Spieler selbst. Während des Kampfes lässt sich der Zustand einer Spielerfigur manuell zwischen normal, sterbend, stabilisiert und tot umschalten. Sterbende und stabilisierte Figuren bleiben in der Zugreihenfolge; tote Figuren nicht. Tote Teilnehmer können in der Anwendung nicht wiederbelebt werden; für die Bibliothek gilt die unten beschriebene Importausnahme.
- **Bestätigung:** Das Setzen einer Spielerfigur auf «tot» wird in einem modalen Dialog mit hervorgehobenem Figurennamen bestätigt. Abbrechen oder Escape belässt den vorherigen Zustand.
- **Sichtbarkeit:** Tote Spielerfiguren bleiben bis zum Kampfende sichtbar. Das Zusatzfenster zeigt die Spielerzustände ebenfalls an; bereits teilnehmende Spielerfiguren sind in der Bibliotheksauswahl sichtbar, aber deaktiviert.
- **Zugwechsel:** Wird die aktuell aktive Spielerfigur auf «tot» gesetzt, ist automatisch die nächste Figur am Zug. Ist keine zugfähige Figur mehr übrig, endet der Kampf automatisch und die Kampfteilnehmer werden entfernt. Eine Meldung nennt den Namen der verstorbenen Spielerfigur, erklärt, weshalb der Kampf endet, und weist darauf hin, dass die Kampfteilnehmer entfernt wurden.
- **Bibliothek und Kampfende:** Verstorbene Spielerfiguren bleiben als tote, sichtbare und nicht auswählbare Einträge in der Bibliothek erhalten. Ihre Todesmarkierung kann ausser durch den Import nicht rückgängig gemacht werden; eine direkte Neuanlage mit demselben normalisierten Namen ist ebenfalls gesperrt. Beim normalen manuellen Kampfende werden tote Spielerfiguren aus der Vorbereitung entfernt und überlebende Spielerfiguren vorbereitet beibehalten, aber auf «normal» zurückgesetzt. Endet der Kampf automatisch mangels zugfähiger Figuren, werden alle Kampfteilnehmer sowie die gespeicherte Vorbereitung und Sitzung entfernt. Bleibt der Kampf wegen eines Speicherfehlers aktiv, wird ein erneuter Abschlussversuch angeboten.
- **Daten und Import:** Spielerfiguren haben keine Trefferpunkte. Alte vorbereitete Figuren und laufende Kämpfe ohne Spielerzustand starten unabhängig von früheren Spieler-Trefferpunkten als «normal»; Monster-Trefferpunkte bleiben unverändert. JSON-/YAML-Import und -Export erhalten die Lebensmarkierung `isAlive`. «Hinzufügen» behält bestehende Einträge; bei «Hinzufügen und überschreiben» und «Ersetzen» darf der importierte Stand eine lokale Todesmarkierung ersetzen, sodass ein älteres Backup den Bibliothekstod rückgängig machen kann. Bereits tote Teilnehmer werden durch den Import nicht wiederbelebt; importierte Todesmarkierungen gelten unmittelbar für vorbereitete und aktive Teilnehmer.
- **Altdaten:** Alte Monster- und Spielervorlagen werden einmalig in die gemeinsame Bibliothek übernommen; vorhandene Einträge haben bei gleichen normalisierten Namen Vorrang. Gültige alte Speicherstände werden nach erfolgreichem Speichern entfernt, sofern sie unverändert sind.
- **Nutzen:** Spielerfiguren lassen sich im Kampf verwalten, ohne ihre Trefferpunkte zusätzlich nachzuführen.
- **Offene Fragen:** Keine festgehalten.
- **Status:** ✅ Umgesetzt

### Kampfstart direkt nach Initiativeeingabe

- **Beschreibung:** In der Kampfvorbereitung soll «Kampf beginnen» unmittelbar nach Eingabe aller erforderlichen Initiativen aktiv werden, sofern kein Konflikt besteht. Das Initiativefeld muss dafür nicht erst verlassen werden.
- **Nutzen:** Der Kampf kann ohne zusätzlichen Fokuswechsel gestartet werden.
- **Offene Fragen:** Keine festgehalten.
- **Status:** ✅ Umgesetzt

### Geflüchtete Figuren

- **Beschreibung:** Sowohl Spielerfiguren als auch Monster können den Zustand «geflüchtet» erhalten. Solange sie geflüchtet sind, kommen sie in der Zugreihenfolge nicht mehr dran. Sie können jedoch wieder in den Kampf einsteigen.
- **Schaden und Heilung:** Geflüchtete Monster können weder Schaden erhalten noch geheilt werden; nach ihrer Rückkehr sind beide Aktionen wieder möglich.
- **Rückkehr:** Die Figur behält ihre ursprüngliche Position in der Zugreihenfolge. Kehrt sie zurück, bevor diese Position in der laufenden Runde erreicht ist, kommt sie dort in derselben Runde zum Zug; andernfalls in der nächsten Runde an derselben Position.
- **Zugwechsel:** Flieht die aktuell aktive Figur, ist automatisch die nächste zugfähige Figur am Zug.
- **Pause:** Ist durch Flucht keine zugfähige Figur mehr übrig, pausiert der Kampf, damit geflüchtete Figuren zurückkehren können. Sobald eine Figur zurückkehrt, wird der Kampf automatisch fortgesetzt und die zurückgekehrte Figur ist sofort am Zug. Die Rundenzahl bleibt dabei unverändert.
- **Nutzen:** Eine vorübergehende Flucht lässt sich im Kampf abbilden, ohne die Figur endgültig auszuschliessen.
- **Offene Fragen:** Keine festgehalten.
- **Status:** ✅ Umgesetzt

### Tags für Beschreibungen und Status

- **Beschreibung:** Zustände können als Tags angelegt und in Beschreibung oder Status ausgewählt werden. Neue Tags werden im Browser gespeichert; es werden keine Tags mitgeliefert. Eingesetzte Tags werden gezielt hervorgehoben, während weiterhin normaler Freitext möglich bleibt.
- **Verwaltung:** Tags können bearbeitet und gelöscht werden. Änderungen an einem Tag erscheinen überall dort, wo er bereits verwendet wird. Ein verwendeter Tag kann nicht gelöscht werden; eine Meldung zeigt alle Fundstellen gleichzeitig an.
- **Import und Export:** Tags werden beim Export mitgesichert und beim Import wiederhergestellt. Für Tags gelten ebenfalls die drei Importmodi «neue hinzufügen», «hinzufügen und überschreiben» und «ersetzen». Würden beim Ersetzen noch verwendete Tags fehlen, werden diese mit ihren bisherigen Eigenschaften erstellt, statt den Import abzulehnen. Nach dem Import werden die automatisch erstellten sowie die hinzugefügten, geänderten und entfernten Tags angezeigt. Bei geänderten Tags müssen der alte und der neue Wert nicht angezeigt werden.
- **Nutzen:** Wiederkehrende Zustände lassen sich einfach auswählen und erkennen.
- **Offene Fragen:** Keine festgehalten.
- **Status:** 💡 Idee

### Gedenken an verstorbene Spielerfiguren

- **Beschreibung:** Wenn während eines Kampfes eine Spielerfigur stirbt, erscheint am Ende des Kampfes ein lustiges, animiertes Easteregg, das um sie trauert. Es wird auch im Zusatzfenster angezeigt, selbst wenn dieses erst nach Kampfende geöffnet wird.
- **Animation:** Für jede verstorbene Spielerfigur erscheint ein Grabstein mit ihrem Namen. Danach steigen die jeweiligen Geister von ihren Gräbern auf, schweben davon und winken. Bei mehreren verstorbenen Spielerfiguren erscheinen zuerst alle Grabsteine nacheinander; anschliessend steigen die Geister nacheinander auf. Beide erscheinen jeweils in der Reihenfolge, in der die Figuren gestorben sind. Nach allen Geistern rollt ein Würfel mit einer Eins.
- **Schliessen:** Das Easteregg wird manuell geschlossen. Wird es im Haupt- oder Zusatzfenster geschlossen, verschwindet es auch im jeweils anderen Fenster. Wird das Zusatzfenster nach Kampfende erstmals geöffnet, erscheint das Easteregg dort auch dann, wenn es zuvor im Hauptfenster geschlossen wurde, solange der Kampf noch nicht manuell geschlossen wurde. Im Hauptfenster erscheint es dabei nicht erneut. Wird das Zusatzfenster erneut geöffnet, erscheint das Easteregg dort nicht mehr.
- **Nutzen:** Der Tod einer Spielerfigur erhält einen besonderen Abschied.
- **Offene Fragen:** Keine festgehalten.
- **Status:** 💡 Idee

### Tod von Monstern bestätigen

- **Beschreibung:** Verliert ein Monster so viele Trefferpunkte, dass es stirbt, muss sein Tod zuerst bestätigt werden. Wird die Bestätigung abgebrochen, wird der gesamte Schaden verworfen. Der Tod eines Monsters ist endgültig.
- **Bestätigung:** Auch das Setzen maximaler Monster-TP auf null wird in der Karte modal bestätigt; bei Abbruch bleiben die bisherigen Trefferpunkte erhalten.
- **Sichtbarkeit:** Tote Monster bleiben bis zum Kampfende sichtbar.
- **Zugwechsel:** Stirbt das aktuell aktive Monster, ist automatisch die nächste Figur am Zug.
- **Alle Monster tot:** Sind alle Monster tot, erscheint eine entsprechende Mitteilung; allein deswegen endet der Kampf nicht automatisch. Ist nach dem Tod des letzten Monsters keine zugfähige Figur mehr übrig, endet der Kampf automatisch und die Kampfteilnehmer werden entfernt. Eine gemeinsame Meldung informiert darüber, dass alle Monster tot sind, der Kampf mangels zugfähiger Figuren endet und die Kampfteilnehmer entfernt wurden. Die Meldung muss den Namen des zuletzt verstorbenen Monsters nicht nennen.
- **Nutzen:** Ein endgültiger Tod wird nicht versehentlich ausgelöst.
- **Offene Fragen:** Keine festgehalten.
- **Status:** ✅ Umgesetzt

### Vorlagen für zukünftige Kämpfe

- **Beschreibung:** Vorlagen haben einen klaren Namen, der unabhängig von Gross- und Kleinschreibung eindeutig sein muss, und können bearbeitet werden. Sie sollen ausschliesslich Monster enthalten und deren allfällige Beschreibungen und Stati speichern. Mehrere Exemplare desselben Monsters sind möglich; jedes Exemplar kann eigene Beschreibungen und Stati haben. Spielerfiguren sind nicht Teil der Vorlagen. Beim Laden einer Vorlage werden vorhandene Kampfteilnehmer ersetzt. Vor dem Ersetzen wird angezeigt, was sich ändert, und eine Bestätigung verlangt. Gespeicherte Monster übernehmen ihre hinterlegten maximalen Trefferpunkte; die Initiative wird erst vor dem Kampf festgelegt. Änderungen während eines Kampfes lassen die Vorlage unverändert.
- **Monster:** Eine Kampfvorlage muss mindestens ein Monster enthalten, um gespeichert werden zu können. Der Import wird abgelehnt, wenn eine enthaltene Kampfvorlage kein Monster enthält.
- **Vorlagenname:** Leerzeichen am Anfang und Ende werden vor dem Speichern sowie beim Import entfernt. Namen, die danach leer sind, werden abgelehnt. Bei ungültigen Kampfvorlagen ohne Namen nennt die Fehlermeldung ihre Zeilennummern in der Importdatei; Spaltennummern sind auch bei mehreren Vorlagen in derselben Zeile nicht erforderlich. Enthält eine Importdatei mehrere Kampfvorlagen mit demselben Namen, wird der Import unabhängig vom Importmodus abgelehnt; beim Namensvergleich wird die Gross- und Kleinschreibung ignoriert. Die Fehlermeldung nennt die betroffenen Namen.
- **Laden:** Während eines laufenden Kampfes können keine Kampfvorlagen geladen werden.
- **Löschen:** Kampfvorlagen können nach einer Bestätigung gelöscht werden.
- **Import- und Exportsperre:** Während eines laufenden Kampfes sind Import und Export gesperrt. Der Grund für die Sperre muss in der Oberfläche nicht angezeigt werden.
- **Import und Export:** Kampfvorlagen können sowohl im JSON- als auch im YAML-Format exportiert und importiert werden. Die drei bestehenden Importmodi gelten auch für namensgleiche Kampfvorlagen: «neue hinzufügen» behält bestehende Vorlagen, «hinzufügen und überschreiben» ersetzt namensgleiche Vorlagen und «ersetzen» ersetzt die vorhandenen Vorlagen durch die importierten. Bei jedem abgelehnten Import bleiben alle vorhandenen Daten unverändert. Die Fehlermeldung erläutert alle Gründe gleichzeitig und nennt gegebenenfalls fehlende Monster sowie die betroffenen Kampfvorlagen.
- **Nutzen:** Zukünftige Kämpfe lassen sich vorbereiten, ohne die Initiative bereits festlegen zu müssen; gespeicherte maximale Trefferpunkte können übernommen werden.
- **Offene Fragen:** Keine festgehalten.
- **Status:** 💡 Idee

### Bibliothek direkt bearbeiten

- **Namen:** Namen von Monstern und Spielerfiguren können in der Bibliothek nicht bearbeitet werden.
- **Beschreibung:** Monster und Spielerfiguren sollen direkt in der Bibliothek der Anwendung bearbeitet werden können, statt sie zuerst als YAML zu exportieren, zu bearbeiten und wieder zu importieren. Während eines Kampfes kann die Bibliothek nicht bearbeitet werden; während der Bibliotheksbearbeitung kann kein Kampf stattfinden. Änderungen an Bibliothekseinträgen wirken sich auch auf bereits vorbereitete Kampfteilnehmer aus. Vor dem Speichern werden die Änderungen an vorbereiteten Kampfteilnehmern jeweils mit dem alten und dem neuen Wert angezeigt und eine Bestätigung verlangt, auch wenn nur vorbereitete Kampfteilnehmer betroffen sind. Wird die Bestätigung abgebrochen, wird auch die Änderung am Bibliothekseintrag verworfen. Individuelle Anpassungen an diesen Teilnehmern bleiben dabei erhalten. Änderungen an Bibliothekseinträgen aktualisieren auch bereits gespeicherte Kampfvorlagen. Vor der Aktualisierung von Kampfvorlagen durch Änderungen an Bibliotheksmonstern wird eine Bestätigung verlangt und angezeigt, welche Vorlagen betroffen sind und welche konkreten Änderungen pro Kampfvorlage vorgenommen werden. Für jede Änderung werden der alte und der neue Wert angezeigt. Sind sowohl vorbereitete Kampfteilnehmer als auch Kampfvorlagen betroffen, werden ihre Änderungen gemeinsam bestätigt. Wird die Bestätigung abgebrochen, wird auch die Änderung am Bibliotheksmonster verworfen. Individuelle Anpassungen an Monstern in diesen Vorlagen bleiben dabei erhalten. Wenn dies geschieht, wird mitgeteilt, welche Kampfvorlagen aktualisiert wurden.
- **Löschen:** Wird eine Spielerfigur aus der Bibliothek gelöscht, werden auch ihre zugehörigen vorbereiteten Kampfteilnehmer entfernt. Vor dem Löschen wird angezeigt, welche vorbereiteten Spielerfiguren entfernt werden; eine zusätzliche Bestätigung ist nicht erforderlich. Wird ein Monster aus der Bibliothek gelöscht, werden auch seine zugehörigen vorbereiteten Kampfteilnehmer entfernt. Vor dem Löschen wird angezeigt, welche vorbereiteten Monster entfernt werden; eine zusätzliche Bestätigung ist nicht erforderlich. Ein Monster kann nicht aus der Bibliothek gelöscht werden, solange es in einer Kampfvorlage vorkommt. Die betroffenen Kampfvorlagen werden namentlich mitgeteilt. Beim Import, der Bibliothek und Kampfvorlagen vollständig ersetzt, gilt diese Sperre nicht; der Export soll zusammengehörige Daten enthalten. Ein Import wird abgelehnt, wenn eine Kampfvorlage auf ein fehlendes Monster verweist.
- **Bestätigung:** Sind weder vorbereitete Kampfteilnehmer noch Kampfvorlagen von einer Änderung am Bibliothekseintrag betroffen, ist keine Bestätigung erforderlich. Änderungen an Bibliothekseinträgen durch einen Import aktualisieren ebenfalls vorbereitete Kampfteilnehmer und Kampfvorlagen. Dafür ist keine Bestätigung mit Änderungsvorschau erforderlich. Nach dem Import wird angezeigt, welche vorbereiteten Kampfteilnehmer und Kampfvorlagen aktualisiert wurden; für jede Änderung werden der alte und der neue Wert angezeigt. Auch neu hinzugefügte, entfernte und aktualisierte Bibliothekseinträge sowie neu hinzugefügte und entfernte Kampfvorlagen werden nach dem Import angezeigt. Für Änderungen an aktualisierten Bibliothekseinträgen werden ebenfalls der alte und der neue Wert angezeigt.
- **Import im Modus «ersetzen»:** Werden Bibliothekseinträge beim Import entfernt, werden auch die zugehörigen vorbereiteten Kampfteilnehmer entfernt. Nach dem Import wird angezeigt, welche Teilnehmer entfernt wurden. Bei einem abgelehnten Import bleiben alle Daten unverändert.
- **Nutzen:** Bibliothekseinträge lassen sich einfacher und schneller ändern.
- **Umsetzungsstand:** Direkte Bearbeitung, gemeinsame Speicherung und Aktualisierung beziehungsweise Entfernung vorbereiteter Teilnehmer sind umgesetzt. Die Integration gespeicherter Kampfvorlagen ist ausdrücklich noch offen und wird mit der Vorlagenfunktion umgesetzt.
- **Offene Fragen:** Wie die Bibliotheksänderungen auf gespeicherte Kampfvorlagen übertragen und gemeinsam bestätigt werden.
- **Status:** 🟡 Teilweise umgesetzt

### Exportumfang auswählen

- **Beschreibung:** Beim Export soll ausgewählt werden können, ob nur Spielerfiguren, nur Monster, Monster und Kampfvorlagen oder alles exportiert werden. Beim Import einer Teildatei bleiben nicht enthaltene Daten unverändert. Für die enthaltenen Daten stehen weiterhin die Importmodi «neue hinzufügen», «hinzufügen und überschreiben» und «ersetzen» zur Auswahl. Ein Teilimport im Modus «ersetzen» wird abgelehnt, wenn dadurch Monster fehlen würden, die bestehende Kampfvorlagen benötigen. Die Fehlermeldung erläutert den Grund und nennt die fehlenden Monster sowie die betroffenen Kampfvorlagen.
- **Nutzen:** Es werden nur die benötigten Daten exportiert.
- **Offene Fragen:** Keine festgehalten.
- **Status:** 💡 Idee

### IndexedDB als Browserspeicher prüfen

- **Beschreibung:** IndexedDB als mögliche Alternative zu `localStorage` für die ausschliessliche Speicherung von Daten im Browser prüfen, beispielsweise für Bibliothek, Kampfvorlagen und Tags.
- **Nutzen:** Grössere strukturierte Datenmengen, gezielte Abfragen und Transaktionen für zusammengehörige Änderungen wären möglich, ohne einen Server zu benötigen.
- **Aufwand und Grenzen:** Die Zugriffe sind asynchron; die bestehende Speicherung und die Übernahme vorhandener Daten müssten angepasst werden. Browserdaten können weiterhin gelöscht werden; Export und Backups bleiben wichtig. Eine automatische Synchronisierung zwischen Geräten erfolgt nicht.
- **Offene Fragen:** Ob und wann sich eine Umstellung lohnt und wie vorhandene Daten übernommen werden sollen.
- **Status:** 💡 Idee

### Demo-Daten erstellen

- **Beschreibung:** Ein Button in der Bibliothek erstellt feste Demo-Daten. Dabei kann ausgewählt werden, ob nur die Bibliothek befüllt, zusätzlich ein Kampf vorbereitet oder ein laufender Kampf mit unterschiedlichen Zuständen, Flucht und Monster-TP erstellt wird. Für eine Vorbereitung oder einen laufenden Kampf muss die aktuelle Aufstellung leer sein.
- **Import und Kennzeichnung:** Demo-Daten können unabhängig vom Inhalt der Bibliothek hinzugefügt werden, ohne bestehende Daten zu überschreiben. Existiert ein Demo-Name bereits, wird die betreffende Figur nicht erneut importiert. Das Reagenzglas-Emoji 🧪 im Namen kennzeichnet jeden Demo-Eintrag, damit er leichter wieder gelöscht werden kann. Bearbeitete Demo-Einträge bleiben Demo-Daten; verstorbene oder gesperrte Spielerfiguren werden nicht wiederbelebt.
- **Nutzen:** Die Anwendung und ihre Funktionen lassen sich schnell anhand von Beispieldaten kennenlernen und ausprobieren.
- **Offene Fragen:** Keine festgehalten.
- **Status:** ✅ Umgesetzt

### Oberfläche mit Tastaturkürzeln bedienen

- **Beschreibung:** Die gesamte Oberfläche soll mit Tastaturkürzeln bedienbar sein.
- **Anpassbarkeit:** Individuell anpassbare Tastaturkürzel sind möglicherweise für eine spätere Version vorgesehen.
- **Nutzen:** Die Anwendung lässt sich ohne Maus und schneller bedienen.
- **Offene Fragen:** Welche Tastaturkürzel sollen für die einzelnen Funktionen gelten?
- **Status:** 💡 Idee

### Dialoge mit Tastatur sicher bedienen

- **Beschreibung:** Den Demo-Daten-Dialog in `src/app/deck/library-transfer/library-transfer.component.html` und die dortigen Import- und Exportdialoge sowie die Löschbestätigung in `src/app/deck/card/card.component.html` auf Anfangsfokus, Fokusbegrenzung, Escape und Fokusrückgabe prüfen und bei Bedarf verbessern. Ein natives `<dialog>` ist eine mögliche gemeinsame Grundlage; vorhandene native Dialoge müssen nicht durch Bootstrap-Dialoge ersetzt werden.
- **Bisherige Prüfung:** Beim Demo-Daten-Dialog blieb der Fokus zunächst hinter dem Dialog; Escape schloss ihn weder dort noch nach dem Wechsel in den Dialog. Die übrigen genannten Dialoge wurden nicht vollständig praktisch geprüft.
- **Nutzen:** Dialoge lassen sich ohne Maus zuverlässig und ohne versehentliche Bedienung des Hintergrunds nutzen.
- **Aufwand und Risiken:** Mittel; verschachtelte Dialoge, Scrollverhalten, Benachrichtigungen und bestehende Bestätigungs- und Importregeln müssen erhalten bleiben. Tastatur- und Fokustests ergänzen und mit Screenreader prüfen.
- **Offene Fragen:** Welche Dialoge profitieren tatsächlich von einer gemeinsamen nativen Umsetzung und welches Element erhält jeweils den Anfangsfokus?
- **Status:** 💡 Idee

### Suchauswahlen mit Tastatur zugänglich machen

- **Beschreibung:** Bibliotheks- und Vorlagenauswahl in `src/app/deck/library-picker/` und `src/app/deck/encounter-template-picker/` auf ein passendes zugängliches Interaktionsmuster umstellen. Die bisherige `listbox` enthält auch Suche beziehungsweise weitere Bedienelemente; Rollen, Pfeiltastenbedienung und Fokusführung sollen zum gewählten Muster passen. Orientierung bietet das [W3C-Listbox-Muster](https://www.w3.org/WAI/ARIA/apg/patterns/listbox/).
- **Bisherige Prüfung:** Bei der Teilnehmerauswahl führte Tab zunächst auf eine unsichtbare Schliessen-Fläche; Escape schloss die Auswahl dort und im Suchfeld nicht. Die Vorlagenauswahl und Auswahlen mit gespeicherten Einträgen sind praktisch noch zu prüfen.
- **Nutzen:** Suche und Auswahl werden nachvollziehbar und mit Tastatur sowie unterstützenden Technologien nutzbar.
- **Aufwand und Risiken:** Mittel; Suche, Sortierung, Auswahl, deaktivierte Einträge und Bestätigungen müssen erhalten bleiben. Gemeinsame SCSS-Bausteine oder Bootstrap-Menüklassen können die Gestaltung vereinfachen; die Angular-Steuerung und die zugängliche Interaktion bleiben Aufgabe der Anwendung. Tastatur- und Screenreader-Tests ergänzen.
- **Offene Fragen:** Welches Muster passt zu Suche und zusätzlichen Schaltflächen, und wie soll der Fokus beim Öffnen, Auswählen und Schliessen gesetzt werden?
- **Status:** 💡 Idee

### Kampfzug-Tastenkürzel bei offenen Dialogen schützen

- **Beschreibung:** In `src/app/deck/combat-controls/combat-controls.component.ts` prüfen, ob die Leertasten-Sperre auch geöffnete native Dialoge zuverlässig erkennt. Der bisherige Selektor berücksichtigt explizite `role="dialog"`-Elemente und Listboxen, aber nicht unbedingt native `<dialog>`-Elemente.
- **Nutzen:** Ein Kampfzug wird nicht unbeabsichtigt während der Bedienung eines Dialogs ausgelöst.
- **Aufwand und Risiken:** Eher gering; automatisierte Tests sollen offene native und andere Dialoge sowie die normale Leertastenbedienung abdecken, ohne bestehende Kampfregeln zu verändern.
- **Offene Fragen:** Unter welchen Fokusbedingungen ist das aus der Codeprüfung abgeleitete Risiko praktisch reproduzierbar?
- **Status:** 💡 Idee

### Bootstrap-Farbmodus mit Anwendungsthemes abstimmen

- **Beschreibung:** Die Theme-Steuerung in `src/app/shared/theme.service.ts` und die Tokens in `src/styles.scss` mit dem [Bootstrap-Farbmodus](https://getbootstrap.com/docs/5.3/customize/color-modes/) abstimmen. Die Anwendung verwendet `data-theme`, Bootstrap dagegen `data-bs-theme`; vor einer stärkeren Nutzung von Bootstrap-Komponenten beide Attribute synchronisieren oder Bootstrap-Variablen gezielt an die Anwendungsthemes koppeln.
- **Nutzen:** Neue Bootstrap-Elemente übernehmen Hell- und Dunkelmodus konsistenter.
- **Aufwand und Risiken:** Gering bis mittel; Standardfarben, native Eingabefelder und Kontraste können sich ändern. Beide Themes und schmale sowie breite Ansichten visuell prüfen; ein aktueller Darstellungsfehler ist nicht belegt.
- **Offene Fragen:** Welche Kopplung erhält das bestehende Produktdesign am besten?
- **Status:** 💡 Idee

### Formular- und Button-Stile mit Bootstrap-CSS vereinfachen

- **Beschreibung:** Für einen repräsentativen Formularbereich Bootstrap-Klassen wie `.form-control` und `.form-select` erproben und an die bestehenden Tokens anpassen. Die Buttonvarianten in `src/styles.scss` auf eine Vereinfachung über Bootstrap-Variablen wie `--bs-btn-*` prüfen; den derzeit gleich gestalteten Alias `.btn-outline-secondary` nach Bereinigung seiner Verwendungen gegebenenfalls durch `.btn-secondary` ersetzen.
- **Nutzen:** Weniger parallele Basisregeln und einheitlichere Formular- und Buttonzustände.
- **Aufwand und Risiken:** Mittel für Formulare und Buttonvariablen, gering für den Alias; CSS-Spezifität, Abmessungen sowie Fokus-, Hover-, Disabled- und Kontrastzustände können sich ändern. Beide Themes und unterschiedliche Bildschirmbreiten prüfen.
- **Offene Fragen:** Welche projektspezifischen Varianten und lokalen Regeln sind für Gestaltung und Verhalten weiterhin erforderlich?
- **Status:** 💡 Idee

### Mehrere Bibliothekseinträge löschen

- **Beschreibung:** Unter «Bibliothek bearbeiten» können mehrere Einträge ausgewählt und gemeinsam gelöscht werden. Spielerfiguren und Monster können gleichzeitig ausgewählt werden.
- **Auswahl:** Tastaturbedienbare Checkboxen stehen neben jedem Eintrag. Ein Zähler zeigt die Anzahl ausgewählter Einträge; daneben befindet sich «Auswahl löschen». «Alle auswählen» und das Aufheben der Auswahl erleichtern die Bedienung.
- **Löschen:** Vor dem Löschen werden betroffene vorbereitete Teilnehmer angezeigt. Monster, die in Kampfvorlagen vorkommen, bleiben gegen Löschen gesperrt.
- **Nutzen:** Mehrere nicht mehr benötigte Einträge lassen sich schneller entfernen.
- **Offene Fragen:** Keine festgehalten.
- **Status:** 💡 Idee

### Mehrsprachige Oberfläche

- **Beschreibung:** Die Anwendung soll zunächst Deutsch und Englisch unterstützen.
- **Sprachauswahl:** Standardmässig richtet sich die Sprache nach dem Browser; sie kann bei Bedarf manuell geändert werden.
- **Dokumentation:** Mit der englischen Oberfläche soll eine englische README mit Sprachlinks bereitgestellt werden. Für jede weitere unterstützte Sprache soll ebenfalls eine README entstehen; alle Sprachversionen bleiben inhaltlich synchron.
- **Nutzen:** Die Anwendung wird für deutsch- und englischsprachige Spielrunden zugänglich.
- **Offene Fragen:** Keine festgehalten.
- **Status:** 💡 Idee
