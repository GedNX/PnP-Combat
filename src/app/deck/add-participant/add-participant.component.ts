import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import {
  LucideChevronDown,
  LucideSword,
  LucideUserRound,
} from '@lucide/angular';
import { Character } from '../../model/character.model';
import { CharacterService } from '../../shared/character.service';
import { monsterNumberOf, parseHitPoints } from '../../shared/combat-rules';
import {
  LibraryPickerComponent,
  SavedParticipantSelection,
} from '../library-picker/library-picker.component';
import { LibraryTransferComponent } from '../library-transfer/library-transfer.component';

@Component({
  selector: 'app-add-participant',
  imports: [
    LucideChevronDown,
    LucideSword,
    LucideUserRound,
    LibraryPickerComponent,
    LibraryTransferComponent,
  ],
  templateUrl: './add-participant.component.html',
  styleUrl: './add-participant.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddParticipantComponent {
  readonly onFight = input.required<boolean>();
  protected readonly characterService = inject(CharacterService);
  protected readonly characters = this.characterService.characters;
  protected readonly savedMonsters = this.characterService.savedMonsters;
  protected readonly savedPlayers = this.characterService.savedPlayers;
  protected participantType = signal<'monster' | 'player'>('monster');
  protected playerNameConflict = signal<'participant' | 'library' | null>(null);
  protected playerName = signal('');
  protected maxHitPointInput = signal('');
  protected placementKind = signal<'initiative' | 'after'>('initiative');
  protected initiativeInput = signal('');
  protected dexInput = signal('');
  protected tiedDexInputs = signal<Partial<Record<string, string>>>({});
  protected combatPlacement = computed(() =>
    this.characterService.validatePlacement({
      initiative: this.initiativeInput(),
      dexterity: this.dexInput(),
      tiedDexterity: this.tiedDexInputs(),
    }),
  );
  protected leaderKey = signal('');
  protected pendingLibrary = signal(false);
  protected typeOpen = signal(false);

  protected toggleType() {
    this.typeOpen.update((open) => !open);
  }

  protected chooseType(type: 'monster' | 'player') {
    this.participantType.set(type);
    this.typeOpen.set(false);
    this.pendingLibrary.set(false);
    this.updatePlayerNameState();
  }

  protected updatePlayerNameState(name?: string) {
    if (name !== undefined) {
      this.playerName.set(name);
      this.pendingLibrary.set(false);
    }
    this.playerNameConflict.set(
      this.participantType() === 'player'
        ? this.characterService.playerNameConflict(this.playerName())
        : null,
    );
  }

  protected updateMaxHitPointState(value: string) {
    this.maxHitPointInput.set(value);
  }

  protected setPlacementKind(kind: 'initiative' | 'after') {
    this.placementKind.set(kind);
    this.initiativeInput.set('');
    this.dexInput.set('');
    this.tiedDexInputs.set({});
    this.leaderKey.set('');
  }

  protected updateInitiativeInput(value: string) {
    this.initiativeInput.set(value);
    this.dexInput.set('');
    this.tiedDexInputs.set({});
  }

  protected tiedDexterityParticipants() {
    return this.combatPlacement().tiedWithoutDexterity;
  }

  protected setTiedDexterity(key: string, value: string) {
    this.tiedDexInputs.update((inputs) => ({ ...inputs, [key]: value }));
  }

  protected canAddCharacter() {
    const nameValid = this.playerName().trim().length > 0;
    if (!nameValid) return false;
    const isPlayer = this.participantType() === 'player';
    if (
      isPlayer &&
      (this.playerNameConflict() === 'participant' ||
        (this.playerNameConflict() === 'library' && !this.pendingLibrary()))
    )
      return false;
    if (!parseHitPoints(this.maxHitPointInput(), isPlayer).valid) return false;
    if (!this.onFight()) return true;
    if (this.placementKind() === 'after')
      return this.characterService.find(this.leaderKey()) !== undefined;
    return this.combatPlacement().error === null;
  }

  protected createCharacter(
    name: string,
    hitPointValue: string,
    isPlayer: boolean,
  ) {
    if (!name.trim()) return;
    const playerConflict = isPlayer
      ? this.characterService.playerNameConflict(name)
      : null;
    if (
      playerConflict === 'participant' ||
      (playerConflict === 'library' && !this.pendingLibrary())
    ) {
      this.playerName.set(name);
      this.playerNameConflict.set(playerConflict);
      return;
    }
    const hitPoints = parseHitPoints(hitPointValue, isPlayer);
    if (!hitPoints.valid || (this.onFight() && !this.canAddCharacter())) return;
    const character = new Character(name.trim(), hitPoints.value, isPlayer);
    if (this.onFight()) {
      if (this.placementKind() === 'initiative') {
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
          leaderKey: this.leaderKey(),
        });
      }
      this.resetCombatAddForm();
    } else {
      this.characterService.addCharacter(character);
    }
  }

  protected chooseSavedParticipant(selection: SavedParticipantSelection) {
    if (this.onFight()) {
      if (selection.type === 'monster') {
        const monster = this.savedMonsters().find(
          (saved) => saved.name === selection.name,
        );
        if (!monster) return;
        this.participantType.set('monster');
        this.playerName.set(monster.name);
        this.maxHitPointInput.set(String(monster.maxHitPoint));
        this.playerNameConflict.set(null);
      } else {
        const player = this.savedPlayers().find(
          (saved) => saved.name === selection.name,
        );
        if (!player) return;
        this.participantType.set('player');
        this.playerName.set(player.name);
        this.maxHitPointInput.set(
          player.maxHitPoint === null ? '' : String(player.maxHitPoint),
        );
        this.playerNameConflict.set(
          this.characterService.playerNameConflict(player.name),
        );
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
    this.playerName.set('');
    this.maxHitPointInput.set('');
    this.playerNameConflict.set(null);
    this.pendingLibrary.set(false);
    this.initiativeInput.set('');
    this.dexInput.set('');
    this.tiedDexInputs.set({});
    this.leaderKey.set('');
  }
}
