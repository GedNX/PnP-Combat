import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewChild,
  inject,
  input,
  signal,
} from '@angular/core';
import { LucideChevronDown } from '@lucide/angular';
import { CharacterService } from '../../shared/character.service';
import {
  EncounterTemplatePlan,
  EncounterTemplateResult,
  EncounterTemplateService,
} from '../../shared/encounter-template.service';
import { compareNames } from '../../shared/combat-rules';
import { EncounterTemplate } from '../../model/character.model';
import { NotificationService } from '../../shared/notification.service';

@Component({
  selector: 'app-encounter-template-picker',
  imports: [LucideChevronDown],
  templateUrl: './encounter-template-picker.component.html',
  styleUrl: './encounter-template-picker.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EncounterTemplatePickerComponent {
  @ViewChild('loadConfirmationDialog', { static: true })
  private loadConfirmationDialog!: ElementRef<HTMLDialogElement>;
  private readonly characterService = inject(CharacterService);
  private readonly encounterTemplateService = inject(EncounterTemplateService);
  private readonly notification = inject(NotificationService);

  readonly onFight = input.required<boolean>();
  protected readonly open = signal(false);
  protected readonly search = signal('');
  protected readonly templates = signal<EncounterTemplate[]>([]);
  protected readonly pendingLoad = signal<EncounterTemplatePlan | null>(null);
  protected readonly feedback = signal<string | null>(null);

  protected toggle(): void {
    if (this.onFight()) return;
    if (this.open()) {
      this.close();
      return;
    }
    const templates = this.encounterTemplateService.loadTemplates();
    if (templates === null) {
      this.feedback.set(
        'Der gemeinsame Vorlagenzustand ist ungültig und wurde nicht geändert.',
      );
      this.templates.set([]);
    } else {
      this.templates.set(templates);
      this.feedback.set(null);
    }
    this.open.set(true);
  }

  protected close(): void {
    this.open.set(false);
    this.search.set('');
  }

  protected setSearch(event: Event): void {
    const input = event.target;
    if (input instanceof HTMLInputElement) this.search.set(input.value);
  }

  protected filteredTemplates(): EncounterTemplate[] {
    const search = this.search().trim().toLowerCase();
    return this.templates()
      .filter((template) => template.name.toLowerCase().includes(search))
      .sort((a, b) => compareNames(a.name, b.name));
  }

  protected requestLoad(name: string): void {
    if (this.onFight()) return;
    const planned = this.encounterTemplateService.planLoad(name);
    if (!planned.ok) {
      this.feedback.set(this.messageForError(planned.error));
      return;
    }
    this.pendingLoad.set(planned.value);
    this.close();
    const dialog = this.loadConfirmationDialog.nativeElement;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  protected cancelLoad(): void {
    this.closeConfirmationDialog();
    this.pendingLoad.set(null);
  }

  protected confirmLoad(): void {
    const plan = this.pendingLoad();
    if (!plan || this.onFight()) return;
    const committed = this.encounterTemplateService.commitPlan(plan);
    this.closeConfirmationDialog();
    this.pendingLoad.set(null);
    if (!committed.ok) {
      this.feedback.set(this.messageForError(committed.error));
      return;
    }
    this.characterService.applyCommittedLibraryChange(committed.value);
    this.feedback.set(null);
    this.notification.showSuccess('Kampfvorlage geladen.');
  }

  protected onConfirmationClosed(): void {
    this.pendingLoad.set(null);
  }

  private closeConfirmationDialog(): void {
    const dialog = this.loadConfirmationDialog.nativeElement;
    if (!dialog.open) return;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  private messageForError(
    error: Extract<EncounterTemplateResult<unknown>, { ok: false }>['error'],
  ): string {
    switch (error) {
      case 'invalid-template':
        return 'Die Kampfvorlage ist ungültig.';
      case 'missing-state':
        return 'Der gemeinsame Vorlagenzustand ist ungültig und wurde nicht geändert.';
      case 'missing-template':
        return 'Die Vorlage wurde nicht gefunden. Bitte aktualisiere die Übersicht.';
      case 'combat-active':
        return 'Vorlagen können während eines Kampfes nicht geladen werden.';
      case 'editing-active':
        return 'Die Bibliothek wird gerade bearbeitet. Bitte schliesse die Bearbeitung zuerst.';
      case 'stale-plan':
        return 'Bibliothek oder Vorbereitung wurden zwischenzeitlich geändert. Bitte öffne die Vorschau erneut.';
      case 'save-failed':
        return 'Die Vorlage konnte nicht geladen werden. Es wurden keine Änderungen übernommen.';
    }
  }
}
