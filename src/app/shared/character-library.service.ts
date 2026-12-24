import { Injectable } from '@angular/core';
import {
  Character,
  EncounterMonster,
  EncounterTemplate,
  LibraryPreparationState,
  MonsterTemplate,
  PlayerTemplate,
} from '../model/character.model';
import { CharacterStorageService } from './character-storage.service';
import {
  isNode,
  isSeq,
  LineCounter,
  parseDocument,
  stringify as stringifyYaml,
} from 'yaml';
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
  encounterTemplates: EncounterTemplate[] | null;
  templateRows: ParsedTemplateRow[];
  templateDiagnostics: string[];
}

export interface ParsedTemplateRow {
  line: number;
  name: string | null;
  monsterNames: string[];
}

@Injectable({ providedIn: 'root' })
export class CharacterLibraryService {
  readonly savedMonsters: MonsterTemplate[];
  readonly savedPlayers: PlayerTemplate[];
  private writeError = false;
  private parseError: string | null = null;
  private baseSnapshot: string | null = null;

  constructor(private readonly storage: CharacterStorageService) {
    const library = storage.loadLibrary();
    this.savedMonsters = library.monsters;
    this.savedPlayers = library.players;
    this.captureBaseSnapshot();
  }

  get hasWriteError(): boolean {
    return this.writeError;
  }

  get lastImportParseError(): string | null {
    return this.parseError;
  }

  reload(): void {
    const library = this.storage.loadLibrary(true);
    this.savedMonsters.length = 0;
    library.monsters.forEach((monster) => this.savedMonsters.push(monster));
    this.savedPlayers.length = 0;
    library.players.forEach((player) => this.savedPlayers.push(player));
    this.captureBaseSnapshot();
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

  save(character: Character): boolean {
    if (character.isPlayer) return this.savePlayer(character);
    if (character.maxHitPoint !== null) return this.saveMonster(character);
    return false;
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
    const encounterTemplates = state?.encounterTemplates ?? [];
    const data = {
      version: 1,
      monsters,
      players,
      encounterTemplates: encounterTemplates.map((template) => ({
        name: template.name,
        monsters: template.monsters.map((monster) => ({ ...monster })),
      })),
      ...(deceasedPlayerNames.length > 0 ? { deceasedPlayerNames } : {}),
    };
    return format === 'json'
      ? JSON.stringify(data, null, 2)
      : stringifyYaml(data);
  }

  import(json: string, mode: LibraryImportMode): boolean {
    const data = this.parseImport(json);
    if (!data || data.templateDiagnostics.length > 0) return false;
    const state = this.storage.loadLibraryPreparationState();
    const baseSnapshot = this.baseSnapshot;
    if (!state || baseSnapshot === null) {
      this.writeError = true;
      return false;
    }
    const oldState = state;
    const monsters =
      mode === 'replace'
        ? data.monsters
        : this.merge(oldState.monsters, data.monsters, mode);
    const players =
      mode === 'replace'
        ? data.players
        : this.merge(oldState.players, data.players, mode);
    const templates =
      data.encounterTemplates === null
        ? oldState.encounterTemplates.map((template) =>
            this.cloneEncounterTemplate(template),
          )
        : this.mergeEncounterTemplates(
            oldState.encounterTemplates,
            data.encounterTemplates,
            mode,
          );
    if (!this.templatesReferenceExistingMonsters(templates, monsters))
      return false;
    const nextTemplates = this.updateInheritedTemplateHitPoints(
      oldState.monsters,
      monsters,
      templates,
    );
    const nextState: LibraryPreparationState = {
      ...oldState,
      monsters,
      players,
      preparation: this.updateInheritedParticipantHitPoints(
        oldState.preparation,
        oldState.monsters,
        monsters,
      ),
      encounterTemplates: nextTemplates,
    };
    if (!this.storage.saveLibraryPreparationState(nextState, baseSnapshot)) {
      this.writeError = true;
      return false;
    }
    this.reload();
    return true;
  }

  parseImport(content: string): ParsedLibraryImport | null {
    this.parseError = null;
    const lineCounter = new LineCounter();
    try {
      const document = parseDocument(content, { lineCounter });
      if (document.errors.length > 0) {
        this.parseError = document.errors
          .map((error) => {
            const line =
              error.linePos?.[0].line ?? lineCounter.linePos(error.pos[0]).line;
            return `Syntaxfehler in Zeile ${line}: ${error.message}`;
          })
          .join('\n');
        return null;
      }
      const parsed = document.toJS({ maxAliasCount: 100 }) as {
        monsters?: unknown[];
        players?: unknown[];
        deceasedPlayerNames?: unknown;
        encounterTemplates?: unknown;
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

      const templatesNode = document.get('encounterTemplates', true);
      const hasTemplates = document.has('encounterTemplates');
      const templateDiagnostics: string[] = [];
      const templateRows: ParsedTemplateRow[] = [];
      const encounterTemplates: EncounterTemplate[] = [];
      const templateNodes = isSeq(templatesNode) ? templatesNode.items : [];
      const rawTemplates = parsed?.encounterTemplates;
      if (hasTemplates && !Array.isArray(rawTemplates)) {
        templateDiagnostics.push(
          `Die Vorlagenliste muss ein Array sein (Zeile ${this.lineForNode(templatesNode, lineCounter)}).`,
        );
      } else if (Array.isArray(rawTemplates)) {
        const firstTemplateLines = new Map<string, number>();
        rawTemplates.forEach((value, index) => {
          const line = this.lineForNode(templateNodes[index], lineCounter);
          if (!this.isRecord(value)) {
            templateDiagnostics.push(
              `Vorlage in Zeile ${line} muss ein Objekt sein.`,
            );
            templateRows.push({ line, name: null, monsterNames: [] });
            return;
          }
          const rawName = value['name'];
          const name = typeof rawName === 'string' ? rawName.trim() : null;
          if (name === null)
            templateDiagnostics.push(`Vorlagenname fehlt (Zeile ${line}).`);
          else if (name.length === 0)
            templateDiagnostics.push(`Vorlagenname ist leer (Zeile ${line}).`);
          else {
            const normalizedName = normalizeLibraryName(name);
            const firstLine = firstTemplateLines.get(normalizedName);
            if (firstLine !== undefined)
              templateDiagnostics.push(
                `Doppelter Vorlagenname „${name}“ in Zeile ${line} (bereits in Zeile ${firstLine}).`,
              );
            else firstTemplateLines.set(normalizedName, line);
          }

          const rawMonsters = value['monsters'];
          const monsterNames: string[] = [];
          const monsters: EncounterMonster[] = [];
          let validMonsterList = Array.isArray(rawMonsters);
          if (!Array.isArray(rawMonsters))
            templateDiagnostics.push(
              `Vorlage ${this.templateLabel(name, line)} hat keine gültige Monsterliste (Zeile ${line}).`,
            );
          else if (rawMonsters.length === 0) {
            validMonsterList = false;
            templateDiagnostics.push(
              `Vorlage ${this.templateLabel(name, line)} enthält keine Monster (Zeile ${line}).`,
            );
          } else
            rawMonsters.forEach((rawMonster) => {
              if (!this.isRecord(rawMonster)) {
                validMonsterList = false;
                templateDiagnostics.push(
                  `Vorlage ${this.templateLabel(name, line)} enthält ein ungültiges Monster (Zeile ${line}).`,
                );
                return;
              }
              const monsterName = rawMonster['name'];
              if (
                typeof monsterName !== 'string' ||
                monsterName.trim() === ''
              ) {
                validMonsterList = false;
                templateDiagnostics.push(
                  `Vorlage ${this.templateLabel(name, line)} enthält ein Monster ohne gültigen Namen (Zeile ${line}).`,
                );
                return;
              }
              const normalizedMonsterName = monsterName.trim();
              monsterNames.push(normalizedMonsterName);
              const maxHitPoint = rawMonster['maxHitPoint'];
              const status = rawMonster['status'];
              if (
                typeof maxHitPoint !== 'number' ||
                !Number.isFinite(maxHitPoint) ||
                maxHitPoint < 0 ||
                typeof status !== 'string'
              ) {
                validMonsterList = false;
                templateDiagnostics.push(
                  `Vorlage ${this.templateLabel(name, line)} enthält ungültige Monsterwerte (Zeile ${line}).`,
                );
                return;
              }
              monsters.push({
                name: normalizedMonsterName,
                maxHitPoint,
                status,
              });
            });
          templateRows.push({ line, name, monsterNames });
          if (name && validMonsterList && monsters.length > 0)
            encounterTemplates.push({ name, monsters });
        });
      }

      return {
        monsters: normalizedMonsters,
        players: normalizedPlayers,
        deceasedPlayerNames,
        explicitlyAlivePlayerNames: parsedPlayers
          .filter((player) => player.isAlive === true)
          .map((player) => normalizeLibraryName(player.name)),
        encounterTemplates: hasTemplates ? encounterTemplates : null,
        templateRows,
        templateDiagnostics,
      };
    } catch (error) {
      this.parseError = `Import konnte nicht gelesen werden: ${error instanceof Error ? error.message : 'unbekannter Fehler'}`;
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
    if (
      existing >= 0 &&
      monsters[existing].maxHitPoint !== character.maxHitPoint &&
      this.storage
        .loadLibraryPreparationSnapshot()
        ?.state.encounterTemplates.some((template) =>
          template.monsters.some(
            (encounterMonster) =>
              normalizeLibraryName(encounterMonster.name) === normalizedName,
          ),
        )
    ) {
      this.writeError = true;
      return false;
    }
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
    this.captureBaseSnapshot();
    this.writeError = false;
    return true;
  }

  private captureBaseSnapshot(): void {
    this.baseSnapshot =
      this.storage.loadLibraryPreparationSnapshot()?.snapshot ?? null;
  }

  private lineForNode(node: unknown, lineCounter: LineCounter): number {
    return isNode(node) && node.range
      ? lineCounter.linePos(node.range[0]).line || 1
      : 1;
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  private templateLabel(name: string | null, line: number): string {
    return name ? `„${name}“` : `in Zeile ${line}`;
  }

  private mergeEncounterTemplates(
    current: EncounterTemplate[],
    incoming: EncounterTemplate[],
    mode: LibraryImportMode,
  ): EncounterTemplate[] {
    if (mode === 'replace')
      return incoming.map((template) => this.cloneEncounterTemplate(template));
    const result = current.map((template) =>
      this.cloneEncounterTemplate(template),
    );
    const indices = new Map(
      result.map((template, index) => [
        normalizeLibraryName(template.name),
        index,
      ]),
    );
    incoming.forEach((template) => {
      const key = normalizeLibraryName(template.name);
      const index = indices.get(key);
      if (index === undefined) {
        indices.set(key, result.length);
        result.push(this.cloneEncounterTemplate(template));
      } else if (mode === 'overwrite')
        result[index] = {
          ...this.cloneEncounterTemplate(template),
          name: result[index].name,
        };
    });
    return result;
  }

  private cloneEncounterTemplate(
    template: EncounterTemplate,
  ): EncounterTemplate {
    return {
      name: template.name,
      monsters: template.monsters.map((monster) => ({ ...monster })),
    };
  }

  private templatesReferenceExistingMonsters(
    templates: EncounterTemplate[],
    monsters: MonsterTemplate[],
  ): boolean {
    const names = new Set(
      monsters.map(({ name }) => normalizeLibraryName(name)),
    );
    return templates.every((template) =>
      template.monsters.every((monster) =>
        names.has(normalizeLibraryName(monster.name)),
      ),
    );
  }

  private updateInheritedTemplateHitPoints(
    oldMonsters: MonsterTemplate[],
    newMonsters: MonsterTemplate[],
    templates: EncounterTemplate[],
  ): EncounterTemplate[] {
    const oldByName = new Map(
      oldMonsters.map((monster) => [
        normalizeLibraryName(monster.name),
        monster,
      ]),
    );
    const newByName = new Map(
      newMonsters.map((monster) => [
        normalizeLibraryName(monster.name),
        monster,
      ]),
    );
    return templates.map((template) => ({
      ...template,
      monsters: template.monsters.map((monster) => {
        const oldMonster = oldByName.get(normalizeLibraryName(monster.name));
        const newMonster = newByName.get(normalizeLibraryName(monster.name));
        return oldMonster &&
          newMonster &&
          oldMonster.maxHitPoint !== newMonster.maxHitPoint &&
          monster.maxHitPoint === oldMonster.maxHitPoint
          ? { ...monster, maxHitPoint: newMonster.maxHitPoint }
          : { ...monster };
      }),
    }));
  }

  private updateInheritedParticipantHitPoints(
    preparation: Character[],
    oldMonsters: MonsterTemplate[],
    newMonsters: MonsterTemplate[],
  ): Character[] {
    const oldByName = new Map(
      oldMonsters.map((monster) => [
        normalizeLibraryName(monster.name),
        monster,
      ]),
    );
    const newByName = new Map(
      newMonsters.map((monster) => [
        normalizeLibraryName(monster.name),
        monster,
      ]),
    );
    return preparation.map((character) => {
      if (character.isPlayer) return character.clone();
      const key = normalizeLibraryName(character.name);
      const oldMonster = oldByName.get(key);
      const newMonster = newByName.get(key);
      if (
        !oldMonster ||
        !newMonster ||
        oldMonster.maxHitPoint === newMonster.maxHitPoint ||
        character.maxHitPoint !== oldMonster.maxHitPoint
      )
        return character.clone();
      const updated = character.clone();
      updated.maxHitPoint = newMonster.maxHitPoint;
      if (updated.currentHitPoint === oldMonster.maxHitPoint)
        updated.setCurrentHitPoint(newMonster.maxHitPoint);
      return updated;
    });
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
