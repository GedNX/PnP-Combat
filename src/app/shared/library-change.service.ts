import { Injectable } from '@angular/core';
import {
  Character,
  EncounterTemplate,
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
  entity: 'library' | 'participant' | 'template' | 'death-lock';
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
  source: 'editor' | 'import' | 'participant';
  baseSnapshot: string;
  libraryChanges: Change[];
  participantChanges: Change[];
  templateChanges: Change[];
  removedParticipants: ParticipantRef[];
  addedParticipants: ParticipantRef[];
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
        | 'referenced-template'
        | 'invalid-import'
        | 'combat-active'
        | 'editing-closed'
        | 'editing-active'
        | 'stale-plan'
        | 'save-failed';
      relatedTemplates?: string[];
      diagnostics?: string[];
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
    source: 'editor' | 'participant' = 'editor',
    participantToAdd?: Character,
  ): LibraryChangeResult<LibraryChangePlan> {
    const guardError = this.getEditGuardError(source);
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
    const templateChanges: Change[] = [];
    const removedParticipants: ParticipantRef[] = [];
    const addedParticipants: ParticipantRef[] = [];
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
        state.encounterTemplates = state.encounterTemplates.map((template) => {
          let templateUpdated = false;
          const monsters = template.monsters.map((encounterMonster, index) => {
            if (
              this.normalizeName(encounterMonster.name) !==
                this.normalizeName(monster.name) ||
              encounterMonster.maxHitPoint !== monster.maxHitPoint
            )
              return encounterMonster;
            templateUpdated = true;
            templateChanges.push({
              entity: 'template',
              identity: `${this.normalizeName(template.name)}:${index}`,
              name: `${template.name} — ${encounterMonster.name} #${index + 1}`,
              field: 'maxHitPoint',
              oldValue: encounterMonster.maxHitPoint,
              newValue: command.maxHitPoint,
            });
            return {
              ...encounterMonster,
              maxHitPoint: command.maxHitPoint,
            };
          });
          return templateUpdated ? { ...template, monsters } : template;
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
      if (!deletingPlayer) {
        const relatedTemplates = state.encounterTemplates
          .filter((encounterTemplate) =>
            encounterTemplate.monsters.some(
              (monster) => this.normalizeName(monster.name) === normalizedName,
            ),
          )
          .map(({ name }) => name);
        if (relatedTemplates.length > 0)
          return {
            ok: false,
            error: 'referenced-template',
            relatedTemplates,
          };
      }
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

    if (participantToAdd) {
      const addedParticipant = participantToAdd.clone();
      state.preparation = [...state.preparation, addedParticipant];
      addedParticipants.push(this.participantRef(addedParticipant));
    }

    return {
      ok: true,
      value: this.deepFreeze({
        source,
        baseSnapshot: snapshot.snapshot,
        libraryChanges,
        participantChanges,
        templateChanges,
        removedParticipants,
        addedParticipants,
        addedLibraryEntries,
        removedLibraryEntries,
        nextState: state,
      }),
    };
  }

  planParticipantAddition(
    character: Character,
  ): LibraryChangeResult<LibraryChangePlan | null> {
    const guardError = this.getEditGuardError('participant');
    if (guardError) return { ok: false, error: guardError };
    if (character.isPlayer || character.maxHitPoint === null)
      return { ok: true, value: null };
    const snapshot = this.storage.loadLibraryPreparationSnapshot();
    if (!snapshot) return { ok: false, error: 'missing-state' };
    const existing = snapshot.state.monsters.find(
      ({ name }) =>
        this.normalizeName(name) === this.normalizeName(character.name),
    );
    if (existing)
      return this.planLibraryChange(
        {
          type: 'update-monster-hit-points',
          name: existing.name,
          maxHitPoint: character.maxHitPoint,
        },
        'participant',
        character,
      );

    const addedMonster = {
      name: character.name.trim(),
      maxHitPoint: character.maxHitPoint,
    };
    const addedCharacter = character.clone();
    const libraryEntry: LibraryEntryRef = {
      type: 'monster',
      name: addedMonster.name,
      value: { ...addedMonster },
    };
    return {
      ok: true,
      value: this.deepFreeze({
        source: 'participant',
        baseSnapshot: snapshot.snapshot,
        libraryChanges: [
          {
            entity: 'library',
            identity: this.normalizeName(addedMonster.name),
            name: addedMonster.name,
            field: 'entry',
            oldValue: null,
            newValue: { ...addedMonster },
          },
        ],
        participantChanges: [],
        templateChanges: [],
        removedParticipants: [],
        addedParticipants: [this.participantRef(addedCharacter)],
        addedLibraryEntries: [libraryEntry],
        removedLibraryEntries: [],
        nextState: {
          ...snapshot.state,
          monsters: [...snapshot.state.monsters, addedMonster],
          preparation: [...snapshot.state.preparation, addedCharacter],
        },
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
    if (!incoming)
      return {
        ok: false,
        error: 'invalid-import',
        diagnostics: this.library.lastImportParseError
          ? [this.library.lastImportParseError]
          : undefined,
      };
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

    const templateChanges: Change[] = [];
    let templates =
      incoming.encounterTemplates === null
        ? state.encounterTemplates.map((template) =>
            this.cloneEncounterTemplate(template),
          )
        : this.mergeEncounterTemplates(
            state.encounterTemplates,
            incoming.encounterTemplates,
            mode,
          );
    const targetMonsterNames = new Set(
      monsters.map(({ name }) => this.normalizeName(name)),
    );
    const templateDiagnostics = [...incoming.templateDiagnostics];
    const reportedReferences = new Set<string>();
    incoming.templateRows.forEach((row) => {
      row.monsterNames.forEach((name) => {
        if (targetMonsterNames.has(this.normalizeName(name))) return;
        const key = `${this.normalizeName(row.name ?? '')}:${this.normalizeName(name)}`;
        reportedReferences.add(key);
        templateDiagnostics.push(
          `Zeile ${row.line}: Vorlage ${row.name ? `„${row.name}“` : `in Zeile ${row.line}`} verweist auf das fehlende Bibliotheksmonster „${name}“.`,
        );
      });
    });
    templates.forEach((template) => {
      template.monsters.forEach((monster) => {
        if (targetMonsterNames.has(this.normalizeName(monster.name))) return;
        const key = `${this.normalizeName(template.name)}:${this.normalizeName(monster.name)}`;
        if (reportedReferences.has(key)) return;
        templateDiagnostics.push(
          `Vorlage „${template.name}“ verweist auf das fehlende Bibliotheksmonster „${monster.name}“.`,
        );
      });
    });
    if (templateDiagnostics.length > 0)
      return {
        ok: false,
        error: 'invalid-import',
        diagnostics: [...new Set(templateDiagnostics)],
      };

    templates = this.updateInheritedTemplateHitPoints(
      state.encounterTemplates,
      oldMonsters,
      monsters,
      templates,
    );
    templateChanges.push(
      ...this.templateDiffs(state.encounterTemplates, templates),
    );

    const libraryChanges: Change[] = [];
    const participantChanges: Change[] = [];
    const removedParticipants: ParticipantRef[] = [];
    const addedParticipants: ParticipantRef[] = [];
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
    state.encounterTemplates = templates;

    return {
      ok: true,
      value: this.deepFreeze({
        source: 'import',
        baseSnapshot: snapshot.snapshot,
        libraryChanges,
        participantChanges,
        templateChanges,
        removedParticipants,
        addedParticipants,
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
    if (plan.source === 'participant' && this.libraryEditing.isEditing())
      return { ok: false, error: 'editing-active' };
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
        templateChanges: plan.templateChanges,
        removedParticipants: plan.removedParticipants,
        addedParticipants: plan.addedParticipants,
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

  private getEditGuardError(
    source: 'editor' | 'participant',
  ): 'combat-active' | 'editing-closed' | 'editing-active' | null {
    if (this.combat.isCombatActive()) return 'combat-active';
    if (source === 'editor' && !this.libraryEditing.isEditing())
      return 'editing-closed';
    if (source === 'participant' && this.libraryEditing.isEditing())
      return 'editing-active';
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
        this.normalizeName(template.name),
        index,
      ]),
    );
    incoming.forEach((template) => {
      const key = this.normalizeName(template.name);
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

  private updateInheritedTemplateHitPoints(
    currentTemplates: EncounterTemplate[],
    oldMonsters: MonsterTemplate[],
    newMonsters: MonsterTemplate[],
    templates: EncounterTemplate[],
  ): EncounterTemplate[] {
    const oldByName = new Map(
      oldMonsters.map((monster) => [this.normalizeName(monster.name), monster]),
    );
    const newByName = new Map(
      newMonsters.map((monster) => [this.normalizeName(monster.name), monster]),
    );
    return templates.map((template) => {
      const previous = currentTemplates.find(
        ({ name }) =>
          this.normalizeName(name) === this.normalizeName(template.name),
      );
      return {
        ...template,
        monsters: template.monsters.map((monster, index) => {
          const currentMonster = oldByName.get(
            this.normalizeName(monster.name),
          );
          const nextMonster = newByName.get(this.normalizeName(monster.name));
          const previousInstance = previous?.monsters[index];
          const value = previousInstance ?? monster;
          return currentMonster &&
            nextMonster &&
            currentMonster.maxHitPoint !== nextMonster.maxHitPoint &&
            value.maxHitPoint === currentMonster.maxHitPoint
            ? { ...monster, maxHitPoint: nextMonster.maxHitPoint }
            : { ...monster };
        }),
      };
    });
  }

  private templateDiffs(
    previous: EncounterTemplate[],
    next: EncounterTemplate[],
  ): Change[] {
    const changes: Change[] = [];
    const nextByName = new Map(
      next.map((template) => [this.normalizeName(template.name), template]),
    );
    const previousByName = new Map(
      previous.map((template) => [this.normalizeName(template.name), template]),
    );
    previous.forEach((template) => {
      const key = this.normalizeName(template.name);
      const updated = nextByName.get(key);
      if (!updated) {
        changes.push({
          entity: 'template',
          identity: key,
          name: template.name,
          field: 'entry',
          oldValue: this.cloneEncounterTemplate(template),
          newValue: null,
        });
        return;
      }
      if (template.name !== updated.name)
        changes.push({
          entity: 'template',
          identity: key,
          name: template.name,
          field: 'name',
          oldValue: template.name,
          newValue: updated.name,
        });
      if (
        JSON.stringify(template.monsters) !== JSON.stringify(updated.monsters)
      )
        changes.push({
          entity: 'template',
          identity: key,
          name: template.name,
          field: 'monsters',
          oldValue: template.monsters.map((monster) => ({ ...monster })),
          newValue: updated.monsters.map((monster) => ({ ...monster })),
        });
    });
    next.forEach((template) => {
      const key = this.normalizeName(template.name);
      if (previousByName.has(key)) return;
      changes.push({
        entity: 'template',
        identity: key,
        name: template.name,
        field: 'entry',
        oldValue: null,
        newValue: this.cloneEncounterTemplate(template),
      });
    });
    return changes;
  }

  private cloneEncounterTemplate(
    template: EncounterTemplate,
  ): EncounterTemplate {
    return {
      name: template.name,
      monsters: template.monsters.map((monster) => ({ ...monster })),
    };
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
