import { Injectable } from '@angular/core';
import { Character } from '../model/character.model';
import { CharacterLibraryService, LibraryFormat, LibraryImportMode } from './character-library.service';
import { CharacterStorageService } from './character-storage.service';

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
  characters: Character[] = [];

  constructor(
    private readonly storage: CharacterStorageService,
    private readonly library: CharacterLibraryService,
  ) {
    this.characters = storage.loadCurrentCharacters();
  }

  get savedMonsters() { return this.library.savedMonsters; }
  get savedPlayers() { return this.library.savedPlayers; }

  sortByInitiative(): void {
    const originalOrder = [...this.characters];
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

    this.characters.splice(0, this.characters.length, ...ordered);
  }

  find(key: string): Character | undefined {
    return this.characters.find((character) => character.key === key);
  }

  initiativeTies(initiative: number, exclude?: Character): Character[] {
    return this.characters.filter(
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
    this.persistCurrentState();
  }

  resetAfterCombat(): void {
    this.characters.forEach((character) => character.followsKey = null);
    this.characters = this.characters
      .filter((character) => character.isPlayer)
      .map((player) => {
        player.setInitiative(-1);
        return player;
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base' }));
  }

  beginCombat(): void {
    this.storage.saveCombatSession(this.characters);
    this.storage.savePreparation(this.characters.filter((character) => character.isPlayer));
  }

  finishCombat(): void {
    this.resetAfterCombat();
    this.storage.savePreparation(this.characters);
    this.storage.clearCombatSession();
  }

  persistCurrentState(): void {
    if (this.storage.isCombatActive()) this.storage.saveCombatSession(this.characters);
    else this.storage.savePreparation(this.characters);
  }

  reloadCurrentState(): void {
    this.characters = this.storage.loadCurrentCharacters();
  }

  addCharacter(character: Character): void {
    if (!character.isPlayer && character.monsterNumber === null)
      character.monsterNumber = this.nextMonsterNumber();
    this.characters.push(character);
    this.library.save(character);
    this.persistCurrentState();
  }

  addSavedMonster(name: string): Character | null { return this.library.createMonster(name); }

  addSavedPlayer(name: string): Character | null {
    if (this.characters.some((character) => character.isPlayer && character.name.toLowerCase() === name.toLowerCase())) return null;
    return this.library.createPlayer(name);
  }

  hasPlayer(name: string): boolean {
    return this.playerNameConflict(name) !== null;
  }

  playerNameConflict(name: string): 'participant' | 'library' | null {
    const normalizedName = name.trim().toLowerCase();
    if (this.characters.some((character) => character.isPlayer && character.name.trim().toLowerCase() === normalizedName)) return 'participant';
    if (this.savedPlayers.some((player) => player.name.trim().toLowerCase() === normalizedName)) return 'library';
    return null;
  }

  exportLibrary(format: LibraryFormat = 'yaml'): string { return this.library.export(format); }

  importLibrary(json: string, mode: LibraryImportMode): boolean {
    return this.library.import(json, mode);
  }

  private nextMonsterNumber(): number {
    const numbers = this.characters
      .filter((character) => !character.isPlayer && character.monsterNumber !== null)
      .map((character) => character.monsterNumber as number);
    return numbers.length === 0 ? 1 : Math.max(...numbers) + 1;
  }
}
