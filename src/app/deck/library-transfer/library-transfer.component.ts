import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import {
  LucideChevronDown,
  LucideDownload,
  LucideUpload,
} from '@lucide/angular';
import {
  CharacterService,
  LibraryFormat,
  LibraryImportMode,
} from '../../shared/character.service';
import {
  Change,
  LibraryChangeReport,
  LibraryEntryRef,
} from '../../shared/library-change.service';

@Component({
  selector: 'app-library-transfer',
  imports: [FormField, LucideChevronDown, LucideDownload, LucideUpload],
  templateUrl: './library-transfer.component.html',
  styleUrl: './library-transfer.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LibraryTransferComponent {
  protected readonly characterService = inject(CharacterService);
  readonly onFight = input.required<boolean>();
  readonly editRequested = output<void>();
  protected expanded = signal(false);
  protected importOpen = signal(false);
  protected exportOpen = signal(false);
  protected reportOpen = signal(false);
  protected importJson = signal('');
  protected readonly importForm = form(this.importJson);
  protected readonly importReport = this.characterService.latestImportReport;
  protected exportFormat = signal<LibraryFormat>('yaml');
  protected importError = signal<string | null>(null);

  protected toggle() {
    this.expanded.update((expanded) => !expanded);
  }

  protected exportLibrary() {
    this.importJson.set(
      this.characterService.exportLibrary(this.exportFormat()),
    );
    this.exportOpen.set(true);
  }

  protected setExportFormat(format: LibraryFormat) {
    this.exportFormat.set(format);
    if (this.exportOpen())
      this.importJson.set(this.characterService.exportLibrary(format));
  }

  protected openImport() {
    this.importJson.set('');
    this.importError.set(null);
    this.importOpen.set(true);
  }

  protected confirmImport(mode: LibraryImportMode) {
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
  }

  protected libraryUpdates(report: LibraryChangeReport): Change[] {
    return report.libraryChanges.filter(
      (change) => change.entity === 'library' && change.field !== 'entry',
    );
  }

  protected participantUpdates(report: LibraryChangeReport): Change[] {
    return report.participantChanges;
  }

  protected hasReportChanges(report: LibraryChangeReport): boolean {
    return (
      report.addedLibraryEntries.length > 0 ||
      report.removedLibraryEntries.length > 0 ||
      this.libraryUpdates(report).length > 0 ||
      report.participantChanges.length > 0 ||
      report.removedParticipants.length > 0 ||
      report.libraryChanges.some((change) => change.entity === 'death-lock')
    );
  }

  protected hasNameLockChanges(report: LibraryChangeReport): boolean {
    return report.libraryChanges.some((change) => change.entity === 'death-lock');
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
      default:
        return field;
    }
  }

  protected displayValue(value: unknown): string {
    if (value === true) return 'Ja';
    if (value === false) return 'Nein';
    if (value === null || value === undefined) return '—';
    return String(value);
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
