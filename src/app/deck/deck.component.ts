import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { Character } from '../model/character.model';
import { CharacterService } from '../shared/character.service';
import { CombatService } from '../shared/combat.service';
import { LibraryEditingService } from '../shared/library-editing.service';
import {
  compareNames,
  monsterNumberOf,
  resolveActiveId,
} from '../shared/combat-rules';
import { ThemeToggleComponent } from '../shared/theme-toggle/theme-toggle.component';
import { AddParticipantComponent } from './add-participant/add-participant.component';
import { CardComponent } from './card/card.component';
import { CombatControlsComponent } from './combat-controls/combat-controls.component';
import { LibraryEditorComponent } from './library-editor/library-editor.component';
import { EncounterTemplatesComponent } from './encounter-templates/encounter-templates.component';
import { LucideAward, LucideMonitorUp, LucideX } from '@lucide/angular';

@Component({
  selector: 'app-deck',
  imports: [
    AddParticipantComponent,
    CardComponent,
    CombatControlsComponent,
    EncounterTemplatesComponent,
    LibraryEditorComponent,
    LucideAward,
    LucideMonitorUp,
    LucideX,
    ThemeToggleComponent,
  ],
  templateUrl: './deck.component.html',
  styleUrl: './deck.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeckComponent {
  private readonly characterService = inject(CharacterService);
  private readonly combatService = inject(CombatService);
  private readonly libraryEditing = inject(LibraryEditingService);
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  protected readonly characters = this.characterService.characters;
  protected readonly onFight = this.combatService.isOnCombat;
  protected readonly persistenceError = this.characterService.persistenceError;
  protected readonly automaticCombatEndNotice =
    this.characterService.automaticCombatEndNotice;
  protected readonly allMonstersDeadNotice =
    this.characterService.allMonstersDeadNotice;
  protected readonly addPanelOpen = signal(false);
  protected readonly libraryEditorOpen = signal(false);
  protected readonly encounterTemplatesOpen = signal(false);
  private readonly activeParticipantId = computed(() =>
    resolveActiveId(this.characters(), this.combatService.turnState().activeId),
  );
  protected readonly hasTurnEligibleParticipants = computed(() =>
    this.characters().some((character) => character.canTakeTurn),
  );

  constructor() {
    this.characterService.persistCurrentState();
  }

  protected canStartFight() {
    return (
      !this.libraryEditing.isEditing() &&
      this.characters().length > 0 &&
      this.characters().every(
        (character) =>
          character.initiative >= 0 &&
          (character.isPlayer || character.maxHitPoint !== null) &&
          (!this.characterService.needsDexterityModifier(character) ||
            character.dexterityModifier !== null),
      )
    );
  }

  protected openLibraryEditor() {
    this.combatService.reload();
    if (this.onFight()) return;
    this.libraryEditing.setEditing(true);
    this.libraryEditorOpen.set(true);
  }

  protected closeLibraryEditor() {
    this.libraryEditorOpen.set(false);
    this.libraryEditing.setEditing(false);
  }

  protected openEncounterTemplates() {
    this.combatService.reload();
    if (
      this.onFight() ||
      this.libraryEditing.isEditing() ||
      this.libraryEditorOpen()
    )
      return;
    this.encounterTemplatesOpen.set(true);
  }

  protected closeEncounterTemplates() {
    this.encounterTemplatesOpen.set(false);
  }

  protected isActive(character: Character) {
    return this.onFight() && this.activeParticipantId() === character.id;
  }

  protected preparationPlayers() {
    return this.characters()
      .filter((character) => character.isPlayer)
      .sort((a, b) => compareNames(a.name, b.name));
  }

  protected preparationMonsters() {
    return this.characters().filter((character) => !character.isPlayer);
  }

  protected dismissAutomaticCombatEndNotice() {
    this.characterService.clearAutomaticCombatEndNotice();
  }

  protected dismissAllMonstersDeadNotice() {
    this.characterService.clearAllMonstersDeadNotice();
  }

  protected canRetryAutomaticCombatEnd() {
    return this.characterService.canRetryAutomaticCombatEnd();
  }

  protected retryAutomaticCombatEnd() {
    this.characterService.retryAutomaticCombatEnd();
  }

  protected monsterNumber(character: Character) {
    return monsterNumberOf(character);
  }

  protected openDisplayWindow() {
    if (typeof window === 'undefined') return;
    const externalUrl = this.location.prepareExternalUrl(
      this.router.serializeUrl(this.router.createUrlTree(['/display'])),
    );
    window.open(
      new URL(externalUrl, window.location.href).href,
      'pnp-combat-display',
      'popup,width=420,height=720',
    );
  }
}
