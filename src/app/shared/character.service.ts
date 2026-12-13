import { Injectable, signal } from '@angular/core';
import { Character, MonsterTemplate, PlayerTemplate } from '../model/character.model';
import { CharacterLibraryService, LibraryFormat, LibraryImportMode } from './character-library.service';
import { CharacterStorageService } from './character-storage.service';
import { CombatService } from './combat.service';

export type { LibraryFormat, LibraryImportMode } from './character-library.service';

export type CombatPlacement =
  | {
      kind: 'initiative';
      initiative: number;
      dexterityModifier: number | null;
      tiedDexterity?: Record<string, number>;
    }
  | { kind: 'after'; leaderKey: string };

@Injectable({ providedIn: 'root' })
export class CharacterService {
  private readonly state = signal<Character[]>([]);
  readonly characters = this.state.asReadonly();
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
    this.syncLibrary();
  }

  setCharacters(characters: Character[]): void {
    this.state.set([...characters]);
  }

  private commit(): void {
    this.state.set([...this.state()]);
    this.persistCurrentState();
  }

  sortByInitiative(): void {
    const originalOrder = [...this.characters()];
    const compareInitiative = (a: Character, b: Character) => {
      if (a.initiative === b.initiative) {
        return (b.dexterityModifier ?? 0) - (a.dexterityModifier ?? 0);
      }
      return b.initiative - a.initiative;
    };
    const ordered: Character[] = [];
    const placed = new Set<Character>();

    const appendWithFollowers = (leader: Character) => {
      if (placed.has(leader)) return;
      placed.add(leader);
      ordered.push(leader);
      originalOrder
        .filter((character) => character.followsKey === leader.key)
        .forEach((follower) => {
          follower.initiative = leader.initiative;
          appendWithFollowers(follower);
        });
    };

    const roots = originalOrder
      .filter((character) =>
        !character.followsKey ||
        !originalOrder.some((other) => other.key === character.followsKey) ||
        character.key === character.followsKey,
      )
      .sort(compareInitiative);
    roots.forEach(appendWithFollowers);

    originalOrder
      .filter((character) => !placed.has(character))
      .sort(compareInitiative)
      .forEach(appendWithFollowers);

    this.state.set(ordered);
    this.persistCurrentState();
  }

  find(key: string): Character | undefined {
    return this.characters().find((character) => character.key === key);
  }

  initiativeTies(initiative: number, exclude?: Character): Character[] {
    return this.characters().filter(
      (character) =>
        character !== exclude &&
        character.initiative === initiative &&
        (!character.followsKey || !this.find(character.followsKey)),
    );
  }

  addCharacterInCombat(character: Character, placement: CombatPlacement): void {
    if (placement.kind === 'initiative') {
      if (!Number.isFinite(placement.initiative) || placement.initiative < 0) return;
      character.setInitiative(placement.initiative);
      character.dexterityModifier = placement.dexterityModifier;
      this.initiativeTies(placement.initiative).forEach((tiedCharacter) => {
        const dexterityModifier = placement.tiedDexterity?.[tiedCharacter.key];
        if (typeof dexterityModifier === 'number' && Number.isFinite(dexterityModifier))
          tiedCharacter.dexterityModifier = dexterityModifier;
      });
    } else {
      const leader = this.find(placement.leaderKey);
      if (leader) {
        character.setInitiative(leader.initiative);
        character.followsKey = leader.key;
      }
    }

    this.addCharacter(character);
    this.sortByInitiative();
  }

  resetAfterCombat(): void {
    this.characters().forEach((character) => character.followsKey = null);
    this.setCharacters(this.characters()
      .filter((character) => character.isPlayer)
      .map((player) => {
        player.setInitiative(-1);
        return player;
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base' })));
  }

  beginCombat(): void {
    this.storage.saveCombatSession(this.characters());
    this.storage.savePreparation(this.characters().filter((character) => character.isPlayer));
  }

  finishCombat(): void {
    this.resetAfterCombat();
    this.storage.savePreparation(this.characters());
    this.storage.clearCombatSession();
  }

  persistCurrentState(): void {
    if (this.combat.isOnCombat()) this.storage.saveCombatSession(this.characters());
    else this.storage.savePreparation(this.characters());
  }

  reloadCurrentState(): void {
    this.setCharacters(this.storage.loadCurrentCharacters(this.combat.isOnCombat()));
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
    const updated = characters.filter((participant) => participant !== character);
    if (updated.length !== characters.length) this.commitCharacters(updated);
  }

  updateStatus(character: Character, status: string): void {
    character.status = status;
    this.commit();
  }

  applyDamage(character: Character, amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0 || character.hitPoint === 0) return;
    character.takeDamage(amount);
    this.commit();
  }

  applyHeal(character: Character, amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0 || character.isDead) return;
    character.heal(amount);
    this.commit();
  }

  configureHitPoints(character: Character, maxHitPoint: number | null): void {
    if (
      (maxHitPoint !== null && (!Number.isFinite(maxHitPoint) || maxHitPoint < 0)) ||
      (maxHitPoint === null && !character.isPlayer)
    )
      return;
    character.maxHitPoint = maxHitPoint;
    character.hitPoint = maxHitPoint;
    this.commit();
  }

  setInitiative(character: Character, initiative: number): void {
    const inCombat = this.combat.isOnCombat();
    if (!Number.isFinite(initiative) || (inCombat && initiative < 0)) return;
    if (inCombat && character.initiative !== initiative) character.followsKey = null;
    character.setInitiative(initiative);
    if (inCombat) this.sortByInitiative();
    else this.commit();
  }

  setDexterityModifier(character: Character, dexterityModifier: number | null): void {
    if (dexterityModifier !== null && !Number.isFinite(dexterityModifier)) return;
    character.dexterityModifier = dexterityModifier;
    if (this.combat.isOnCombat()) this.sortByInitiative();
    else this.commit();
  }

  applyInitiativeEdit(
    character: Character,
    initiative: number,
    dexterityModifier: number | null,
    tiedDexterity: Record<string, number>,
  ): void {
    if (!Number.isFinite(initiative) || initiative < 0) return;
    const isUnchangedFollower =
      initiative === character.initiative &&
      character.followsKey !== null &&
      this.find(character.followsKey) !== undefined;
    const ties = isUnchangedFollower ? [] : this.initiativeTies(initiative, character);
    const missingDexterity = ties.filter((tied) => tied.dexterityModifier === null);
    if (
      ties.length > 0 &&
      (dexterityModifier === null ||
        !Number.isFinite(dexterityModifier) ||
        missingDexterity.some((tied) => !Number.isFinite(tiedDexterity[tied.key])))
    )
      return;

    if (character.initiative !== initiative) character.followsKey = null;
    character.setInitiative(initiative);
    if (ties.length > 0) {
      character.dexterityModifier = dexterityModifier;
      missingDexterity.forEach((tied) => {
        tied.dexterityModifier = tiedDexterity[tied.key];
      });
    }
    this.sortByInitiative();
  }

  addSavedMonster(name: string): Character | null { return this.library.createMonster(name); }

  addSavedPlayer(name: string): Character | null {
    if (this.characters().some((character) => character.isPlayer && character.name.toLowerCase() === name.toLowerCase())) return null;
    return this.library.createPlayer(name);
  }

  hasPlayer(name: string): boolean {
    return this.playerNameConflict(name) !== null;
  }

  playerNameConflict(name: string): 'participant' | 'library' | null {
    const normalizedName = name.trim().toLowerCase();
    if (this.characters().some((character) => character.isPlayer && character.name.trim().toLowerCase() === normalizedName)) return 'participant';
    if (this.savedPlayers().some((player) => player.name.trim().toLowerCase() === normalizedName)) return 'library';
    return null;
  }

  exportLibrary(format: LibraryFormat = 'yaml'): string { return this.library.export(format); }

  importLibrary(json: string, mode: LibraryImportMode): boolean {
    const imported = this.library.import(json, mode);
    if (imported) this.syncLibrary();
    return imported;
  }

  private syncLibrary(): void {
    this.savedMonsterState.set([...this.library.savedMonsters]);
    this.savedPlayerState.set([...this.library.savedPlayers]);
  }

  private nextMonsterNumber(): number {
    const numbers = this.characters()
      .filter((character) => !character.isPlayer && character.monsterNumber !== null)
      .map((character) => character.monsterNumber as number);
    return numbers.length === 0 ? 1 : Math.max(...numbers) + 1;
  }

  private commitCharacters(characters: Character[]): void {
    this.state.set([...characters]);
    this.persistCurrentState();
  }
}
