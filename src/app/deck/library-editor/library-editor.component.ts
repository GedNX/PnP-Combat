import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  inject,
  output,
  signal,
} from '@angular/core';
import { FormField, form, required, validate } from '@angular/forms/signals';
import { LucideX } from '@lucide/angular';
import { CharacterService } from '../../shared/character.service';
import {
  Change,
  LibraryChangePlan,
  LibraryChangeResult,
  LibraryChangeService,
} from '../../shared/library-change.service';
import { LibraryCommand } from '../../shared/library-change.service';
import { parseHitPoints } from '../../shared/combat-rules';
import { LibraryEditingService } from '../../shared/library-editing.service';
import { NotificationService } from '../../shared/notification.service';
import { NotificationComponent } from '../../shared/notification/notification.component';

interface PendingLibraryChange {
  kind: 'update' | 'delete';
  name: string;
  plan: LibraryChangePlan;
}

@Component({
  selector: 'app-library-editor',
  imports: [FormField, LucideX, NotificationComponent],
  templateUrl: './library-editor.component.html',
  styleUrl: './library-editor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LibraryEditorComponent implements AfterViewInit, OnDestroy {
  @ViewChild('dialog', { static: true })
  private dialog!: ElementRef<HTMLDialogElement>;

  private readonly characterService = inject(CharacterService);
  private readonly changes = inject(LibraryChangeService);
  private readonly libraryEditing = inject(LibraryEditingService);
  private readonly notification = inject(NotificationService);
  readonly closed = output<void>();
  protected readonly monsters = this.characterService.savedMonsters;
  protected readonly players = this.characterService.savedPlayers;
  protected readonly editingMonsterName = signal<string | null>(null);
  protected readonly hitPointModel = signal({ maxHitPoint: '' });
  protected readonly hitPointForm = form(this.hitPointModel, (path) => {
    required(path.maxHitPoint);
    validate(path.maxHitPoint, ({ value }) =>
      parseHitPoints(value(), false).valid ? undefined : { kind: 'hit-points' },
    );
  });
  protected readonly pendingChange = signal<PendingLibraryChange | null>(null);
  protected readonly feedback = signal<string | null>(null);

  ngAfterViewInit(): void {
    const dialog = this.dialog.nativeElement;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    this.notification.setDialogOpen(true);
  }

  ngOnDestroy(): void {
    this.notification.setDialogOpen(false);
    this.libraryEditing.setEditing(false);
  }

  protected beginMonsterEdit(name: string, maxHitPoint: number): void {
    this.feedback.set(null);
    this.hitPointModel.set({ maxHitPoint: String(maxHitPoint) });
    this.editingMonsterName.set(name);
  }

  protected cancelMonsterEdit(): void {
    this.editingMonsterName.set(null);
    this.feedback.set(null);
  }

  protected saveMonsterEdit(event: Event, name: string): void {
    event.preventDefault();
    if (!this.hitPointForm().valid()) return;
    const hitPoints = parseHitPoints(this.hitPointModel().maxHitPoint, false);
    if (!hitPoints.valid || hitPoints.value === null) return;
    this.planChange({
      type: 'update-monster-hit-points',
      name,
      maxHitPoint: hitPoints.value,
    });
  }

  protected requestDelete(type: 'monster' | 'player', name: string): void {
    this.feedback.set(null);
    const command: LibraryCommand =
      type === 'monster'
        ? { type: 'delete-monster', name }
        : { type: 'delete-player', name };
    const planned = this.changes.planLibraryChange(command);
    if (!planned.ok) {
      this.feedback.set(
        this.messageForError(planned.error, planned.relatedTemplates),
      );
      return;
    }
    this.editingMonsterName.set(null);
    this.pendingChange.set({ kind: 'delete', name, plan: planned.value });
  }

  protected previewChanges(change: PendingLibraryChange): Change[] {
    return [
      ...change.plan.libraryChanges,
      ...change.plan.participantChanges,
      ...change.plan.templateChanges,
    ];
  }

  protected fieldLabel(field: string): string {
    switch (field) {
      case 'maxHitPoint':
        return 'Maximale TP';
      case 'currentHitPoint':
        return 'Aktuelle TP';
      default:
        return field;
    }
  }

  protected displayValue(value: unknown): string {
    if (value === null || value === undefined) return '—';
    return String(value);
  }

  protected confirmPendingChange(): void {
    const pending = this.pendingChange();
    if (!pending) return;
    this.commit(pending);
  }

  protected cancelPendingChange(): void {
    this.pendingChange.set(null);
    this.feedback.set(null);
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

  private planChange(command: LibraryCommand): void {
    this.feedback.set(null);
    const planned = this.changes.planLibraryChange(command);
    if (!planned.ok) {
      this.feedback.set(
        this.messageForError(planned.error, planned.relatedTemplates),
      );
      return;
    }
    const plan = planned.value;
    if (plan.participantChanges.length > 0 || plan.templateChanges.length > 0) {
      this.editingMonsterName.set(null);
      this.pendingChange.set({ kind: 'update', name: command.name, plan });
      return;
    }
    this.commit({ kind: 'update', name: command.name, plan });
  }

  private commit(pending: PendingLibraryChange): void {
    const result = this.changes.commitLibraryChange(pending.plan);
    if (!result.ok) {
      this.feedback.set(this.messageForError(result.error));
      if (
        result.error === 'stale-plan' ||
        result.error === 'combat-active' ||
        result.error === 'editing-closed'
      )
        this.pendingChange.set(null);
      return;
    }
    this.characterService.applyCommittedLibraryChange(result.value.state);
    this.pendingChange.set(null);
    this.editingMonsterName.set(null);
    this.feedback.set(null);
    this.notification.showSuccess(
      pending.kind === 'delete'
        ? `${pending.name} wurde aus der Bibliothek gelöscht.`
        : `${pending.name} wurde aktualisiert.`,
    );
  }

  private messageForError(
    error: Extract<LibraryChangeResult<unknown>, { ok: false }>['error'],
    relatedTemplates?: string[],
  ): string {
    switch (error) {
      case 'combat-active':
        return 'Die Bibliothek kann während eines Kampfes nicht bearbeitet werden.';
      case 'editing-closed':
        return 'Die Bibliotheksbearbeitung ist nicht mehr geöffnet.';
      case 'stale-plan':
        return 'Die Bibliothek oder Vorbereitung wurde zwischenzeitlich geändert. Bitte öffne die Vorschau erneut.';
      case 'save-failed':
        return 'Die Änderung konnte nicht gespeichert werden. Bibliothek und Vorbereitung sind unverändert.';
      case 'missing-state':
        return 'Der gemeinsame Bibliothekszustand ist ungültig und wurde nicht geändert.';
      case 'missing-entry':
        return 'Der Bibliothekseintrag wurde nicht gefunden.';
      case 'ambiguous-entry':
        return 'Der Name ist mehrfach vorhanden; der Eintrag kann nicht eindeutig bearbeitet werden.';
      case 'referenced-template':
        return `Das Monster wird noch in folgenden Vorlagen verwendet: ${relatedTemplates?.join(', ') ?? 'unbekannt'}. Entferne es zuerst aus diesen Vorlagen.`;
      case 'invalid-command':
        return 'Der eingegebene Wert ist ungültig.';
      case 'invalid-import':
        return 'Die Importdaten sind ungültig oder widersprüchlich.';
      case 'editing-active':
        return 'Eine andere Bearbeitung ist noch geöffnet. Bitte schliesse sie zuerst.';
    }
  }
}
