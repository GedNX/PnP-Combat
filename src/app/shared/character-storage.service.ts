import { Injectable } from '@angular/core';
import {
  Character,
  createCharacterId,
  EncounterMonster,
  EncounterTemplate,
  legacyCharacterKey,
  LibraryPreparationState,
  MonsterTemplate,
  PlayerTemplate,
} from '../model/character.model';
import { BrowserStorageService, STORAGE_KEYS } from './browser-storage.service';
import {
  isMonsterTemplate,
  isPlayerTemplate,
  normalizeLibraryName,
} from './library-rules';

@Injectable({ providedIn: 'root' })
export class CharacterStorageService {
  private readonly snapshots = new Map<string, string | null>();
  private invalidCurrentState = false;
  private invalidLibraryRecord = false;
  private invalidLibraryPreparationState = false;
  private cachedLibraryPreparationState: LibraryPreparationState | null = null;
  private legacyStoragesMigrationComplete = false;
  private lastAutomaticEndCharacterName: string | null = null;
  private lastAutomaticEndCharacterType: 'player' | 'monster' | null = null;

  constructor(private readonly storage: BrowserStorageService) {}

  get hasInvalidCurrentState(): boolean {
    return this.invalidCurrentState;
  }

  get hasInvalidLibraryPreparationState(): boolean {
    return this.invalidLibraryPreparationState;
  }

  get automaticEndCharacterName(): string | null {
    return this.lastAutomaticEndCharacterName;
  }

  get automaticEndCharacterType(): 'player' | 'monster' | null {
    return this.lastAutomaticEndCharacterType;
  }

  loadLibrary(refresh = false): {
    monsters: MonsterTemplate[];
    players: PlayerTemplate[];
  } {
    const state = this.loadLibraryPreparationState(refresh);
    if (state) return { monsters: state.monsters, players: state.players };
    if (this.invalidLibraryPreparationState)
      return { monsters: [], players: [] };
    return this.loadLegacyLibrary();
  }

  loadLibraryPreparationState(refresh = false): LibraryPreparationState | null {
    if (!refresh && this.cachedLibraryPreparationState)
      return this.cloneState(this.cachedLibraryPreparationState);
    const state = this.loadOrMigrateLibraryPreparationState();
    return state ? this.cloneState(state) : null;
  }

  loadLibraryPreparationSnapshot(): {
    state: LibraryPreparationState;
    snapshot: string;
  } | null {
    const key = STORAGE_KEYS.libraryPreparation;
    const raw = this.storage.readText(key);
    if (raw !== null) {
      const state = this.parseLibraryPreparationState(raw);
      this.invalidLibraryPreparationState = state === null;
      if (!state) {
        this.invalidLibraryRecord = true;
        this.invalidCurrentState = true;
        return null;
      }
      return { state, snapshot: raw };
    }
    const state = this.loadLibraryPreparationState(true);
    const snapshot = this.snapshots.get(key);
    return !state || typeof snapshot !== 'string' ? null : { state, snapshot };
  }

  saveLibraryPreparationState(
    state: LibraryPreparationState,
    expectedSnapshot?: string | null,
  ): boolean {
    if (!this.isValidLibraryPreparationState(state)) return false;
    const key = STORAGE_KEYS.libraryPreparation;
    const expected =
      expectedSnapshot === undefined
        ? this.snapshots.has(key)
          ? this.snapshots.get(key)!
          : this.storage.readText(key)
        : expectedSnapshot;
    const value = this.normalizeLibraryPreparationState(state);
    if (!this.storage.writeIfUnchanged(key, expected, value)) return false;
    this.snapshots.set(key, JSON.stringify(value));
    this.cachedLibraryPreparationState = this.cloneState(value);
    this.invalidLibraryPreparationState = false;
    this.invalidLibraryRecord = false;
    return true;
  }

  private loadLegacyLibrary(): {
    monsters: MonsterTemplate[];
    players: PlayerTemplate[];
  } {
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
        if (
          !Array.isArray(stored?.monsters) ||
          !stored.monsters.every(isMonsterTemplate) ||
          !Array.isArray(stored?.players) ||
          !stored.players.every(isPlayerTemplate)
        )
          throw new Error('Invalid library record');
        this.invalidLibraryRecord = false;
        const players = stored.players
          .filter(isPlayerTemplate)
          .map(({ name, isAlive }) => ({
            name: name.trim(),
            isAlive: isAlive ?? true,
          }));
        const library = {
          monsters: stored.monsters
            .filter(isMonsterTemplate)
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
    const state = this.cachedLibraryPreparationState
      ? this.cloneState(this.cachedLibraryPreparationState)
      : this.loadLibraryPreparationState();
    if (!state || this.invalidLibraryRecord) return false;
    return this.saveLibraryPreparationState({
      ...state,
      monsters: monsters.map(({ name, maxHitPoint }) => ({
        name: name.trim(),
        maxHitPoint,
      })),
      players: players.map(({ name, isAlive }) => ({
        name: name.trim(),
        isAlive,
      })),
    });
  }

  loadCurrentCharacters(combatActive: boolean, refresh = false): Character[] {
    this.invalidCurrentState = false;
    this.lastAutomaticEndCharacterName = null;
    this.lastAutomaticEndCharacterType = null;
    const libraryPreparation = this.loadLibraryPreparationState(refresh);
    if (combatActive) {
      const session = this.loadCharacters(STORAGE_KEYS.session);
      if (session.status === 'valid') return session.characters;
      if (session.status === 'invalid') {
        this.invalidCurrentState = true;
        return [];
      }
    }
    if (libraryPreparation) return libraryPreparation.preparation;
    if (this.invalidCurrentState) {
      this.invalidCurrentState = true;
      return [];
    }
    const preparation = this.loadCharacters(STORAGE_KEYS.preparation);
    if (preparation.status === 'invalid') {
      this.invalidCurrentState = true;
      return [];
    }
    return preparation.status === 'valid' ? preparation.characters : [];
  }

  savePreparation(characters: Character[]): boolean {
    const state = this.cachedLibraryPreparationState
      ? this.cloneState(this.cachedLibraryPreparationState)
      : this.loadLibraryPreparationState();
    if (!state) return false;
    return this.saveLibraryPreparationState({
      ...state,
      preparation: characters,
    });
  }

  private loadOrMigrateLibraryPreparationState(): LibraryPreparationState | null {
    const key = STORAGE_KEYS.libraryPreparation;
    const raw = this.storage.readText(key);
    if (raw !== null) {
      this.snapshots.set(key, raw);
      const state = this.parseLibraryPreparationState(raw);
      this.invalidLibraryPreparationState = state === null;
      if (!state) {
        this.cachedLibraryPreparationState = null;
        this.invalidLibraryRecord = true;
        this.invalidCurrentState = true;
      } else {
        this.cachedLibraryPreparationState = this.cloneState(state);
        if (
          !this.legacyStoragesMigrationComplete &&
          [
            STORAGE_KEYS.library,
            STORAGE_KEYS.monsters,
            STORAGE_KEYS.players,
            STORAGE_KEYS.legacyPlayers,
          ].some((legacyKey) => this.storage.readText(legacyKey) !== null)
        ) {
          this.loadLegacyLibrary();
          this.invalidLibraryRecord = false;
        }
      }
      return state;
    }

    this.snapshots.set(key, null);
    this.invalidLibraryPreparationState = false;
    this.cachedLibraryPreparationState = null;
    const library = this.loadLegacyLibrary();
    if (this.invalidLibraryRecord || !this.legacyStoragesMigrationComplete)
      return null;
    const preparation = this.loadCharacters(STORAGE_KEYS.preparation);
    if (preparation.status === 'invalid') {
      this.invalidCurrentState = true;
      return null;
    }
    const state: LibraryPreparationState = {
      version: 2,
      ...library,
      preparation: preparation.status === 'valid' ? preparation.characters : [],
      deceasedPlayerNames: [],
      encounterTemplates: [],
    };
    if (!this.isValidLibraryPreparationState(state)) return null;
    const value = this.normalizeLibraryPreparationState(state);
    if (!this.storage.writeIfUnchanged(key, null, value)) return null;
    const writtenState = JSON.stringify(value);
    this.snapshots.set(key, writtenState);
    this.cachedLibraryPreparationState = this.cloneState(value);
    return this.cloneState(value);
  }

  private parseLibraryPreparationState(
    raw: string,
  ): LibraryPreparationState | null {
    try {
      return this.parseLibraryPreparationValue(JSON.parse(raw) as unknown);
    } catch {
      return null;
    }
  }

  private parseLibraryPreparationValue(
    value: unknown,
  ): LibraryPreparationState | null {
    if (value === null || typeof value !== 'object' || Array.isArray(value))
      return null;
    const stored = value as {
      version?: unknown;
      monsters?: unknown;
      players?: unknown;
      preparation?: unknown;
      deceasedPlayerNames?: unknown;
      encounterTemplates?: unknown;
    };
    if (
      (stored.version !== 1 && stored.version !== 2) ||
      !Array.isArray(stored.monsters) ||
      !stored.monsters.every(isMonsterTemplate) ||
      !Array.isArray(stored.players) ||
      !stored.players.every(isPlayerTemplate) ||
      !Array.isArray(stored.deceasedPlayerNames) ||
      (stored.version === 2 &&
        (!Array.isArray(stored.encounterTemplates) ||
          !stored.encounterTemplates.every(isEncounterTemplate))) ||
      !stored.deceasedPlayerNames.every(
        (name) => typeof name === 'string' && name.trim().length > 0,
      )
    )
      return null;
    const preparation = this.parseCharacters(stored.preparation);
    if (!preparation) return null;
    const monsterNames = stored.monsters.map(({ name }) =>
      normalizeLibraryName(name),
    );
    const playerNames = stored.players.map(({ name }) =>
      normalizeLibraryName(name),
    );
    const encounterTemplates =
      stored.version === 2
        ? (stored.encounterTemplates as EncounterTemplate[])
        : [];
    const encounterTemplateNames = encounterTemplates.map(({ name }) =>
      normalizeLibraryName(name),
    );
    const monsterNameSet = new Set(monsterNames);
    if (
      new Set(monsterNames).size !== monsterNames.length ||
      new Set(playerNames).size !== playerNames.length ||
      new Set(encounterTemplateNames).size !== encounterTemplateNames.length ||
      encounterTemplates.some((template) =>
        template.monsters.some(
          ({ name }) => !monsterNameSet.has(normalizeLibraryName(name)),
        ),
      )
    )
      return null;
    const deceasedPlayerNames = stored.deceasedPlayerNames.map((name) =>
      normalizeLibraryName(name as string),
    );
    if (new Set(deceasedPlayerNames).size !== deceasedPlayerNames.length)
      return null;
    const deceasedNames = new Set(deceasedPlayerNames);
    if (
      stored.players.some(
        (player) =>
          player.isAlive !== false &&
          deceasedNames.has(normalizeLibraryName(player.name)),
      )
    )
      return null;
    if (
      preparation.some(
        (character) =>
          character.isPlayer &&
          deceasedNames.has(normalizeLibraryName(character.name)),
      )
    )
      return null;
    return {
      version: 2,
      monsters: stored.monsters.map(({ name, maxHitPoint }) => ({
        name: name.trim(),
        maxHitPoint,
      })),
      players: stored.players.map(({ name, isAlive }) => ({
        name: name.trim(),
        isAlive: isAlive ?? true,
      })),
      preparation,
      deceasedPlayerNames,
      encounterTemplates: encounterTemplates.map(({ name, monsters }) => ({
        name: name.trim(),
        monsters: monsters.map(({ name, maxHitPoint, status }) => ({
          name: name.trim(),
          maxHitPoint,
          status,
        })),
      })),
    };
  }

  private isValidLibraryPreparationState(
    state: LibraryPreparationState,
  ): boolean {
    return this.parseLibraryPreparationValue(state) !== null;
  }

  private normalizeLibraryPreparationState(
    state: LibraryPreparationState,
  ): LibraryPreparationState {
    return this.parseLibraryPreparationValue(state)!;
  }

  private cloneState(state: LibraryPreparationState): LibraryPreparationState {
    return {
      ...state,
      monsters: state.monsters.map((monster) => ({ ...monster })),
      players: state.players.map((player) => ({ ...player })),
      preparation: state.preparation.map((character) => character.clone()),
      deceasedPlayerNames: [...state.deceasedPlayerNames],
      encounterTemplates: state.encounterTemplates.map((template) => ({
        ...template,
        monsters: template.monsters.map((monster) => ({ ...monster })),
      })),
    };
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
    const characters = this.parseCharacters(storedCharacters);
    return characters
      ? { status: 'valid', characters }
      : { status: 'invalid', characters: [] };
  }

  private parseCharacters(value: unknown): Character[] | null {
    if (!Array.isArray(value)) return null;
    const valid = value.every(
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
        (item.isPlayer ||
          item.currentHitPoint === undefined ||
          item.currentHitPoint === null ||
          (typeof item.currentHitPoint === 'number' &&
            Number.isFinite(item.currentHitPoint) &&
            item.currentHitPoint >= 0)) &&
        (!item.isPlayer ||
          item.playerState === undefined ||
          this.isPlayerState(item.playerState)),
    );
    if (!valid) return null;

    const usedMonsterNumbers = new Set<number>();
    const usedIds = new Set<string>();
    let nextMonsterNumber = 1;
    const characters = value.map((item) => {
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
      const item = value[index];
      character.followsId =
        typeof item.followsId === 'string' && item.followsId.trim().length > 0
          ? item.followsId
          : typeof item.followsKey === 'string'
            ? (idsByLegacyKey.get(item.followsKey) ?? null)
            : null;
      return character;
    });
    return normalized;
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
      isMonsterTemplate,
    );
    const legacyPlayers = legacyPlayersMigrated
      ? { templates: [], safeToRemove: true }
      : this.parseLegacyTemplates(playerRaw, isPlayerTemplate);
    const previousLegacyPlayers = legacyPlayersMigrated
      ? { templates: [], safeToRemove: true }
      : this.parseLegacyTemplates(previousPlayerRaw, isPlayerTemplate);
    if (
      !legacyMonsters.safeToRemove ||
      !legacyPlayers.safeToRemove ||
      !previousLegacyPlayers.safeToRemove
    ) {
      this.legacyStoragesMigrationComplete = false;
      return current;
    }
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

  private isPlayerState(value: unknown): value is Character['playerState'] {
    return (
      value === 'normal' ||
      value === 'dying' ||
      value === 'stable' ||
      value === 'dead'
    );
  }
}

function isEncounterTemplate(value: unknown): value is EncounterTemplate {
  if (value === null || typeof value !== 'object' || Array.isArray(value))
    return false;
  const template = value as Partial<EncounterTemplate>;
  return (
    typeof template.name === 'string' &&
    template.name.trim().length > 0 &&
    Array.isArray(template.monsters) &&
    template.monsters.length > 0 &&
    template.monsters.every((value: unknown) => {
      if (value === null || typeof value !== 'object' || Array.isArray(value))
        return false;
      const monster = value as Partial<EncounterMonster>;
      return (
        typeof monster.name === 'string' &&
        monster.name.trim().length > 0 &&
        typeof monster.maxHitPoint === 'number' &&
        Number.isFinite(monster.maxHitPoint) &&
        monster.maxHitPoint >= 0 &&
        typeof monster.status === 'string'
      );
    })
  );
}
