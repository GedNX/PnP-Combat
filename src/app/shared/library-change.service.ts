import { Injectable } from '@angular/core';
import {
  Character,
  LibraryPreparationState,
  MonsterTemplate,
  PlayerTemplate,
} from '../model/character.model';
import { CharacterStorageService } from './character-storage.service';
import { CombatService } from './combat.service';
import {
  CharacterLibraryService,
  LibraryImportMode,
} from './character-library.service';
import { LibraryEditingService } from './library-editing.service';
import { normalizeLibraryName } from './library-rules';

export interface Change {
  entity: 'library' | 'participant' | 'death-lock';
  identity: string;
  name: string;
  field: string;
  oldValue: unknown;
  newValue: unknown;
}

export interface ParticipantRef {
  id: string;
  name: string;
  isPlayer: boolean;
  monsterNumber: number | null;
  maxHitPoint: number | null;
  currentHitPoint: number | null;
}

export interface LibraryEntryRef {
  type: 'monster' | 'player';
  name: string;
  value: MonsterTemplate | PlayerTemplate;
}

export type LibraryCommand =
  | {
      type: 'update-monster-hit-points';
      name: string;
      maxHitPoint: number;
    }
  | { type: 'delete-monster'; name: string }
  | { type: 'delete-player'; name: string };

export interface LibraryChangePlan {
  source: 'editor' | 'import';
  baseSnapshot: string;
  libraryChanges: Change[];
  participantChanges: Change[];
  removedParticipants: ParticipantRef[];
  addedLibraryEntries: LibraryEntryRef[];
  removedLibraryEntries: LibraryEntryRef[];
  nextState: LibraryPreparationState;
}

export interface LibraryChangeReport extends Omit<
  LibraryChangePlan,
  'baseSnapshot' | 'nextState'
> {
  state: LibraryPreparationState;
}

export type LibraryChangeResult<T> =
  | { ok: true; value: T }
  | {
      ok: false;
      error:
        | 'invalid-command'
        | 'missing-state'
        | 'missing-entry'
        | 'ambiguous-entry'
        | 'invalid-import'
        | 'combat-active'
        | 'editing-closed'
        | 'stale-plan'
        | 'save-failed';
    };

@Injectable({ providedIn: 'root' })
export class LibraryChangeService {
  constructor(
    private readonly storage: CharacterStorageService,
    private readonly combat: CombatService,
    private readonly libraryEditing: LibraryEditingService,
    private readonly library: CharacterLibraryService,
  ) {}

  planLibraryChange(
    command: LibraryCommand,
  ): LibraryChangeResult<LibraryChangePlan> {
    const guardError = this.getEditGuardError();
    if (guardError) return { ok: false, error: guardError };
    if (
      !command.name.trim() ||
      (command.type === 'update-monster-hit-points' &&
        (!Number.isFinite(command.maxHitPoint) || command.maxHitPoint < 0))
    )
      return { ok: false, error: 'invalid-command' };

    const snapshot = this.storage.loadLibraryPreparationSnapshot();
    if (!snapshot) return { ok: false, error: 'missing-state' };
    const state = snapshot.state;
    const libraryChanges: Change[] = [];
    const participantChanges: Change[] = [];
    const removedParticipants: ParticipantRef[] = [];
    const addedLibraryEntries: LibraryEntryRef[] = [];
    const removedLibraryEntries: LibraryEntryRef[] = [];

    if (command.type === 'update-monster-hit-points') {
      const matches = state.monsters.filter(
        (monster) =>
          this.normalizeName(monster.name) === this.normalizeName(command.name),
      );
      if (matches.length === 0) return { ok: false, error: 'missing-entry' };
      if (matches.length > 1) return { ok: false, error: 'ambiguous-entry' };

      const monster = matches[0];
      if (monster.maxHitPoint !== command.maxHitPoint) {
        libraryChanges.push({
          entity: 'library',
          identity: this.normalizeName(monster.name),
          name: monster.name,
          field: 'maxHitPoint',
          oldValue: monster.maxHitPoint,
          newValue: command.maxHitPoint,
        });
        state.monsters = state.monsters.map((candidate) =>
          candidate === monster
            ? { ...candidate, maxHitPoint: command.maxHitPoint }
            : candidate,
        );
        state.preparation = state.preparation.map((character) => {
          if (
            character.isPlayer ||
            this.normalizeName(character.name) !==
              this.normalizeName(monster.name) ||
            character.maxHitPoint !== monster.maxHitPoint
          )
            return character;
          const updated = character.clone();
          const oldMaxHitPoint = updated.maxHitPoint;
          const oldCurrentHitPoint = updated.currentHitPoint;
          updated.maxHitPoint = command.maxHitPoint;
          if (oldCurrentHitPoint === oldMaxHitPoint)
            updated.setCurrentHitPoint(command.maxHitPoint);
          participantChanges.push({
            entity: 'participant',
            identity: updated.id,
            name: updated.name,
            field: 'maxHitPoint',
            oldValue: oldMaxHitPoint,
            newValue: updated.maxHitPoint,
          });
          if (oldCurrentHitPoint !== updated.currentHitPoint)
            participantChanges.push({
              entity: 'participant',
              identity: updated.id,
              name: updated.name,
              field: 'currentHitPoint',
              oldValue: oldCurrentHitPoint,
              newValue: updated.currentHitPoint,
            });
          return updated;
        });
      }
    } else {
      const deletingPlayer = command.type === 'delete-player';
      const templates = deletingPlayer ? state.players : state.monsters;
      const matches = templates.filter(
        (template) =>
          this.normalizeName(template.name) ===
          this.normalizeName(command.name),
      );
      if (matches.length === 0) return { ok: false, error: 'missing-entry' };
      if (matches.length > 1) return { ok: false, error: 'ambiguous-entry' };
      const template = matches[0];
      const normalizedName = this.normalizeName(template.name);
      const matchingParticipants = state.preparation.filter(
        (character) =>
          character.isPlayer === deletingPlayer &&
          this.normalizeName(character.name) === normalizedName,
      );
      matchingParticipants.forEach((character) =>
        removedParticipants.push(this.participantRef(character)),
      );
      state.preparation = state.preparation.filter(
        (character) => !matchingParticipants.includes(character),
      );
      if (deletingPlayer) {
        state.players = state.players.filter(
          (candidate) => candidate !== template,
        );
        removedLibraryEntries.push({
          type: 'player',
          name: template.name,
          value: { ...template } as PlayerTemplate,
        });
        if (
          !(template as PlayerTemplate).isAlive &&
          !state.deceasedPlayerNames.includes(normalizedName)
        ) {
          state.deceasedPlayerNames.push(normalizedName);
          libraryChanges.push({
            entity: 'death-lock',
            identity: normalizedName,
            name: template.name,
            field: 'name',
            oldValue: null,
            newValue: normalizedName,
          });
        }
      } else {
        state.monsters = state.monsters.filter(
          (candidate) => candidate !== template,
        );
        removedLibraryEntries.push({
          type: 'monster',
          name: template.name,
          value: { ...template } as MonsterTemplate,
        });
      }
      libraryChanges.push({
        entity: 'library',
        identity: normalizedName,
        name: template.name,
        field: 'entry',
        oldValue: { ...template },
        newValue: null,
      });
    }

    return {
      ok: true,
      value: this.deepFreeze({
        source: 'editor',
        baseSnapshot: snapshot.snapshot,
        libraryChanges,
        participantChanges,
        removedParticipants,
        addedLibraryEntries,
        removedLibraryEntries,
        nextState: state,
      }),
    };
  }

  planLibraryImport(
    content: string,
    mode: LibraryImportMode,
  ): LibraryChangeResult<LibraryChangePlan> {
    if (this.combat.isCombatActive())
      return { ok: false, error: 'combat-active' };
    const incoming = this.library.parseImport(content);
    if (!incoming) return { ok: false, error: 'invalid-import' };
    const snapshot = this.storage.loadLibraryPreparationSnapshot();
    if (!snapshot) return { ok: false, error: 'missing-state' };

    const state = snapshot.state;
    const oldMonsters = state.monsters.map((monster) => ({ ...monster }));
    const oldPlayers = state.players.map((player) => ({ ...player }));
    const explicitlyAliveNames = new Set(incoming.explicitlyAlivePlayerNames);
    const deceasedNames = new Set(state.deceasedPlayerNames);
    incoming.deceasedPlayerNames.forEach((name) => deceasedNames.add(name));
    if (mode !== 'add')
      incoming.explicitlyAlivePlayerNames.forEach((name) =>
        deceasedNames.delete(name),
      );

    const monsters = this.mergeImportEntries(
      oldMonsters,
      incoming.monsters,
      mode,
      () => false,
    );
    const players = this.mergeImportEntries(
      oldPlayers,
      incoming.players,
      mode,
      (player) => {
        const name = this.normalizeName(player.name);
        if (!deceasedNames.has(name)) return false;
        if (mode !== 'add' && explicitlyAliveNames.has(name)) return false;
        return player.isAlive !== false;
      },
    );
    if (
      players.some(
        (player) =>
          player.isAlive && deceasedNames.has(this.normalizeName(player.name)),
      )
    )
      return { ok: false, error: 'invalid-import' };

    const libraryChanges: Change[] = [];
    const participantChanges: Change[] = [];
    const removedParticipants: ParticipantRef[] = [];
    const addedLibraryEntries: LibraryEntryRef[] = [];
    const removedLibraryEntries: LibraryEntryRef[] = [];
    this.addLibraryDiffs(
      'monster',
      oldMonsters,
      monsters,
      libraryChanges,
      addedLibraryEntries,
      removedLibraryEntries,
    );
    this.addLibraryDiffs(
      'player',
      oldPlayers,
      players,
      libraryChanges,
      addedLibraryEntries,
      removedLibraryEntries,
    );

    const removedMonsterNames = new Set(
      removedLibraryEntries
        .filter((entry) => entry.type === 'monster')
        .map((entry) => this.normalizeName(entry.name)),
    );
    const removedPlayerNames = new Set(
      removedLibraryEntries
        .filter((entry) => entry.type === 'player')
        .map((entry) => this.normalizeName(entry.name)),
    );
    const importedLocks = new Set(incoming.deceasedPlayerNames);
    const removedByDeathLock = new Set(deceasedNames);
    state.preparation = state.preparation.filter((character) => {
      const name = this.normalizeName(character.name);
      const shouldRemove = character.isPlayer
        ? removedPlayerNames.has(name) || importedLocks.has(name)
        : removedMonsterNames.has(name);
      if (shouldRemove)
        removedParticipants.push(this.participantRef(character));
      return !shouldRemove;
    });
    const updatedMonsters = new Map(
      monsters.map((monster) => [this.normalizeName(monster.name), monster]),
    );
    const previousMonsters = new Map(
      oldMonsters.map((monster) => [this.normalizeName(monster.name), monster]),
    );
    state.preparation = state.preparation.map((character) => {
      if (character.isPlayer) return character;
      const key = this.normalizeName(character.name);
      const oldMonster = previousMonsters.get(key);
      const newMonster = updatedMonsters.get(key);
      if (
        !oldMonster ||
        !newMonster ||
        oldMonster.maxHitPoint === newMonster.maxHitPoint ||
        character.maxHitPoint !== oldMonster.maxHitPoint
      )
        return character;
      const updated = character.clone();
      const oldCurrentHitPoint = updated.currentHitPoint;
      updated.maxHitPoint = newMonster.maxHitPoint;
      if (oldCurrentHitPoint === oldMonster.maxHitPoint)
        updated.setCurrentHitPoint(newMonster.maxHitPoint);
      participantChanges.push({
        entity: 'participant',
        identity: updated.id,
        name: updated.name,
        field: 'maxHitPoint',
        oldValue: oldMonster.maxHitPoint,
        newValue: newMonster.maxHitPoint,
      });
      if (oldCurrentHitPoint !== updated.currentHitPoint)
        participantChanges.push({
          entity: 'participant',
          identity: updated.id,
          name: updated.name,
          field: 'currentHitPoint',
          oldValue: oldCurrentHitPoint,
          newValue: updated.currentHitPoint,
        });
      return updated;
    });
    for (const previous of oldPlayers) {
      if (
        previous.isAlive === false &&
        removedPlayerNames.has(this.normalizeName(previous.name))
      )
        removedByDeathLock.add(this.normalizeName(previous.name));
    }
    const nextDeadNames = [...removedByDeathLock].sort();
    const previousDeadNames = new Set(state.deceasedPlayerNames);
    nextDeadNames.forEach((name) => {
      if (!previousDeadNames.has(name))
        libraryChanges.push({
          entity: 'death-lock',
          identity: name,
          name,
          field: 'name',
          oldValue: null,
          newValue: name,
        });
    });
    [...previousDeadNames]
      .filter((name) => !removedByDeathLock.has(name))
      .forEach((name) =>
        libraryChanges.push({
          entity: 'death-lock',
          identity: name,
          name,
          field: 'name',
          oldValue: name,
          newValue: null,
        }),
      );
    state.deceasedPlayerNames = nextDeadNames;
    const newlyDeadPlayers = new Set(
      players
        .filter((player) => player.isAlive === false)
        .map((player) => this.normalizeName(player.name)),
    );
    state.preparation = state.preparation.map((character) => {
      if (
        !character.isPlayer ||
        !newlyDeadPlayers.has(this.normalizeName(character.name)) ||
        character.playerState === 'dead'
      )
        return character;
      const updated = character.clone();
      updated.playerState = 'dead';
      participantChanges.push({
        entity: 'participant',
        identity: updated.id,
        name: updated.name,
        field: 'playerState',
        oldValue: character.playerState,
        newValue: 'dead',
      });
      return updated;
    });
    state.monsters = monsters;
    state.players = players;

    return {
      ok: true,
      value: this.deepFreeze({
        source: 'import',
        baseSnapshot: snapshot.snapshot,
        libraryChanges,
        participantChanges,
        removedParticipants,
        addedLibraryEntries,
        removedLibraryEntries,
        nextState: state,
      }),
    };
  }

  commitLibraryChange(
    plan: LibraryChangePlan,
  ): LibraryChangeResult<LibraryChangeReport> {
    if (this.combat.isCombatActive())
      return { ok: false, error: 'combat-active' };
    if (plan.source === 'editor' && !this.libraryEditing.isEditing())
      return { ok: false, error: 'editing-closed' };
    if (
      !this.storage.saveLibraryPreparationState(
        plan.nextState,
        plan.baseSnapshot,
      )
    ) {
      const current = this.storage.loadLibraryPreparationSnapshot();
      return {
        ok: false,
        error:
          current && current.snapshot !== plan.baseSnapshot
            ? 'stale-plan'
            : 'save-failed',
      };
    }
    return {
      ok: true,
      value: {
        source: plan.source,
        libraryChanges: plan.libraryChanges,
        participantChanges: plan.participantChanges,
        removedParticipants: plan.removedParticipants,
        addedLibraryEntries: plan.addedLibraryEntries,
        removedLibraryEntries: plan.removedLibraryEntries,
        state: plan.nextState,
      },
    };
  }

  private participantRef(character: Character): ParticipantRef {
    return {
      id: character.id,
      name: character.name,
      isPlayer: character.isPlayer,
      monsterNumber: character.monsterNumber,
      maxHitPoint: character.maxHitPoint,
      currentHitPoint: character.currentHitPoint,
    };
  }

  private normalizeName(name: string): string {
    return normalizeLibraryName(name);
  }

  private getEditGuardError(): 'combat-active' | 'editing-closed' | null {
    if (this.combat.isCombatActive()) return 'combat-active';
    if (!this.libraryEditing.isEditing()) return 'editing-closed';
    return null;
  }

  private mergeImportEntries<T extends MonsterTemplate | PlayerTemplate>(
    current: T[],
    incoming: T[],
    mode: LibraryImportMode,
    shouldSkip: (entry: T) => boolean,
  ): T[] {
    if (mode === 'replace')
      return incoming
        .filter((entry) => !shouldSkip(entry))
        .map((entry) => ({ ...entry }));
    const result = current.map((entry) => ({ ...entry }));
    const indices = new Map(
      result.map((entry, index) => [this.normalizeName(entry.name), index]),
    );
    incoming.forEach((entry) => {
      if (shouldSkip(entry)) return;
      const key = this.normalizeName(entry.name);
      const index = indices.get(key);
      if (index === undefined) {
        indices.set(key, result.length);
        result.push({ ...entry });
      } else if (mode === 'overwrite')
        result[index] = { ...entry, name: result[index].name } as T;
    });
    return result;
  }

  private addLibraryDiffs<T extends MonsterTemplate | PlayerTemplate>(
    type: 'monster' | 'player',
    previous: T[],
    next: T[],
    changes: Change[],
    added: LibraryEntryRef[],
    removed: LibraryEntryRef[],
  ): void {
    const nextByName = new Map(
      next.map((entry) => [this.normalizeName(entry.name), entry]),
    );
    const previousByName = new Map(
      previous.map((entry) => [this.normalizeName(entry.name), entry]),
    );
    previous.forEach((entry) => {
      const key = this.normalizeName(entry.name);
      const updated = nextByName.get(key);
      if (!updated) {
        const removedEntry = { type, name: entry.name, value: { ...entry } };
        removed.push(removedEntry);
        changes.push({
          entity: 'library',
          identity: key,
          name: entry.name,
          field: 'entry',
          oldValue: { ...entry },
          newValue: null,
        });
      } else if (type === 'monster') {
        const oldMonster = entry as MonsterTemplate;
        const newMonster = updated as MonsterTemplate;
        if (oldMonster.maxHitPoint !== newMonster.maxHitPoint)
          changes.push({
            entity: 'library',
            identity: key,
            name: entry.name,
            field: 'maxHitPoint',
            oldValue: oldMonster.maxHitPoint,
            newValue: newMonster.maxHitPoint,
          });
      } else {
        const oldPlayer = entry as PlayerTemplate;
        const newPlayer = updated as PlayerTemplate;
        if (oldPlayer.isAlive !== newPlayer.isAlive)
          changes.push({
            entity: 'library',
            identity: key,
            name: entry.name,
            field: 'isAlive',
            oldValue: oldPlayer.isAlive,
            newValue: newPlayer.isAlive,
          });
      }
    });
    next.forEach((entry) => {
      const key = this.normalizeName(entry.name);
      if (previousByName.has(key)) return;
      added.push({ type, name: entry.name, value: { ...entry } });
      changes.push({
        entity: 'library',
        identity: key,
        name: entry.name,
        field: 'entry',
        oldValue: null,
        newValue: { ...entry },
      });
    });
  }

  private deepFreeze<T>(value: T): T {
    if (value === null || typeof value !== 'object' || Object.isFrozen(value))
      return value;
    Object.values(value).forEach((child) => this.deepFreeze(child));
    return Object.freeze(value);
  }
}
