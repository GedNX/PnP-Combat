import { Injectable } from '@angular/core';
import {
  Character,
  createCharacterId,
  legacyCharacterKey,
  MonsterTemplate,
  PlayerTemplate,
} from '../model/character.model';
import { BrowserStorageService, STORAGE_KEYS } from './browser-storage.service';

@Injectable({ providedIn: 'root' })
export class CharacterStorageService {
  private readonly snapshots = new Map<string, string | null>();
  private invalidCurrentState = false;
  private invalidLibraryRecord = false;

  constructor(private readonly storage: BrowserStorageService) {}

  get hasInvalidCurrentState(): boolean {
    return this.invalidCurrentState;
  }

  loadLibrary(): { monsters: MonsterTemplate[]; players: PlayerTemplate[] } {
    const raw = this.storage.readText(STORAGE_KEYS.library);
    if (!this.snapshots.has(STORAGE_KEYS.library))
      this.snapshots.set(STORAGE_KEYS.library, raw);
    if (raw !== null) {
      try {
        const stored = JSON.parse(raw) as {
          monsters?: unknown;
          players?: unknown;
        };
        if (!Array.isArray(stored?.monsters) || !Array.isArray(stored?.players))
          throw new Error('Invalid library record');
        this.invalidLibraryRecord = false;
        return {
          monsters: stored.monsters
            .filter(this.isMonsterTemplate)
            .map(({ name, maxHitPoint }) => ({
              name: name.trim(),
              maxHitPoint,
            })),
          players: stored.players
            .filter(this.isPlayerTemplate)
            .map(({ name, maxHitPoint }) => ({
              name: name.trim(),
              maxHitPoint,
            })),
        };
      } catch {
        this.invalidLibraryRecord = true;
        return { monsters: [], players: [] };
      }
    }
    this.invalidLibraryRecord = false;
    return {
      monsters: this.readLegacyTemplates(
        STORAGE_KEYS.monsters,
        this.isMonsterTemplate,
      ).map(({ name, maxHitPoint }) => ({ name: name.trim(), maxHitPoint })),
      players: this.readLegacyTemplates(
        STORAGE_KEYS.players,
        this.isPlayerTemplate,
      ).map(({ name, maxHitPoint }) => ({ name: name.trim(), maxHitPoint })),
    };
  }

  loadMonsters(): MonsterTemplate[] {
    return this.loadLibrary().monsters;
  }

  saveMonsters(monsters: MonsterTemplate[]): boolean {
    return this.saveLibrary(monsters, this.loadLibrary().players);
  }

  loadPlayers(): PlayerTemplate[] {
    return this.loadLibrary().players;
  }

  savePlayers(players: PlayerTemplate[]): boolean {
    return this.saveLibrary(this.loadLibrary().monsters, players);
  }

  saveLibrary(monsters: MonsterTemplate[], players: PlayerTemplate[]): boolean {
    if (this.invalidLibraryRecord) return false;
    const key = STORAGE_KEYS.library;
    const expected = this.snapshots.has(key)
      ? this.snapshots.get(key)!
      : this.storage.readText(key);
    const value = {
      monsters: monsters.map(({ name, maxHitPoint }) => ({
        name: name.trim(),
        maxHitPoint,
      })),
      players: players.map(({ name, maxHitPoint }) => ({
        name: name.trim(),
        maxHitPoint,
      })),
    };
    if (!this.storage.writeIfUnchanged(key, expected, value)) return false;
    this.snapshots.set(key, JSON.stringify(value));
    return true;
  }

  loadCurrentCharacters(combatActive: boolean): Character[] {
    this.invalidCurrentState = false;
    if (combatActive) {
      const session = this.loadCharacters(STORAGE_KEYS.session);
      if (session.status === 'valid') return session.characters;
      if (session.status === 'invalid') {
        this.invalidCurrentState = true;
        return [];
      }
    }
    const preparation = this.loadCharacters(STORAGE_KEYS.preparation);
    if (preparation.status === 'invalid') {
      this.invalidCurrentState = true;
      return [];
    }
    return preparation.status === 'valid' ? preparation.characters : [];
  }

  savePreparation(characters: Character[]): boolean {
    return this.saveSnapshot(STORAGE_KEYS.preparation, characters);
  }

  saveCombatSession(characters: Character[]): boolean {
    return this.saveSnapshot(STORAGE_KEYS.session, characters);
  }

  clearCombatSession(): boolean {
    const key = STORAGE_KEYS.session;
    const expected = this.snapshots.has(key)
      ? this.snapshots.get(key)!
      : this.storage.readText(key);
    if (this.storage.readText(key) !== expected || !this.storage.remove(key))
      return false;
    this.snapshots.set(key, null);
    return true;
  }

  private loadCharacters(
    storageKey: string,
  ):
    | { status: 'valid'; characters: Character[] }
    | { status: 'missing' | 'invalid'; characters: [] } {
    const raw = this.storage.readText(storageKey);
    this.snapshots.set(storageKey, raw);
    if (raw === null) return { status: 'missing', characters: [] };
    let stored: unknown;
    try {
      stored = JSON.parse(raw);
    } catch {
      return { status: 'invalid', characters: [] };
    }
    if (!Array.isArray(stored)) return { status: 'invalid', characters: [] };

    const valid = stored.every(
      (item) =>
        item !== null &&
        typeof item === 'object' &&
        typeof item?.name === 'string' &&
        item.name.trim().length > 0 &&
        typeof item.isPlayer === 'boolean' &&
        (item.maxHitPoint === null ||
          (Number.isFinite(item.maxHitPoint) && item.maxHitPoint >= 0)),
    );
    if (!valid) return { status: 'invalid', characters: [] };

    const usedMonsterNumbers = new Set<number>();
    const usedIds = new Set<string>();
    let nextMonsterNumber = 1;
    const characters = stored.map((item) => {
      let monsterNumber =
        typeof item.monsterNumber === 'number' &&
        Number.isInteger(item.monsterNumber) &&
        item.monsterNumber > 0
          ? item.monsterNumber
          : null;
      if (!item.isPlayer) {
        while (
          monsterNumber === null ||
          usedMonsterNumbers.has(monsterNumber)
        ) {
          monsterNumber = nextMonsterNumber++;
        }
        usedMonsterNumbers.add(monsterNumber);
        nextMonsterNumber = Math.max(nextMonsterNumber, monsterNumber + 1);
      } else {
        monsterNumber = null;
      }
      let id =
        typeof item.id === 'string' &&
        item.id.trim().length > 0 &&
        !usedIds.has(item.id)
          ? item.id
          : createCharacterId();
      while (usedIds.has(id)) id = createCharacterId();
      usedIds.add(id);
      const character = new Character(
        item.name,
        item.maxHitPoint,
        item.isPlayer,
        item.dexterityModifier ?? null,
        monsterNumber,
        id,
      );
      character.initiative =
        typeof item.initiative === 'number' ? item.initiative : -1;
      character.status = typeof item.status === 'string' ? item.status : '';
      character.setCurrentHitPoint(item.currentHitPoint ?? item.maxHitPoint);
      return character;
    });
    const idsByLegacyKey = new Map<string, string>();
    characters.forEach((character) => {
      const legacyKey = legacyCharacterKey(character);
      if (!idsByLegacyKey.has(legacyKey))
        idsByLegacyKey.set(legacyKey, character.id);
    });
    const normalized = characters.map((character, index) => {
      const item = stored[index];
      character.followsId =
        typeof item.followsId === 'string' && item.followsId.trim().length > 0
          ? item.followsId
          : typeof item.followsKey === 'string'
            ? (idsByLegacyKey.get(item.followsKey) ?? null)
            : null;
      return character;
    });
    return { status: 'valid', characters: normalized };
  }

  private saveSnapshot(key: string, value: unknown): boolean {
    const expected = this.snapshots.has(key)
      ? this.snapshots.get(key)!
      : this.storage.readText(key);
    if (!this.storage.writeIfUnchanged(key, expected, value)) return false;
    this.snapshots.set(key, JSON.stringify(value));
    return true;
  }

  private readLegacyTemplates<T>(
    key: string,
    isTemplate: (value: unknown) => value is T,
  ): T[] {
    const raw = this.storage.readText(key);
    if (raw === null) return [];
    try {
      const stored: unknown = JSON.parse(raw);
      return Array.isArray(stored) ? stored.filter(isTemplate) : [];
    } catch {
      return [];
    }
  }

  private isMonsterTemplate(value: unknown): value is MonsterTemplate {
    const monster = value as MonsterTemplate;
    return (
      typeof monster?.name === 'string' &&
      monster.name.trim().length > 0 &&
      Number.isFinite(monster.maxHitPoint) &&
      monster.maxHitPoint >= 0
    );
  }

  private isPlayerTemplate(value: unknown): value is PlayerTemplate {
    const player = value as PlayerTemplate;
    return (
      typeof player?.name === 'string' &&
      player.name.trim().length > 0 &&
      (player.maxHitPoint === null ||
        (Number.isFinite(player.maxHitPoint) && player.maxHitPoint >= 0))
    );
  }
}
