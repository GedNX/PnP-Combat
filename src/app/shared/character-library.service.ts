import { Injectable } from '@angular/core';
import {
  Character,
  MonsterTemplate,
  PlayerTemplate,
} from '../model/character.model';
import { CharacterStorageService } from './character-storage.service';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import {
  isMonsterTemplate,
  isPlayerTemplate,
  normalizeLibraryName,
} from './library-rules';

export type LibraryImportMode = 'add' | 'overwrite' | 'replace';
export type LibraryFormat = 'json' | 'yaml';

export interface ParsedLibraryImport {
  monsters: MonsterTemplate[];
  players: PlayerTemplate[];
  deceasedPlayerNames: string[];
  explicitlyAlivePlayerNames: string[];
}

@Injectable({ providedIn: 'root' })
export class CharacterLibraryService {
  readonly savedMonsters: MonsterTemplate[];
  readonly savedPlayers: PlayerTemplate[];
  private writeError = false;

  constructor(private readonly storage: CharacterStorageService) {
    const library = storage.loadLibrary();
    this.savedMonsters = library.monsters;
    this.savedPlayers = library.players;
  }

  get hasWriteError(): boolean {
    return this.writeError;
  }

  reload(): void {
    const library = this.storage.loadLibrary(true);
    this.savedMonsters.length = 0;
    library.monsters.forEach((monster) => this.savedMonsters.push(monster));
    this.savedPlayers.length = 0;
    library.players.forEach((player) => this.savedPlayers.push(player));
    this.writeError = false;
  }

  hasDeceasedPlayerName(name: string): boolean {
    return (
      this.storage
        .loadLibraryPreparationSnapshot()
        ?.state.deceasedPlayerNames.includes(normalizeLibraryName(name)) ??
      false
    );
  }

  createMonster(name: string): Character | null {
    const monster = this.savedMonsters.find(
      (saved) =>
        normalizeLibraryName(saved.name) === normalizeLibraryName(name),
    );
    return monster
      ? new Character(monster.name, monster.maxHitPoint, false)
      : null;
  }

  createPlayer(name: string): Character | null {
    const player = this.savedPlayers.find(
      (saved) =>
        normalizeLibraryName(saved.name) === normalizeLibraryName(name),
    );
    return player && player.isAlive && !this.hasDeceasedPlayerName(name)
      ? new Character(player.name, null, true)
      : null;
  }

  save(character: Character): void {
    if (character.isPlayer) this.savePlayer(character);
    else if (character.maxHitPoint !== null) this.saveMonster(character);
  }

  export(format: LibraryFormat = 'yaml'): string {
    const state = this.storage.loadLibraryPreparationSnapshot()?.state;
    const monsters = (state?.monsters ?? this.savedMonsters).map(
      ({ name, maxHitPoint }) => ({
        name,
        maxHitPoint,
      }),
    );
    const players = (state?.players ?? this.savedPlayers).map(
      ({ name, isAlive }) => ({
        name,
        isAlive,
      }),
    );
    const deceasedPlayerNames = state?.deceasedPlayerNames ?? [];
    const data = {
      version: 1,
      monsters,
      players,
      ...(deceasedPlayerNames.length > 0 ? { deceasedPlayerNames } : {}),
    };
    return format === 'json'
      ? JSON.stringify(data, null, 2)
      : stringifyYaml(data);
  }

  import(json: string, mode: LibraryImportMode): boolean {
    const data = this.parseImport(json);
    if (!data) return false;

    const monsters =
      mode === 'replace'
        ? data.monsters
        : this.merge(this.savedMonsters, data.monsters, mode);
    const players =
      mode === 'replace'
        ? data.players
        : this.merge(this.savedPlayers, data.players, mode);
    return this.commit(monsters, players);
  }

  parseImport(content: string): ParsedLibraryImport | null {
    try {
      const parsed = this.parseDocument(content) as {
        monsters?: unknown[];
        players?: unknown[];
        deceasedPlayerNames?: unknown;
      } | null;
      if (!Array.isArray(parsed?.monsters) || !Array.isArray(parsed?.players))
        return null;

      const monsters = parsed.monsters.filter(isMonsterTemplate);
      const parsedPlayers = parsed.players.filter(isPlayerTemplate);
      if (
        monsters.length !== parsed.monsters.length ||
        parsedPlayers.length !== parsed.players.length
      )
        return null;

      const normalizedMonsters = monsters.map(({ name, maxHitPoint }) => ({
        name: name.trim(),
        maxHitPoint,
      }));
      const normalizedPlayers = parsedPlayers.map(({ name, isAlive }) => ({
        name: name.trim(),
        isAlive: isAlive ?? true,
      }));
      if (
        this.hasDuplicateNames(normalizedMonsters) ||
        this.hasDuplicateNames(normalizedPlayers)
      )
        return null;

      let deceasedPlayerNames: string[] = [];
      if (parsed.deceasedPlayerNames !== undefined) {
        if (
          !Array.isArray(parsed.deceasedPlayerNames) ||
          !parsed.deceasedPlayerNames.every(
            (name) => typeof name === 'string' && name.trim().length > 0,
          )
        )
          return null;
        deceasedPlayerNames = parsed.deceasedPlayerNames.map((name) =>
          normalizeLibraryName(name as string),
        );
        if (new Set(deceasedPlayerNames).size !== deceasedPlayerNames.length)
          return null;
      }
      const deceasedNames = new Set(deceasedPlayerNames);
      if (
        normalizedPlayers.some(
          (player) =>
            player.isAlive &&
            deceasedNames.has(normalizeLibraryName(player.name)),
        )
      )
        return null;

      return {
        monsters: normalizedMonsters,
        players: normalizedPlayers,
        deceasedPlayerNames,
        explicitlyAlivePlayerNames: parsedPlayers
          .filter((player) => player.isAlive === true)
          .map((player) => normalizeLibraryName(player.name)),
      };
    } catch {
      return null;
    }
  }

  markPlayerDead(name: string): boolean {
    const players = [...this.savedPlayers];
    const normalizedName = normalizeLibraryName(name);
    const existing = players.findIndex(
      (player) => normalizeLibraryName(player.name) === normalizedName,
    );
    if (existing < 0) players.push({ name: name.trim(), isAlive: false });
    else {
      if (!players[existing].isAlive) return true;
      players[existing] = { ...players[existing], isAlive: false };
    }
    return this.commit(this.savedMonsters, players);
  }

  private saveMonster(character: Character): boolean {
    const monsters = [...this.savedMonsters];
    const normalizedName = normalizeLibraryName(character.name);
    const existing = monsters.findIndex(
      (monster) => normalizeLibraryName(monster.name) === normalizedName,
    );
    if (existing >= 0)
      monsters[existing] = {
        ...monsters[existing],
        maxHitPoint: character.maxHitPoint as number,
      };
    else
      monsters.push({
        name: character.name.trim(),
        maxHitPoint: character.maxHitPoint as number,
      });
    return this.commit(monsters, this.savedPlayers);
  }

  private savePlayer(character: Character): boolean {
    if (this.hasDeceasedPlayerName(character.name)) return false;
    const players = [...this.savedPlayers];
    const normalizedName = normalizeLibraryName(character.name);
    const existing = players.findIndex(
      (player) => normalizeLibraryName(player.name) === normalizedName,
    );
    if (existing >= 0) return true;
    players.push({ name: character.name.trim(), isAlive: true });
    return this.commit(this.savedMonsters, players);
  }

  private commit(
    monsters: MonsterTemplate[],
    players: PlayerTemplate[],
  ): boolean {
    const nextMonsters = [...monsters];
    const nextPlayers = [...players];
    if (!this.storage.saveLibrary(nextMonsters, nextPlayers)) {
      this.writeError = true;
      return false;
    }
    this.savedMonsters.length = 0;
    nextMonsters.forEach((monster) => this.savedMonsters.push(monster));
    this.savedPlayers.length = 0;
    nextPlayers.forEach((player) => this.savedPlayers.push(player));
    this.writeError = false;
    return true;
  }

  private parseDocument(content: string): unknown {
    try {
      return JSON.parse(content);
    } catch {
      return parseYaml(content);
    }
  }

  private merge<T extends { name: string }>(
    current: T[],
    incoming: T[],
    mode: LibraryImportMode,
  ): T[] {
    const result = current.map((item) => ({ ...item }));
    const indices = new Map(
      result.map((item, index) => [normalizeLibraryName(item.name), index]),
    );
    incoming.forEach((item) => {
      const key = normalizeLibraryName(item.name);
      const index = indices.get(key);
      if (index === undefined) {
        indices.set(key, result.length);
        result.push(item);
      } else if (mode === 'overwrite') result[index] = item;
    });
    return result;
  }

  private hasDuplicateNames<T extends { name: string }>(entries: T[]): boolean {
    const names = new Set<string>();
    for (const entry of entries) {
      const key = normalizeLibraryName(entry.name);
      if (names.has(key)) return true;
      names.add(key);
    }
    return false;
  }
}
