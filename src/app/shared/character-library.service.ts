import { Injectable } from '@angular/core';
import {
  Character,
  MonsterTemplate,
  PlayerTemplate,
} from '../model/character.model';
import { CharacterStorageService } from './character-storage.service';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

export type LibraryImportMode = 'add' | 'overwrite' | 'replace';
export type LibraryFormat = 'json' | 'yaml';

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

  createMonster(name: string): Character | null {
    const monster = this.savedMonsters.find(
      (saved) => this.normalizeName(saved.name) === this.normalizeName(name),
    );
    return monster
      ? new Character(monster.name, monster.maxHitPoint, false)
      : null;
  }

  createPlayer(name: string): Character | null {
    const player = this.savedPlayers.find(
      (saved) => this.normalizeName(saved.name) === this.normalizeName(name),
    );
    return player ? new Character(player.name, player.maxHitPoint, true) : null;
  }

  save(character: Character): void {
    if (character.isPlayer) this.savePlayer(character);
    else if (character.maxHitPoint !== null) this.saveMonster(character);
  }

  export(format: LibraryFormat = 'yaml'): string {
    const monsters = this.savedMonsters.map(({ name, maxHitPoint }) => ({
      name,
      maxHitPoint,
    }));
    const players = this.savedPlayers.map((player) =>
      player.maxHitPoint === null
        ? { name: player.name }
        : { name: player.name, maxHitPoint: player.maxHitPoint },
    );
    const data = { version: 1, monsters, players };
    return format === 'json'
      ? JSON.stringify(data, null, 2)
      : stringifyYaml(data);
  }

  import(json: string, mode: LibraryImportMode): boolean {
    const data = this.parse(json);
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

  private saveMonster(character: Character): boolean {
    const monsters = [...this.savedMonsters];
    const normalizedName = this.normalizeName(character.name);
    const existing = monsters.findIndex(
      (monster) => this.normalizeName(monster.name) === normalizedName,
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
    const players = [...this.savedPlayers];
    const normalizedName = this.normalizeName(character.name);
    const existing = players.findIndex(
      (player) => this.normalizeName(player.name) === normalizedName,
    );
    if (existing >= 0)
      players[existing] = {
        ...players[existing],
        maxHitPoint: character.maxHitPoint,
      };
    else
      players.push({
        name: character.name.trim(),
        maxHitPoint: character.maxHitPoint,
      });
    return this.commit(this.savedMonsters, players);
  }

  private commit(
    monsters: MonsterTemplate[],
    players: PlayerTemplate[],
  ): boolean {
    if (!this.storage.saveLibrary(monsters, players)) {
      this.writeError = true;
      return false;
    }
    this.savedMonsters.length = 0;
    monsters.forEach((monster) => this.savedMonsters.push(monster));
    this.savedPlayers.length = 0;
    players.forEach((player) => this.savedPlayers.push(player));
    this.writeError = false;
    return true;
  }

  private parse(
    json: string,
  ): { monsters: MonsterTemplate[]; players: PlayerTemplate[] } | null {
    try {
      const parsed = this.parseDocument(json) as {
        monsters?: unknown[];
        players?: unknown[];
      } | null;
      if (!Array.isArray(parsed?.monsters) || !Array.isArray(parsed?.players))
        return null;

      const monsters = parsed.monsters.filter(this.isMonsterTemplate);
      const players = parsed.players.filter(this.isPlayerTemplate);
      if (
        monsters.length !== parsed.monsters.length ||
        players.length !== parsed.players.length
      )
        return null;

      const normalizedMonsters = monsters.map(({ name, maxHitPoint }) => ({
        name: name.trim(),
        maxHitPoint,
      }));
      const normalizedPlayers = players.map(({ name, maxHitPoint }) => ({
        name: name.trim(),
        maxHitPoint: maxHitPoint ?? null,
      }));
      if (
        this.hasDuplicateNames(normalizedMonsters) ||
        this.hasDuplicateNames(normalizedPlayers)
      )
        return null;

      return {
        monsters: normalizedMonsters,
        players: normalizedPlayers,
      };
    } catch {
      return null;
    }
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
      result.map((item, index) => [this.normalizeName(item.name), index]),
    );
    incoming.forEach((item) => {
      const key = this.normalizeName(item.name);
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
      const key = this.normalizeName(entry.name);
      if (names.has(key)) return true;
      names.add(key);
    }
    return false;
  }

  private normalizeName(name: string): string {
    return name.trim().toLowerCase();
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
      (player.maxHitPoint === undefined ||
        player.maxHitPoint === null ||
        (Number.isFinite(player.maxHitPoint) && player.maxHitPoint >= 0))
    );
  }
}
