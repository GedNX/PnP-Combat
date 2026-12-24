import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  LucideClipboardCopy,
  LucideSquarePlus,
  LucideListPlus,
  LucidePencil,
  LucideSave,
  LucideTrash,
  LucideUserRoundX,
  LucideX,
} from '@lucide/angular';
import {
  EncounterMonster,
  EncounterTemplate,
} from '../../model/character.model';
import { CharacterService } from '../../shared/character.service';
import {
  EncounterTemplatePlan,
  EncounterTemplateResult,
  EncounterTemplateService,
} from '../../shared/encounter-template.service';
import { normalizeLibraryName } from '../../shared/library-rules';
import { NotificationService } from '../../shared/notification.service';
import { NotificationComponent } from '../../shared/notification/notification.component';
import { LibraryPickerComponent } from '../library-picker/library-picker.component';

interface PendingDelete {
  name: string;
  plan: EncounterTemplatePlan;
}

@Component({
  selector: 'app-encounter-templates',
  imports: [
    LibraryPickerComponent,
    LucideClipboardCopy,
    LucideSquarePlus,
    LucideListPlus,
    LucidePencil,
    LucideSave,
    LucideTrash,
    LucideUserRoundX,
    LucideX,
    NotificationComponent,
  ],
  templateUrl: './encounter-templates.component.html',
  styleUrl: './encounter-templates.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EncounterTemplatesComponent implements AfterViewInit, OnDestroy {
  @ViewChild('dialog', { static: true })
  private dialog!: ElementRef<HTMLDialogElement>;

  private readonly characterService = inject(CharacterService);
  private readonly encounterTemplateService = inject(EncounterTemplateService);
  private readonly notification = inject(NotificationService);
  readonly onFight = input.required<boolean>();
  readonly closed = output<void>();
  protected readonly characters = this.characterService.characters;
  protected readonly savedMonsters = this.characterService.savedMonsters;
  protected readonly templates = signal<EncounterTemplate[]>([]);
  protected readonly templateName = signal('');
  protected readonly draftMonsters = signal<EncounterMonster[]>([]);
  protected readonly editingName = signal<string | null>(null);
  protected readonly editorOpen = signal(false);
  protected readonly nameOnlyDraft = signal(false);
  protected readonly pendingDelete = signal<PendingDelete | null>(null);
  protected readonly feedback = signal<string | null>(null);
  protected readonly canSaveDraft = computed(() => {
    const libraryNames = new Set(
      this.savedMonsters().map(({ name }) => normalizeLibraryName(name)),
    );
    const monsters = this.draftMonsters();
    return (
      this.templateName().trim().length > 0 &&
      monsters.length > 0 &&
      monsters.every(
        (monster) =>
          monster.name.trim().length > 0 &&
          Number.isFinite(monster.maxHitPoint) &&
          monster.maxHitPoint >= 0 &&
          typeof monster.status === 'string' &&
          libraryNames.has(normalizeLibraryName(monster.name)),
      )
    );
  });

  ngAfterViewInit(): void {
    const templates = this.encounterTemplateService.loadTemplates();
    if (templates === null)
      this.feedback.set(
        'Der gemeinsame Vorlagenzustand ist ungültig und wurde nicht geändert.',
      );
    else this.templates.set(templates);
    const dialog = this.dialog.nativeElement;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    this.notification.setDialogOpen(true);
  }

  ngOnDestroy(): void {
    this.notification.setDialogOpen(false);
    this.pendingDelete.set(null);
  }

  protected startNewTemplate(): void {
    this.resetDraft();
    this.editorOpen.set(true);
    this.feedback.set(null);
    this.pendingDelete.set(null);
  }

  protected editTemplate(template: EncounterTemplate): void {
    this.templateName.set(template.name);
    this.draftMonsters.set(
      template.monsters.map((monster) => ({ ...monster })),
    );
    this.editingName.set(template.name);
    this.nameOnlyDraft.set(false);
    this.editorOpen.set(true);
    this.pendingDelete.set(null);
    this.feedback.set(null);
  }

  protected createFromPreparation(): void {
    if (this.onFight()) return;
    const preparedMonsters = this.characters().filter(
      (character) => !character.isPlayer,
    );
    if (preparedMonsters.length === 0) {
      this.feedback.set('In der Vorbereitung sind keine Monster vorhanden.');
      return;
    }

    const libraryNames = new Set(
      this.savedMonsters().map(({ name }) => normalizeLibraryName(name)),
    );
    const monsters: EncounterMonster[] = [];
    for (const character of preparedMonsters) {
      const maxHitPoint = character.maxHitPoint;
      if (
        character.name.trim().length === 0 ||
        maxHitPoint === null ||
        !Number.isFinite(maxHitPoint) ||
        maxHitPoint < 0 ||
        typeof character.status !== 'string' ||
        !libraryNames.has(normalizeLibraryName(character.name))
      ) {
        this.feedback.set(
          'Die Vorbereitung enthält Monster mit ungültigen Werten oder ohne gültige Bibliotheksreferenz. Bitte prüfe die Monster, bevor du sie übernimmst.',
        );
        return;
      }
      monsters.push({
        name: character.name,
        maxHitPoint,
        status: character.status,
      });
    }

    this.resetDraft();
    this.templateName.set('');
    this.draftMonsters.set(monsters);
    this.nameOnlyDraft.set(true);
    this.editorOpen.set(true);
    this.pendingDelete.set(null);
    this.feedback.set(null);
  }

  protected cancelEditing(): void {
    this.resetDraft();
    this.feedback.set(null);
  }

  protected setTemplateName(event: Event): void {
    const input = event.target;
    if (input instanceof HTMLInputElement) this.templateName.set(input.value);
  }

  protected addMonster(): void {
    this.draftMonsters.update((monsters) => [
      ...monsters,
      { name: '', maxHitPoint: 0, status: '' },
    ]);
  }

  protected removeMonster(index: number): void {
    this.draftMonsters.update((monsters) =>
      monsters.filter((_, monsterIndex) => monsterIndex !== index),
    );
  }

  protected setMonsterName(index: number, name: string): void {
    const saved = this.savedMonsters().find((monster) => monster.name === name);
    this.updateMonster(index, (monster) =>
      saved
        ? {
            ...monster,
            name: saved.name,
            maxHitPoint: saved.maxHitPoint,
            status: '',
          }
        : { ...monster, name: '' },
    );
  }

  protected setMonsterHitPoints(index: number, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const value = input.value.trim() === '' ? Number.NaN : Number(input.value);
    this.updateMonster(index, (monster) => ({
      ...monster,
      maxHitPoint: value,
    }));
  }

  protected setMonsterStatus(index: number, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLTextAreaElement)) return;
    this.updateMonster(index, (monster) => ({
      ...monster,
      status: input.value,
    }));
  }

  protected saveTemplate(event: Event): void {
    event.preventDefault();
    if (this.onFight() || !this.canSaveDraft()) return;
    const existingName = this.editingName();
    const planned = this.encounterTemplateService.planSave(
      {
        name: this.templateName(),
        monsters: this.draftMonsters(),
      },
      existingName,
    );
    if (!planned.ok) {
      this.feedback.set(this.messageForError(planned.error));
      return;
    }
    const committed = this.encounterTemplateService.commitPlan(planned.value);
    if (!committed.ok) {
      this.feedback.set(this.messageForError(committed.error));
      return;
    }
    this.applyCommittedState(committed.value);
    this.resetDraft();
    this.feedback.set(null);
    this.notification.showSuccess(
      existingName === null ? 'Vorlage gespeichert.' : 'Vorlage aktualisiert.',
    );
  }

  protected requestDelete(name: string): void {
    if (this.onFight()) return;
    const planned = this.encounterTemplateService.planDelete(name);
    if (!planned.ok) {
      this.feedback.set(this.messageForError(planned.error));
      return;
    }
    this.pendingDelete.set({ name, plan: planned.value });
    this.feedback.set(null);
  }

  protected cancelDelete(): void {
    this.pendingDelete.set(null);
  }

  protected confirmDelete(): void {
    const pending = this.pendingDelete();
    if (!pending) return;
    const committed = this.encounterTemplateService.commitPlan(pending.plan);
    this.pendingDelete.set(null);
    if (!committed.ok) {
      this.feedback.set(this.messageForError(committed.error));
      return;
    }
    this.applyCommittedState(committed.value);
    this.feedback.set(null);
    this.notification.showSuccess(`${pending.name} wurde gelöscht.`);
  }

  protected dismiss(): void {
    const dialog = this.dialog.nativeElement;
    if (typeof dialog.close === 'function') dialog.close();
    else {
      dialog.removeAttribute('open');
      this.closed.emit();
    }
  }

  protected onClose(): void {
    this.notification.setDialogOpen(false);
    this.closed.emit();
  }

  private updateMonster(
    index: number,
    update: (monster: EncounterMonster) => EncounterMonster,
  ): void {
    this.draftMonsters.update((monsters) =>
      monsters.map((monster, monsterIndex) =>
        monsterIndex === index ? update(monster) : monster,
      ),
    );
  }

  private applyCommittedState(
    state: Parameters<CharacterService['applyCommittedLibraryChange']>[0],
  ): void {
    this.characterService.applyCommittedLibraryChange(state);
    this.templates.set(
      state.encounterTemplates.map((template) => ({
        name: template.name,
        monsters: template.monsters.map((monster) => ({ ...monster })),
      })),
    );
  }

  private resetDraft(): void {
    this.templateName.set('');
    this.draftMonsters.set([]);
    this.editingName.set(null);
    this.editorOpen.set(false);
    this.nameOnlyDraft.set(false);
  }

  private messageForError(
    error: Extract<EncounterTemplateResult<unknown>, { ok: false }>['error'],
  ): string {
    switch (error) {
      case 'invalid-template':
        return 'Vorlage ungültig: Name und Monster müssen vollständig sein; der Name muss eindeutig sein.';
      case 'missing-state':
        return 'Der gemeinsame Vorlagenzustand ist ungültig und wurde nicht geändert.';
      case 'missing-template':
        return 'Die Vorlage wurde nicht gefunden. Bitte aktualisiere die Übersicht.';
      case 'combat-active':
        return 'Vorlagen können während eines Kampfes nicht verwaltet oder geladen werden.';
      case 'editing-active':
        return 'Die Bibliothek wird gerade bearbeitet. Bitte schliesse die Bearbeitung zuerst.';
      case 'stale-plan':
        return 'Bibliothek oder Vorbereitung wurden zwischenzeitlich geändert. Bitte öffne die Vorschau erneut.';
      case 'save-failed':
        return 'Die Vorlage konnte nicht gespeichert werden. Es wurden keine Änderungen übernommen.';
    }
  }
}
