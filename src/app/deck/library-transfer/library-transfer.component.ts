import {
  ChangeDetectionStrategy,
  Component,
  inject,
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

@Component({
  selector: 'app-library-transfer',
  imports: [FormField, LucideChevronDown, LucideDownload, LucideUpload],
  templateUrl: './library-transfer.component.html',
  styleUrl: './library-transfer.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LibraryTransferComponent {
  protected readonly characterService = inject(CharacterService);
  protected expanded = signal(false);
  protected importOpen = signal(false);
  protected exportOpen = signal(false);
  protected importJson = signal('');
  protected readonly importForm = form(this.importJson);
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
        this.characterService.persistenceError() ??
          'Die Daten sind ungültig oder unvollständig.',
      );
      return;
    }
    this.importOpen.set(false);
  }
}
