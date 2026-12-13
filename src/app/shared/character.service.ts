import { computed, Injectable, signal } from '@angular/core';
import {
  Character,
  legacyCharacterKey,
  MonsterTemplate,
  PlayerTemplate,
} from '../model/character.model';
import {
  CharacterLibraryService,
  LibraryFormat,
  LibraryImportMode,
} from './character-library.service';
import { CharacterStorageService } from './character-storage.service';
import { CombatService } from './combat.service';
import { parseInitiative, parseOptionalNumber } from './combat-rules';

export type {
  LibraryFormat,
  LibraryImportMode,
} from './character-library.service';

export type CombatPlacement =
  | {
      kind: 'initiative';
      initiative: number;
      dexterityModifier: number | null;
      tiedDexterity?: Record<string, number>;
    }
  | { kind: 'after'; leaderId: string };

export interface PlacementValidation {
  initiative: number | null;
  ties: Character[];
  tiedWithoutDexterity: Character[];
  dexterityModifier: number | null;
  tiedDexterity: Record<string, number>;
  error: 'initiative' | 'dexterity' | null;
}

@Injectable({ providedIn: 'root' })
export class CharacterService {
  private readonly state = signal<Character[]>([]);
  readonly characters = this.state.asReadonly();
  private readonly invalidStoredState = signal(false);
  private readonly rosterWriteError = signal(false);
  private readonly libraryWriteError = signal(false);
  readonly persistenceError = computed(() => {
    if (this.invalidStoredState())
      return 'Gespeicherte Teilnehmerdaten sind ungültig und wurden nicht überschrieben. Sichere oder repariere die gespeicherten Daten vor weiteren Änderungen.';
    if (this.rosterWriteError() || this.combat.hasWriteError())
      return 'Änderungen an Teilnehmern oder dem Kampfstatus konnten nicht gespeichert werden. Eine andere Registerkarte kann neuere Daten enthalten; lade die Anwendung nach der Sicherung neu.';
    if (this.libraryWriteError())
      return 'Bibliotheksänderungen konnten nicht gespeichert werden. Eine andere Registerkarte kann neuere Daten enthalten; lade die Anwendung nach der Sicherung neu.';
    return null;
  });
  private readonly savedMonsterState = signal<MonsterTemplate[]>([]);
  readonly savedMonsters = this.savedMonsterState.asReadonly();
  private readonly savedPlayerState = signal<PlayerTemplate[]>([]);
  readonly savedPlayers = this.savedPlayerState.asReadonly();

  constructor(
    private readonly storage: CharacterStorageService,
    private readonly library: CharacterLibraryService,
    private readonly combat: CombatService,
  ) {
    this.setCharacters(storage.loadCurrentCharacters(combat.isOnCombat()));
    this.invalidStoredState.set(storage.hasInvalidCurrentState);
    const activeId = combat.turnState().activeId;
    const legacyActiveCharacter =
      activeId && !this.find(activeId)
        ? this.characters().find(
            (character) => legacyCharacterKey(character) === activeId,
          )
        : undefined;
    if (activeId && legacyActiveCharacter) {
      if (storage.saveCombatSession(this.characters()))
        combat.replaceActiveId(activeId, legacyActiveCharacter.id);
      else this.rosterWriteError.set(true);
    }
    this.syncLibrary();
  }

  setCharacters(characters: Character[]): void {
    this.state.set([...characters]);
  }

  sortByInitiative(): void {
    this.commitCharacters(this.sorted(this.characters()));
  }

  find(id: string): Character | undefined {
    return this.characters().find((character) => character.id === id);
  }

  initiativeTies(initiative: number, exclude?: Character): Character[] {
    return this.characters().filter(
      (character) =>
        character !== exclude &&
        character.initiative === initiative &&
        (!character.followsId || !this.find(character.followsId)),
    );
  }

  isActiveFollower(character: Character): boolean {
    return (
      character.followsId !== null &&
      this.find(character.followsId) !== undefined
    );
  }

  needsDexterityModifier(character: Character): boolean {
    return (
      character.initiative >= 0 &&
      !this.isActiveFollower(character) &&
      this.initiativeTies(character.initiative, character).length > 0
    );
  }

  placementTies(initiative: number, character?: Character): Character[] {
    if (
      character &&
      initiative === character.initiative &&
      this.isActiveFollower(character)
    )
      return [];
    return this.initiativeTies(initiative, character);
  }

  validatePlacement(input: {
    initiative: string | number | null | undefined;
    dexterity?: string | number | null;
    tiedDexterity?: Record<string, string | number | null | undefined>;
    character?: Character;
  }): PlacementValidation {
    const initiative = parseInitiative(input.initiative);
    const dexterityModifier = parseOptionalNumber(input.dexterity);
    if (initiative === null) {
      return {
        initiative: null,
        ties: [],
        tiedWithoutDexterity: [],
        dexterityModifier,
        tiedDexterity: {},
        error: 'initiative',
      };
    }

    const ties = this.placementTies(initiative, input.character);
    const tiedWithoutDexterity = ties.filter(
      (character) => character.dexterityModifier === null,
    );
    const tiedDexterity: Record<string, number> = {};
    tiedWithoutDexterity.forEach((character) => {
      const value = parseOptionalNumber(input.tiedDexterity?.[character.id]);
      if (value !== null) tiedDexterity[character.id] = value;
    });
    const error =
      ties.length > 0 &&
      (dexterityModifier === null ||
        tiedWithoutDexterity.some(
          (character) => tiedDexterity[character.id] === undefined,
        ))
        ? 'dexterity'
        : null;

    return {
      initiative,
      ties,
      tiedWithoutDexterity,
      dexterityModifier,
      tiedDexterity,
      error,
    };
  }

  addCharacterInCombat(character: Character, placement: CombatPlacement): void {
    const changes: Array<[Character, (participant: Character) => void]> = [];
    if (placement.kind === 'initiative') {
      const validation = this.validatePlacement({
        initiative: placement.initiative,
        dexterity: placement.dexterityModifier,
        tiedDexterity: placement.tiedDexterity,
        character,
      });
      if (validation.error || validation.initiative === null) return;
      character.setInitiative(validation.initiative);
      character.dexterityModifier = validation.dexterityModifier;
      validation.tiedWithoutDexterity.forEach((tiedCharacter) => {
        const dexterityModifier = validation.tiedDexterity[tiedCharacter.id];
        changes.push([
          tiedCharacter,
          (participant) => (participant.dexterityModifier = dexterityModifier),
        ]);
      });
    } else {
      const leader = this.find(placement.leaderId);
      if (leader) {
        character.setInitiative(leader.initiative);
        character.followsId = leader.id;
      }
    }

    if (!character.isPlayer && character.monsterNumber === null)
      character.monsterNumber = this.nextMonsterNumber();
    const characters = this.patch(this.characters(), changes);
    this.library.save(character);
    this.syncLibrary();
    this.commitCharacters(this.sorted([...characters, character]));
  }

  resetAfterCombat(): void {
    const characters = this.patch(
      this.characters(),
      this.characters().map((character) => [
        character,
        (participant: Character) => {
          participant.followsId = null;
          if (participant.isPlayer) participant.setInitiative(-1);
        },
      ]),
    );
    this.state.set(
      characters
        .filter((character) => character.isPlayer)
        .sort((a, b) =>
          a.name.localeCompare(b.name, 'de', { sensitivity: 'base' }),
        ),
    );
  }

  beginCombat(): void {
    if (this.invalidStoredState()) return;
    const sessionSaved = this.storage.saveCombatSession(this.characters());
    const preparationSaved = this.storage.savePreparation(
      this.characters().filter((character) => character.isPlayer),
    );
    this.rosterWriteError.set(!sessionSaved || !preparationSaved);
  }

  finishCombat(): void {
    if (this.invalidStoredState()) return;
    this.resetAfterCombat();
    const preparationSaved = this.storage.savePreparation(this.characters());
    const sessionCleared =
      preparationSaved && this.storage.clearCombatSession();
    this.rosterWriteError.set(!preparationSaved || !sessionCleared);
  }

  persistCurrentState(): boolean {
    if (this.invalidStoredState()) return false;
    const saved = this.combat.isOnCombat()
      ? this.storage.saveCombatSession(this.characters())
      : this.storage.savePreparation(this.characters());
    this.rosterWriteError.set(!saved);
    return saved;
  }

  reloadCurrentState(): void {
    this.setCharacters(
      this.storage.loadCurrentCharacters(this.combat.isOnCombat()),
    );
    this.invalidStoredState.set(this.storage.hasInvalidCurrentState);
    this.rosterWriteError.set(false);
  }

  addCharacter(character: Character): void {
    if (!character.isPlayer && character.monsterNumber === null)
      character.monsterNumber = this.nextMonsterNumber();
    this.state.update((characters) => [...characters, character]);
    this.library.save(character);
    this.syncLibrary();
    this.persistCurrentState();
  }

  remove(character: Character): void {
    const characters = this.characters();
    if (
      this.combat.isOnCombat() &&
      this.combat.turnState().activeId === character.id
    )
      this.combat.nextTurn(characters);
    const updated = characters.filter(
      (participant) => participant !== character,
    );
    if (updated.length !== characters.length) this.commitCharacters(updated);
  }

  updateStatus(character: Character, status: string): void {
    this.commitCharacters(
      this.patch(this.characters(), [
        [character, (participant) => (participant.status = status)],
      ]),
    );
  }

  applyDamage(character: Character, amount: number): Character | undefined {
    if (!Number.isFinite(amount) || amount <= 0 || character.isDefeated)
      return undefined;
    const characters = this.characters();
    const index = characters.indexOf(character);
    if (index < 0) return undefined;
    const updated = this.patch(characters, [
      [character, (participant) => participant.takeDamage(amount)],
    ]);
    this.commitCharacters(updated);
    return updated[index];
  }

  applyHeal(character: Character, amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0 || character.isDead) return;
    this.commitCharacters(
      this.patch(this.characters(), [
        [character, (participant) => participant.heal(amount)],
      ]),
    );
  }

  configureHitPoints(character: Character, maxHitPoint: number | null): void {
    if (
      (maxHitPoint !== null &&
        (!Number.isFinite(maxHitPoint) || maxHitPoint < 0)) ||
      (maxHitPoint === null && !character.isPlayer)
    )
      return;
    this.commitCharacters(
      this.patch(this.characters(), [
        [
          character,
          (participant) => {
            participant.maxHitPoint = maxHitPoint;
            participant.setCurrentHitPoint(maxHitPoint);
          },
        ],
      ]),
    );
  }

  setInitiative(character: Character, initiative: number): void {
    const inCombat = this.combat.isOnCombat();
    if (!Number.isFinite(initiative) || (inCombat && initiative < 0)) return;
    const updated = this.patch(this.characters(), [
      [
        character,
        (participant) => {
          if (inCombat && participant.initiative !== initiative)
            participant.followsId = null;
          participant.setInitiative(initiative);
        },
      ],
    ]);
    this.commitCharacters(inCombat ? this.sorted(updated) : updated);
  }

  setDexterityModifier(
    character: Character,
    dexterityModifier: number | null,
  ): void {
    if (dexterityModifier !== null && !Number.isFinite(dexterityModifier))
      return;
    const updated = this.patch(this.characters(), [
      [
        character,
        (participant) => (participant.dexterityModifier = dexterityModifier),
      ],
    ]);
    this.commitCharacters(
      this.combat.isOnCombat() ? this.sorted(updated) : updated,
    );
  }

  applyInitiativeEdit(
    character: Character,
    initiative: number,
    dexterityModifier: number | null,
    tiedDexterity: Record<string, number>,
  ): void {
    const validation = this.validatePlacement({
      initiative,
      dexterity: dexterityModifier,
      tiedDexterity,
      character,
    });
    if (validation.error || validation.initiative === null) return;

    const changes: Array<[Character, (participant: Character) => void]> = [
      [
        character,
        (participant) => {
          if (participant.initiative !== validation.initiative)
            participant.followsId = null;
          participant.setInitiative(validation.initiative as number);
          if (validation.ties.length > 0)
            participant.dexterityModifier = validation.dexterityModifier;
        },
      ],
    ];
    if (validation.ties.length > 0) {
      validation.tiedWithoutDexterity.forEach((tied) => {
        changes.push([
          tied,
          (participant) =>
            (participant.dexterityModifier = validation.tiedDexterity[tied.id]),
        ]);
      });
    }
    this.commitCharacters(this.sorted(this.patch(this.characters(), changes)));
  }

  addSavedMonster(name: string): Character | null {
    return this.library.createMonster(name);
  }

  addSavedPlayer(name: string): Character | null {
    const normalizedName = name.trim().toLowerCase();
    if (
      this.characters().some(
        (character) =>
          character.isPlayer &&
          character.name.trim().toLowerCase() === normalizedName,
      )
    )
      return null;
    return this.library.createPlayer(normalizedName);
  }

  hasPlayer(name: string): boolean {
    return this.playerNameConflict(name) !== null;
  }

  playerNameConflict(name: string): 'participant' | 'library' | null {
    const normalizedName = name.trim().toLowerCase();
    if (
      this.characters().some(
        (character) =>
          character.isPlayer &&
          character.name.trim().toLowerCase() === normalizedName,
      )
    )
      return 'participant';
    if (
      this.savedPlayers().some(
        (player) => player.name.trim().toLowerCase() === normalizedName,
      )
    )
      return 'library';
    return null;
  }

  exportLibrary(format: LibraryFormat = 'yaml'): string {
    return this.library.export(format);
  }

  importLibrary(json: string, mode: LibraryImportMode): boolean {
    const imported = this.library.import(json, mode);
    this.syncLibrary();
    return imported;
  }

  private syncLibrary(): void {
    this.savedMonsterState.set([...this.library.savedMonsters]);
    this.savedPlayerState.set([...this.library.savedPlayers]);
    this.libraryWriteError.set(this.library.hasWriteError);
  }

  private nextMonsterNumber(): number {
    const numbers = this.characters()
      .filter(
        (character) => !character.isPlayer && character.monsterNumber !== null,
      )
      .map((character) => character.monsterNumber as number);
    return numbers.length === 0 ? 1 : Math.max(...numbers) + 1;
  }

  private sorted(characters: Character[]): Character[] {
    const originalOrder = [...characters];
    const replacements = new Map<Character, Character>();
    const current = (character: Character) =>
      replacements.get(character) ?? character;
    const compareInitiative = (a: Character, b: Character) => {
      const currentA = current(a);
      const currentB = current(b);
      if (currentA.initiative === currentB.initiative)
        return (
          (currentB.dexterityModifier ?? 0) - (currentA.dexterityModifier ?? 0)
        );
      return currentB.initiative - currentA.initiative;
    };
    const ordered: Character[] = [];
    const placed = new Set<Character>();

    const appendWithFollowers = (leaderOriginal: Character) => {
      if (placed.has(leaderOriginal)) return;
      placed.add(leaderOriginal);
      const leader = current(leaderOriginal);
      ordered.push(leader);
      originalOrder
        .filter((character) => character.followsId === leader.id)
        .forEach((follower) => {
          const currentFollower = current(follower);
          if (currentFollower.initiative !== leader.initiative) {
            const updatedFollower = currentFollower.clone();
            updatedFollower.initiative = leader.initiative;
            replacements.set(follower, updatedFollower);
          }
          appendWithFollowers(follower);
        });
    };

    const roots = originalOrder
      .filter(
        (character) =>
          !character.followsId ||
          !originalOrder.some((other) => other.id === character.followsId) ||
          character.id === character.followsId,
      )
      .sort(compareInitiative);
    roots.forEach(appendWithFollowers);
    originalOrder
      .filter((character) => !placed.has(character))
      .sort(compareInitiative)
      .forEach(appendWithFollowers);
    return ordered;
  }

  private patch(
    characters: Character[],
    changes: Array<[Character, (participant: Character) => void]>,
  ): Character[] {
    const replacements = new Map<Character, Character>();
    changes.forEach(([original, update]) => {
      if (!characters.includes(original)) return;
      let updated = replacements.get(original);
      if (!updated) {
        updated = original.clone();
        replacements.set(original, updated);
      }
      update(updated);
    });
    return characters.map(
      (character) => replacements.get(character) ?? character,
    );
  }

  private commitCharacters(characters: Character[]): void {
    this.state.set([...characters]);
    this.persistCurrentState();
  }
}
