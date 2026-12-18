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
  private legacyStoragesMigrationComplete = false;
  private lastAutomaticEndCharacterName: string | null = null;
  private lastAutomaticEndCharacterType: 'player' | 'monster' | null = null;

  constructor(private readonly storage: BrowserStorageService) {}

  get hasInvalidCurrentState(): boolean {
    return this.invalidCurrentState;
  }

  get automaticEndCharacterName(): string | null {
    return this.lastAutomaticEndCharacterName;
  }

  get automaticEndCharacterType(): 'player' | 'monster' | null {
    return this.lastAutomaticEndCharacterType;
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
          legacyPlayersMigrated?: unknown;
          legacyStoragesMigrated?: unknown;
        };
        if (!Array.isArray(stored?.monsters) || !Array.isArray(stored?.players))
          throw new Error('Invalid library record');
        this.invalidLibraryRecord = false;
        const players = stored.players
          .filter(this.isPlayerTemplate)
          .map(({ name, isAlive }) => ({
            name: name.trim(),
            isAlive: isAlive ?? true,
          }));
        const library = {
          monsters: stored.monsters
            .filter(this.isMonsterTemplate)
            .map(({ name, maxHitPoint }) => ({
              name: name.trim(),
              maxHitPoint,
            })),
          players,
        };
        if (stored.legacyStoragesMigrated === true) {
          this.legacyStoragesMigrationComplete = true;
          return library;
        }
        return this.migrateLegacyLibrary(
          library,
          raw,
          stored.legacyPlayersMigrated === true,
        );
      } catch {
        this.invalidLibraryRecord = true;
        return { monsters: [], players: [] };
      }
    }
    this.invalidLibraryRecord = false;
    return this.migrateLegacyLibrary(
      { monsters: [], players: [] },
      null,
      false,
    );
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
      players: players.map(({ name, isAlive }) => ({
        name: name.trim(),
        isAlive,
      })),
      legacyPlayersMigrated: true,
      ...(this.legacyStoragesMigrationComplete
        ? { legacyStoragesMigrated: true }
        : {}),
    };
    if (!this.storage.writeIfUnchanged(key, expected, value)) return false;
    this.snapshots.set(key, JSON.stringify(value));
    return true;
  }

  loadCurrentCharacters(combatActive: boolean): Character[] {
    this.invalidCurrentState = false;
    this.lastAutomaticEndCharacterName = null;
    this.lastAutomaticEndCharacterType = null;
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

  saveCombatSession(
    characters: Character[],
    automaticEndCharacterName: string | null = this
      .lastAutomaticEndCharacterName,
    automaticEndCharacterType: 'player' | 'monster' | null = this
      .lastAutomaticEndCharacterType,
  ): boolean {
    const value = automaticEndCharacterName
      ? {
          characters,
          automaticEndCharacterName,
          ...(automaticEndCharacterType === 'monster'
            ? { automaticEndCharacterType }
            : {}),
        }
      : characters;
    if (!this.saveSnapshot(STORAGE_KEYS.session, value)) return false;
    this.lastAutomaticEndCharacterName = automaticEndCharacterName;
    this.lastAutomaticEndCharacterType = automaticEndCharacterName
      ? (automaticEndCharacterType ?? 'player')
      : null;
    return true;
  }

  clearCombatSession(): boolean {
    const key = STORAGE_KEYS.session;
    const expected = this.snapshots.has(key)
      ? this.snapshots.get(key)!
      : this.storage.readText(key);
    if (this.storage.readText(key) !== expected || !this.storage.remove(key))
      return false;
    this.snapshots.set(key, null);
    this.lastAutomaticEndCharacterName = null;
    this.lastAutomaticEndCharacterType = null;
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
    let storedCharacters = stored;
    if (
      storageKey === STORAGE_KEYS.session &&
      stored !== null &&
      typeof stored === 'object' &&
      !Array.isArray(stored)
    ) {
      const session = stored as {
        characters?: unknown;
        automaticEndCharacterName?: unknown;
        automaticEndCharacterType?: unknown;
      };
      if (
        !Array.isArray(session.characters) ||
        typeof session.automaticEndCharacterName !== 'string' ||
        session.automaticEndCharacterName.trim().length === 0 ||
        (session.automaticEndCharacterType !== undefined &&
          session.automaticEndCharacterType !== 'player' &&
          session.automaticEndCharacterType !== 'monster')
      )
        return { status: 'invalid', characters: [] };
      storedCharacters = session.characters;
      this.lastAutomaticEndCharacterName =
        session.automaticEndCharacterName.trim();
      this.lastAutomaticEndCharacterType =
        session.automaticEndCharacterType === 'monster' ? 'monster' : 'player';
    }
    if (!Array.isArray(storedCharacters))
      return { status: 'invalid', characters: [] };

    const valid = storedCharacters.every(
      (item) =>
        item !== null &&
        typeof item === 'object' &&
        typeof item?.name === 'string' &&
        item.name.trim().length > 0 &&
        typeof item.isPlayer === 'boolean' &&
        (item.isFled === undefined || typeof item.isFled === 'boolean') &&
        (item.isPlayer ||
          item.maxHitPoint === null ||
          (Number.isFinite(item.maxHitPoint) && item.maxHitPoint >= 0)) &&
        (!item.isPlayer ||
          item.playerState === undefined ||
          this.isPlayerState(item.playerState)),
    );
    if (!valid) return { status: 'invalid', characters: [] };

    const usedMonsterNumbers = new Set<number>();
    const usedIds = new Set<string>();
    let nextMonsterNumber = 1;
    const characters = storedCharacters.map((item) => {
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
        item.isPlayer ? null : item.maxHitPoint,
        item.isPlayer,
        item.dexterityModifier ?? null,
        monsterNumber,
        id,
      );
      character.initiative =
        typeof item.initiative === 'number' ? item.initiative : -1;
      character.status = typeof item.status === 'string' ? item.status : '';
      character.isFled = item.isFled === true;
      if (item.isPlayer) {
        character.playerState = item.playerState ?? 'normal';
        character.setCurrentHitPoint(null);
      } else {
        character.setCurrentHitPoint(item.currentHitPoint ?? item.maxHitPoint);
      }
      return character;
    });
    const idsByLegacyKey = new Map<string, string>();
    characters.forEach((character) => {
      const legacyKey = legacyCharacterKey(character);
      if (!idsByLegacyKey.has(legacyKey))
        idsByLegacyKey.set(legacyKey, character.id);
    });
    const normalized = characters.map((character, index) => {
      const item = storedCharacters[index];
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

  private migrateLegacyLibrary(
    current: { monsters: MonsterTemplate[]; players: PlayerTemplate[] },
    expectedLibrary: string | null,
    legacyPlayersMigrated: boolean,
  ): { monsters: MonsterTemplate[]; players: PlayerTemplate[] } {
    const monsterRaw = this.storage.readText(STORAGE_KEYS.monsters);
    const playerRaw = this.storage.readText(STORAGE_KEYS.players);
    const previousPlayerRaw = this.storage.readText(STORAGE_KEYS.legacyPlayers);
    const legacyMonsters = this.parseLegacyTemplates(
      monsterRaw,
      this.isMonsterTemplate,
    );
    const legacyPlayers = legacyPlayersMigrated
      ? { templates: [], safeToRemove: true }
      : this.parseLegacyTemplates(playerRaw, this.isPlayerTemplate);
    const previousLegacyPlayers = legacyPlayersMigrated
      ? { templates: [], safeToRemove: true }
      : this.parseLegacyTemplates(previousPlayerRaw, this.isPlayerTemplate);
    const monsters = this.mergeMissingTemplates(
      current.monsters,
      legacyMonsters.templates.map(({ name, maxHitPoint }) => ({
        name: name.trim(),
        maxHitPoint,
      })),
    );
    const players = this.mergeMissingTemplates(
      current.players,
      [...legacyPlayers.templates, ...previousLegacyPlayers.templates].map(
        ({ name, isAlive }) => ({
          name: name.trim(),
          isAlive: isAlive ?? true,
        }),
      ),
    );
    const value = {
      monsters,
      players,
      ...(legacyPlayersMigrated ? { legacyPlayersMigrated: true } : {}),
    };
    const key = STORAGE_KEYS.library;
    if (!this.storage.writeIfUnchanged(key, expectedLibrary, value))
      return { monsters, players };

    const writtenLibrary = JSON.stringify(value);
    this.snapshots.set(key, writtenLibrary);
    const legacySources = [
      {
        key: STORAGE_KEYS.monsters,
        raw: monsterRaw,
        safeToRemove: legacyMonsters.safeToRemove,
      },
      {
        key: STORAGE_KEYS.players,
        raw: playerRaw,
        safeToRemove: legacyPlayers.safeToRemove,
      },
      {
        key: STORAGE_KEYS.legacyPlayers,
        raw: previousPlayerRaw,
        safeToRemove: previousLegacyPlayers.safeToRemove,
      },
    ];
    for (const source of legacySources) {
      if (
        source.raw !== null &&
        source.safeToRemove &&
        !this.storage.removeIfUnchanged(source.key, source.raw)
      )
        return { monsters, players };
    }

    const migratedLibrary = {
      ...value,
      legacyPlayersMigrated: true,
      legacyStoragesMigrated: true,
    };
    if (!this.storage.writeIfUnchanged(key, writtenLibrary, migratedLibrary))
      return { monsters, players };
    this.snapshots.set(key, JSON.stringify(migratedLibrary));
    this.legacyStoragesMigrationComplete = true;
    return { monsters, players };
  }

  private parseLegacyTemplates<T>(
    raw: string | null,
    isTemplate: (value: unknown) => value is T,
  ): { templates: T[]; safeToRemove: boolean } {
    if (raw === null) return { templates: [], safeToRemove: true };
    try {
      const stored: unknown = JSON.parse(raw);
      if (!Array.isArray(stored)) return { templates: [], safeToRemove: false };
      return {
        templates: stored.filter(isTemplate),
        safeToRemove: stored.every(isTemplate),
      };
    } catch {
      return { templates: [], safeToRemove: false };
    }
  }

  private mergeMissingTemplates<T extends { name: string }>(
    current: T[],
    legacy: T[],
  ): T[] {
    const names = new Set(current.map(({ name }) => name.trim().toLowerCase()));
    const merged = [...current];
    legacy.forEach((template) => {
      const name = template.name.trim();
      const normalizedName = name.toLowerCase();
      if (names.has(normalizedName)) return;
      names.add(normalizedName);
      merged.push({ ...template, name });
    });
    return merged;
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
    const player = value as PlayerTemplate & { isAlive?: unknown };
    return (
      typeof player?.name === 'string' &&
      player.name.trim().length > 0 &&
      (player.isAlive === undefined || typeof player.isAlive === 'boolean')
    );
  }

  private isPlayerState(value: unknown): value is Character['playerState'] {
    return (
      value === 'normal' ||
      value === 'dying' ||
      value === 'stable' ||
      value === 'dead'
    );
  }
}
