import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormField, form, required, validate } from '@angular/forms/signals';
import {
  LucideChevronDown,
  LucideLibraryBig,
  LucidePencil,
  LucideSword,
  LucideUserRound,
  LucideX,
} from '@lucide/angular';
import { Character } from '../../model/character.model';
import { CharacterService } from '../../shared/character.service';
import { monsterNumberOf, parseHitPoints } from '../../shared/combat-rules';
import { Change, LibraryChangePlan } from '../../shared/library-change.service';
import {
  LibraryPickerComponent,
  SavedParticipantSelection,
} from '../library-picker/library-picker.component';
import { LibraryTransferComponent } from '../library-transfer/library-transfer.component';
import { EncounterTemplatePickerComponent } from '../encounter-template-picker/encounter-template-picker.component';

@Component({
  selector: 'app-add-participant',
  imports: [
    FormField,
    LucideChevronDown,
    LucideLibraryBig,
    LucidePencil,
    LucideSword,
    LucideUserRound,
    LucideX,
    EncounterTemplatePickerComponent,
    LibraryPickerComponent,
    LibraryTransferComponent,
  ],
  templateUrl: './add-participant.component.html',
  styleUrl: './add-participant.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddParticipantComponent {
  readonly onFight = input.required<boolean>();
  readonly libraryEditRequested = output<void>();
  readonly encounterTemplatesRequested = output<void>();
  readonly closeRequested = output<void>();
  protected readonly characterService = inject(CharacterService);
  protected readonly characters = this.characterService.characters;
  protected readonly pendingLibraryAddition =
    this.characterService.pendingLibraryAddition;
  protected readonly savedMonsters = this.characterService.savedMonsters;
  protected readonly savedPlayers = this.characterService.savedPlayers;
  protected readonly model = signal<AddParticipantModel>(
    this.createInitialModel(),
  );
  protected readonly participantForm = form(this.model, (path) => {
    required(path.name);
    required(path.maxHitPoints, {
      when: () => this.model().type === 'monster',
    });
    required(path.initiative, {
      when: () => this.onFight() && this.model().placementKind === 'initiative',
    });
    required(path.dexterity, {
      when: () =>
        this.onFight() &&
        this.model().placementKind === 'initiative' &&
        this.combatPlacement().ties.length > 0,
    });
    required(path.leaderId, {
      when: () => this.onFight() && this.model().placementKind === 'after',
    });
    validate(path.maxHitPoints, ({ value }) =>
      parseHitPoints(value(), this.model().type === 'player').valid
        ? undefined
        : { kind: 'hit-points' },
    );
  });
  protected readonly playerNameConflict = computed(() =>
    this.model().type === 'player'
      ? this.characterService.playerNameConflict(this.model().name)
      : null,
  );
  protected readonly playerNameLocked = computed(
    () =>
      this.model().type === 'player' &&
      this.characterService.hasDeceasedPlayerName(this.model().name),
  );
  protected readonly combatPlacement = computed(() =>
    this.characterService.validatePlacement({
      initiative: this.model().initiative,
      dexterity: this.model().dexterity,
      tiedDexterity: this.model().tiedDexterity,
    }),
  );
  protected readonly canAddCharacter = computed(() => {
    const model = this.model();
    if (!this.participantForm().valid() || !model.name.trim()) return false;
    const isPlayer = model.type === 'player';
    if (
      isPlayer &&
      (this.playerNameLocked() ||
        this.playerNameConflict() === 'participant' ||
        (this.playerNameConflict() === 'library' && !this.pendingLibrary()))
    )
      return false;
    if (!this.onFight()) return true;
    if (model.placementKind === 'after')
      return this.characterService.find(model.leaderId) !== undefined;
    return this.combatPlacement().error === null;
  });
  protected pendingLibrary = signal(false);
  protected typeOpen = signal(false);

  protected toggleType() {
    this.typeOpen.update((open) => !open);
  }

  protected chooseType(type: 'monster' | 'player') {
    this.model.update((model) => ({ ...model, type }));
    this.typeOpen.set(false);
    this.pendingLibrary.set(false);
  }

  protected onNameInput() {
    this.pendingLibrary.set(false);
  }

  protected setPlacementKind(kind: 'initiative' | 'after') {
    this.model.update((model) => ({
      ...model,
      placementKind: kind,
      initiative: '',
      dexterity: '',
      tiedDexterity: {},
      leaderId: '',
    }));
  }

  protected updateInitiativeInput(event: Event) {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const initiative = input.value;
    const tiedDexterity = Object.fromEntries(
      this.characterService
        .validatePlacement({ initiative, dexterity: '', tiedDexterity: {} })
        .tiedWithoutDexterity.map((character) => [character.id, '']),
    );
    this.model.update((model) => ({
      ...model,
      initiative,
      dexterity: '',
      tiedDexterity,
    }));
  }

  protected tiedDexterityParticipants() {
    return this.combatPlacement().tiedWithoutDexterity;
  }

  protected createCharacter() {
    const model = this.model();
    const name = model.name;
    const isPlayer = model.type === 'player';
    if (!this.canAddCharacter()) return;
    const playerConflict = isPlayer
      ? this.characterService.playerNameConflict(name)
      : null;
    if (
      this.playerNameLocked() ||
      playerConflict === 'participant' ||
      (playerConflict === 'library' && !this.pendingLibrary())
    ) {
      return;
    }
    const hitPoints = parseHitPoints(model.maxHitPoints, isPlayer);
    if (!hitPoints.valid) return;
    const character = new Character(
      name.trim(),
      isPlayer ? null : hitPoints.value,
      isPlayer,
    );
    if (this.onFight()) {
      if (model.placementKind === 'initiative') {
        const placement = this.combatPlacement();
        if (placement.error || placement.initiative === null) return;
        this.characterService.addCharacterInCombat(character, {
          kind: 'initiative',
          initiative: placement.initiative,
          dexterityModifier: placement.dexterityModifier,
          tiedDexterity: placement.tiedDexterity,
        });
      } else {
        this.characterService.addCharacterInCombat(character, {
          kind: 'after',
          leaderId: model.leaderId,
        });
      }
      this.resetCombatAddForm();
    } else {
      this.characterService.addCharacter(character);
    }
  }

  protected previewLibraryAddition(plan: LibraryChangePlan): Change[] {
    return [
      ...plan.libraryChanges,
      ...plan.participantChanges,
      ...plan.templateChanges,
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

  protected confirmLibraryAddition(): void {
    this.characterService.confirmPendingLibraryAddition();
  }

  protected cancelLibraryAddition(): void {
    this.characterService.cancelPendingLibraryAddition();
  }

  protected chooseSavedParticipant(selection: SavedParticipantSelection) {
    if (this.onFight()) {
      if (selection.type === 'monster') {
        const monster = this.savedMonsters().find(
          (saved) => saved.name === selection.name,
        );
        if (!monster) return;
        this.model.update((model) => ({
          ...model,
          type: 'monster',
          name: monster.name,
          maxHitPoints: String(monster.maxHitPoint),
        }));
      } else {
        const player = this.savedPlayers().find(
          (saved) => saved.name === selection.name,
        );
        if (!player || !player.isAlive) return;
        this.model.update((model) => ({
          ...model,
          type: 'player',
          name: player.name,
          maxHitPoints: '',
        }));
      }
      this.pendingLibrary.set(true);
    } else if (selection.type === 'monster') {
      const monster = this.characterService.addSavedMonster(selection.name);
      if (monster) this.characterService.addCharacter(monster);
    } else {
      const player = this.characterService.addSavedPlayer(selection.name);
      if (player) this.characterService.addCharacter(player);
    }
  }

  protected monsterNumber(character: Character) {
    return monsterNumberOf(character);
  }

  private resetCombatAddForm() {
    this.model.update((model) => ({
      ...model,
      name: '',
      maxHitPoints: '',
      initiative: '',
      dexterity: '',
      tiedDexterity: Object.fromEntries(
        this.characters().map((character) => [character.id, '']),
      ),
      leaderId: '',
    }));
    this.pendingLibrary.set(false);
  }

  private createInitialModel(): AddParticipantModel {
    return {
      type: 'monster',
      name: '',
      maxHitPoints: '',
      placementKind: 'initiative',
      initiative: '',
      dexterity: '',
      tiedDexterity: Object.fromEntries(
        this.characters().map((character) => [character.id, '']),
      ),
      leaderId: '',
    };
  }
}

interface AddParticipantModel {
  type: 'monster' | 'player';
  name: string;
  maxHitPoints: string;
  placementKind: 'initiative' | 'after';
  initiative: string;
  dexterity: string;
  tiedDexterity: Record<string, string>;
  leaderId: string;
}
