import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { LucideArrowRight, LucideSpace } from '@lucide/angular';
import { CharacterService } from '../../shared/character.service';
import { CombatService } from '../../shared/combat.service';
import { LibraryEditingService } from '../../shared/library-editing.service';

@Component({
  selector: 'app-combat-controls',
  imports: [LucideArrowRight, LucideSpace],
  templateUrl: './combat-controls.component.html',
  styleUrl: './combat-controls.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'handleKeydown($event)' },
})
export class CombatControlsComponent {
  readonly onFight = input.required<boolean>();
  readonly canStart = input.required<boolean>();
  readonly started = output<void>();
  readonly fightEnded = output<void>();

  private readonly characterService = inject(CharacterService);
  private readonly combatService = inject(CombatService);
  private readonly libraryEditing = inject(LibraryEditingService);
  protected readonly isLibraryEditing = this.libraryEditing.isEditing;
  protected readonly round = computed(
    () => this.combatService.turnState().round,
  );
  protected readonly hasTurnEligibleParticipants = computed(() =>
    this.characterService
      .characters()
      .some((character) => character.canTakeTurn),
  );
  protected readonly keyboardPlatform = this.detectKeyboardPlatform();

  protected fight() {
    if (!this.canStart() || this.isLibraryEditing()) return;
    this.characterService.sortByInitiative();
    if (!this.characterService.beginCombat()) return;
    if (!this.combatService.startCombat(this.characterService.characters()))
      return;
    this.started.emit();
  }

  protected nextTurn() {
    if (!this.hasTurnEligibleParticipants()) return;
    this.combatService.nextTurn(this.characterService.characters());
  }

  protected fightEnd() {
    if (this.characterService.finishCombat()) this.fightEnded.emit();
  }

  private detectKeyboardPlatform(): 'apple' | 'pc' {
    if (typeof navigator === 'undefined') return 'pc';
    const platform =
      (navigator as Navigator & { userAgentData?: { platform?: string } })
        .userAgentData?.platform ||
      navigator.platform ||
      navigator.userAgent;
    return /mac|iphone|ipad|ipod/i.test(platform) ? 'apple' : 'pc';
  }

  protected handleKeydown(event: KeyboardEvent) {
    if (event.code !== 'Space' && event.key !== ' ') return;
    if (
      event.repeat ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.shiftKey
    )
      return;
    if (
      !this.onFight() ||
      !this.hasTurnEligibleParticipants() ||
      document.querySelector('[role="dialog"], [role="listbox"]')
    )
      return;
    const target = event.target as HTMLElement | null;
    if (
      target?.closest(
        'input, textarea, select, button, a, [contenteditable="true"]',
      )
    )
      return;
    event.preventDefault();
    this.nextTurn();
  }
}
