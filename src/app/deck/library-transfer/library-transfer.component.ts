import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import {
  LucideChevronDown,
  LucideDownload,
  LucideUpload,
  LucideX,
} from '@lucide/angular';
import {
  CharacterService,
  LibraryFormat,
  LibraryImportMode,
} from '../../shared/character.service';
import { DemoDataMode } from '../../shared/demo-data';
import {
  Change,
  LibraryChangeReport,
  LibraryEntryRef,
} from '../../shared/library-change.service';
import { EncounterTemplate } from '../../model/character.model';
import { NotificationService } from '../../shared/notification.service';

@Component({
  selector: 'app-library-transfer',
  imports: [
    FormField,
    LucideChevronDown,
    LucideDownload,
    LucideUpload,
    LucideX,
  ],
  templateUrl: './library-transfer.component.html',
  styleUrl: './library-transfer.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LibraryTransferComponent {
  protected readonly characterService = inject(CharacterService);
  private readonly notification = inject(NotificationService);
  readonly onFight = input.required<boolean>();
  protected expanded = signal(false);
  protected importOpen = signal(false);
  protected exportOpen = signal(false);
  protected reportOpen = signal(false);
  protected demoOpen = signal(false);
  protected importJson = signal('');
  protected readonly importForm = form(this.importJson);
  protected readonly importReport = this.characterService.latestImportReport;
  protected exportFormat = signal<LibraryFormat>('yaml');
  protected importError = signal<string | null>(null);
  protected demoNotice = signal<string | null>(null);

  protected toggle() {
    this.expanded.update((expanded) => !expanded);
  }

  protected transferLocked(): boolean {
    return this.onFight() || this.characterService.isCombatActive();
  }

  protected exportLibrary() {
    if (this.transferLocked()) return;
    this.importJson.set(
      this.characterService.exportLibrary(this.exportFormat()),
    );
    this.exportOpen.set(true);
  }

  protected setExportFormat(format: LibraryFormat) {
    if (this.transferLocked()) return;
    this.exportFormat.set(format);
    if (this.exportOpen())
      this.importJson.set(this.characterService.exportLibrary(format));
  }

  protected openImport() {
    if (this.transferLocked()) return;
    this.importJson.set('');
    this.importError.set(null);
    this.importOpen.set(true);
  }

  protected openDemoDialog(): void {
    this.demoNotice.set(null);
    this.demoOpen.set(true);
  }

  protected createDemoData(mode: DemoDataMode): void {
    const result = this.characterService.createDemoData(mode);
    if (!result.ok) {
      switch (result.reason) {
        case 'combat-active':
          this.demoNotice.set(
            'Während eines laufenden Kampfes sind Demo-Daten gesperrt.',
          );
          break;
        case 'library-editing':
          this.demoNotice.set(
            'Schliesse zuerst die Bibliotheksbearbeitung ab.',
          );
          break;
        case 'preparation-not-empty':
          this.demoNotice.set(
            'Für eine Demo-Vorbereitung muss die aktuelle Aufstellung leer sein.',
          );
          break;
        case 'stale-state':
          this.demoNotice.set(
            'Bibliothek oder Vorbereitung wurden zwischenzeitlich geändert. Demo-Daten wurden nicht gespeichert; bitte erneut versuchen.',
          );
          break;
        case 'combat-start-failed':
          this.demoNotice.set(
            'Demo-Bibliothek und Vorbereitung wurden gespeichert, aber der Demo-Kampf konnte nicht sicher gestartet werden. Prüfe den Speicherstatus und versuche es erneut.',
          );
          break;
        case 'storage-error':
          this.demoNotice.set(
            'Demo-Daten konnten nicht gespeichert werden. Bibliothek und Vorbereitung blieben unverändert.',
          );
          break;
        default:
          this.demoNotice.set(
            'Der gespeicherte Zustand ist ungültig. Demo-Daten wurden nicht erstellt.',
          );
      }
      return;
    }

    const additions = [
      result.addedPlayers > 0 ? `${result.addedPlayers} Spielerfiguren` : '',
      result.addedMonsters > 0 ? `${result.addedMonsters} Monster` : '',
    ].filter(Boolean);
    const added =
      additions.length > 0
        ? `${additions.join(' und ')} neu zur Bibliothek hinzugefügt.`
        : 'Alle Demo-Einträge waren bereits vorhanden.';
    this.demoNotice.set(null);
    this.notification.showSuccess(
      mode === 'combat'
        ? `Der Demo-Kampf läuft. ${added} Bestehende Einträge wurden nicht überschrieben.`
        : mode === 'preparation'
          ? `Die Demo-Aufstellung ist vorbereitet. ${added} Bestehende Einträge wurden nicht überschrieben.`
          : `${added} Bestehende Einträge wurden nicht überschrieben.`,
    );
    this.demoOpen.set(false);
  }

  protected confirmImport(mode: LibraryImportMode) {
    if (this.transferLocked()) {
      this.importError.set(
        'Import und Export sind während eines Kampfes gesperrt.',
      );
      return;
    }
    if (!this.characterService.importLibrary(this.importJson(), mode)) {
      this.importError.set(
        this.characterService.libraryImportError() ??
          this.characterService.persistenceError() ??
          'Die Daten sind ungültig oder unvollständig.',
      );
      return;
    }
    this.importOpen.set(false);
    this.reportOpen.set(true);
    this.notification.showSuccess('Import abgeschlossen.');
  }

  protected libraryUpdates(report: LibraryChangeReport): Change[] {
    return report.libraryChanges.filter(
      (change) => change.entity === 'library' && change.field !== 'entry',
    );
  }

  protected participantUpdates(report: LibraryChangeReport): Change[] {
    return report.participantChanges;
  }

  protected templateAdds(report: LibraryChangeReport): Change[] {
    return report.templateChanges.filter(
      (change) => change.field === 'entry' && change.oldValue === null,
    );
  }

  protected templateRemovals(report: LibraryChangeReport): Change[] {
    return report.templateChanges.filter(
      (change) => change.field === 'entry' && change.newValue === null,
    );
  }

  protected templateUpdates(report: LibraryChangeReport): Change[] {
    return report.templateChanges.filter((change) => change.field !== 'entry');
  }

  protected hasReportChanges(report: LibraryChangeReport): boolean {
    return (
      report.addedLibraryEntries.length > 0 ||
      report.removedLibraryEntries.length > 0 ||
      this.libraryUpdates(report).length > 0 ||
      report.participantChanges.length > 0 ||
      report.templateChanges.length > 0 ||
      report.addedParticipants.length > 0 ||
      report.removedParticipants.length > 0 ||
      report.libraryChanges.some((change) => change.entity === 'death-lock')
    );
  }

  protected hasNameLockChanges(report: LibraryChangeReport): boolean {
    return report.libraryChanges.some(
      (change) => change.entity === 'death-lock',
    );
  }

  protected fieldLabel(field: string): string {
    switch (field) {
      case 'maxHitPoint':
        return 'Maximale TP';
      case 'currentHitPoint':
        return 'Aktuelle TP';
      case 'playerState':
        return 'Todesmarkierung';
      case 'isAlive':
        return 'Status';
      case 'monsters':
        return 'Monsterliste';
      case 'status':
        return 'Beschreibung / Status';
      case 'name':
        return 'Name';
      default:
        return field;
    }
  }

  protected displayValue(value: unknown): string {
    if (value === true) return 'Ja';
    if (value === false) return 'Nein';
    if (value === null || value === undefined) return '—';
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
  }

  protected describeTemplate(value: unknown): string {
    if (
      value === null ||
      typeof value !== 'object' ||
      !('name' in value) ||
      !('monsters' in value) ||
      !Array.isArray(value.monsters)
    )
      return 'Ungültige Vorlage';
    const template = value as EncounterTemplate;
    return `${template.name} — ${template.monsters.map(({ name, maxHitPoint }) => `${name} (${maxHitPoint} TP)`).join(', ')}`;
  }

  protected describeEntry(entry: LibraryEntryRef): string {
    if (entry.type === 'monster')
      return `${entry.name} — ${(entry.value as { maxHitPoint: number }).maxHitPoint} maximale TP`;
    return `${entry.name} — ${(entry.value as { isAlive: boolean }).isAlive ? 'lebend' : 'verstorben'}`;
  }

  protected closeReport(): void {
    this.reportOpen.set(false);
  }
}
