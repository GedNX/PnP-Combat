import { Injectable } from '@angular/core';
import {
  Character,
  EncounterMonster,
  EncounterTemplate,
  LibraryPreparationState,
  MonsterTemplate,
} from '../model/character.model';
import { CombatService } from './combat.service';
import { CharacterStorageService } from './character-storage.service';
import { LibraryEditingService } from './library-editing.service';
import { normalizeLibraryName } from './library-rules';

export interface EncounterTemplateLoadPreview {
  removedParticipants: Character[];
  addedParticipants: Character[];
}

export interface EncounterTemplatePlan {
  kind: 'save' | 'delete' | 'load';
  snapshot: string;
  nextState: LibraryPreparationState;
  preview?: EncounterTemplateLoadPreview;
}

export type EncounterTemplateResult<T> =
  | { ok: true; value: T }
  | {
      ok: false;
      error:
        | 'invalid-template'
        | 'missing-state'
        | 'missing-template'
        | 'combat-active'
        | 'editing-active'
        | 'stale-plan'
        | 'save-failed';
    };

@Injectable({ providedIn: 'root' })
export class EncounterTemplateService {
  constructor(
    private readonly storage: CharacterStorageService,
    private readonly combat: CombatService,
    private readonly libraryEditing: LibraryEditingService,
  ) {}

  loadTemplates(): EncounterTemplate[] | null {
    const snapshot = this.storage.loadLibraryPreparationSnapshot();
    return snapshot
      ? snapshot.state.encounterTemplates.map((template) =>
          this.cloneTemplate(template),
        )
      : null;
  }

  planSave(
    value: EncounterTemplate,
    existingName: string | null = null,
  ): EncounterTemplateResult<EncounterTemplatePlan> {
    const guardError = this.guardError();
    if (guardError) return { ok: false, error: guardError };
    const snapshot = this.storage.loadLibraryPreparationSnapshot();
    if (!snapshot) return { ok: false, error: 'missing-state' };
    const template = this.normalizeTemplate(value, snapshot.state.monsters);
    if (!template) return { ok: false, error: 'invalid-template' };

    const templates = snapshot.state.encounterTemplates.map((item) =>
      this.cloneTemplate(item),
    );
    const existingIndex =
      existingName === null
        ? -1
        : templates.findIndex(
            ({ name }) =>
              normalizeLibraryName(name) === normalizeLibraryName(existingName),
          );
    if (existingName !== null && existingIndex < 0)
      return { ok: false, error: 'missing-template' };
    if (
      templates.some(
        ({ name }, index) =>
          index !== existingIndex &&
          normalizeLibraryName(name) === normalizeLibraryName(template.name),
      )
    )
      return { ok: false, error: 'invalid-template' };

    if (existingIndex < 0) templates.push(template);
    else templates[existingIndex] = template;
    return {
      ok: true,
      value: this.createPlan('save', snapshot.snapshot, {
        ...snapshot.state,
        encounterTemplates: templates,
      }),
    };
  }

  planDelete(name: string): EncounterTemplateResult<EncounterTemplatePlan> {
    const guardError = this.guardError();
    if (guardError) return { ok: false, error: guardError };
    const snapshot = this.storage.loadLibraryPreparationSnapshot();
    if (!snapshot) return { ok: false, error: 'missing-state' };
    const normalizedName = normalizeLibraryName(name);
    const index = snapshot.state.encounterTemplates.findIndex(
      (template) => normalizeLibraryName(template.name) === normalizedName,
    );
    if (index < 0) return { ok: false, error: 'missing-template' };

    return {
      ok: true,
      value: this.createPlan('delete', snapshot.snapshot, {
        ...snapshot.state,
        encounterTemplates: snapshot.state.encounterTemplates
          .filter((_, templateIndex) => templateIndex !== index)
          .map((template) => this.cloneTemplate(template)),
      }),
    };
  }

  planLoad(name: string): EncounterTemplateResult<EncounterTemplatePlan> {
    const guardError = this.guardError();
    if (guardError) return { ok: false, error: guardError };
    const snapshot = this.storage.loadLibraryPreparationSnapshot();
    if (!snapshot) return { ok: false, error: 'missing-state' };
    const normalizedName = normalizeLibraryName(name);
    const template = snapshot.state.encounterTemplates.find(
      (item) => normalizeLibraryName(item.name) === normalizedName,
    );
    if (!template) return { ok: false, error: 'missing-template' };

    const addedParticipants = template.monsters.map((monster, index) => {
      const character = new Character(
        monster.name,
        monster.maxHitPoint,
        false,
        null,
        index + 1,
      );
      character.status = monster.status;
      return character;
    });
    const retainedPlayers = snapshot.state.preparation
      .filter((character) => character.isPlayer)
      .map((character) => character.clone());
    return {
      ok: true,
      value: this.createPlan(
        'load',
        snapshot.snapshot,
        {
          ...snapshot.state,
          preparation: [...retainedPlayers, ...addedParticipants],
        },
        {
          removedParticipants: snapshot.state.preparation
            .filter((character) => !character.isPlayer)
            .map((character) => character.clone()),
          addedParticipants: addedParticipants.map((character) =>
            character.clone(),
          ),
        },
      ),
    };
  }

  commitPlan(
    plan: EncounterTemplatePlan,
  ): EncounterTemplateResult<LibraryPreparationState> {
    const guardError = this.guardError();
    if (guardError) return { ok: false, error: guardError };
    const latest = this.storage.loadLibraryPreparationSnapshot();
    if (!latest) return { ok: false, error: 'missing-state' };
    if (latest.snapshot !== plan.snapshot)
      return { ok: false, error: 'stale-plan' };
    const commitGuardError = this.guardError();
    if (commitGuardError) return { ok: false, error: commitGuardError };
    if (
      !this.storage.saveLibraryPreparationState(plan.nextState, plan.snapshot)
    ) {
      const current = this.storage.loadLibraryPreparationSnapshot();
      return {
        ok: false,
        error:
          current?.snapshot === plan.snapshot ? 'save-failed' : 'stale-plan',
      };
    }
    return { ok: true, value: this.cloneState(plan.nextState) };
  }

  private guardError(): 'combat-active' | 'editing-active' | null {
    if (this.combat.isCombatActive()) return 'combat-active';
    if (this.libraryEditing.isEditing()) return 'editing-active';
    return null;
  }

  private normalizeTemplate(
    value: EncounterTemplate,
    libraryMonsters: MonsterTemplate[],
  ): EncounterTemplate | null {
    if (
      value === null ||
      typeof value !== 'object' ||
      typeof value.name !== 'string' ||
      value.name.trim().length === 0 ||
      !Array.isArray(value.monsters) ||
      value.monsters.length === 0
    )
      return null;
    const libraryNames = new Set(
      libraryMonsters.map(({ name }) => normalizeLibraryName(name)),
    );
    const monsters: EncounterMonster[] = [];
    for (const monster of value.monsters) {
      if (
        monster === null ||
        typeof monster !== 'object' ||
        typeof monster.name !== 'string' ||
        monster.name.trim().length === 0 ||
        !Number.isFinite(monster.maxHitPoint) ||
        monster.maxHitPoint < 0 ||
        typeof monster.status !== 'string' ||
        !libraryNames.has(normalizeLibraryName(monster.name))
      )
        return null;
      monsters.push({
        name: monster.name.trim(),
        maxHitPoint: monster.maxHitPoint,
        status: monster.status,
      });
    }
    return { name: value.name.trim(), monsters };
  }

  private createPlan(
    kind: EncounterTemplatePlan['kind'],
    snapshot: string,
    nextState: LibraryPreparationState,
    preview?: EncounterTemplateLoadPreview,
  ): EncounterTemplatePlan {
    return {
      kind,
      snapshot,
      nextState: this.cloneState(nextState),
      ...(preview
        ? {
            preview: {
              removedParticipants: preview.removedParticipants.map(
                (character) => character.clone(),
              ),
              addedParticipants: preview.addedParticipants.map((character) =>
                character.clone(),
              ),
            },
          }
        : {}),
    };
  }

  private cloneTemplate(template: EncounterTemplate): EncounterTemplate {
    return {
      name: template.name,
      monsters: template.monsters.map((monster) => ({ ...monster })),
    };
  }

  private cloneState(state: LibraryPreparationState): LibraryPreparationState {
    return {
      ...state,
      monsters: state.monsters.map((monster) => ({ ...monster })),
      players: state.players.map((player) => ({ ...player })),
      preparation: state.preparation.map((character) => character.clone()),
      deceasedPlayerNames: [...state.deceasedPlayerNames],
      encounterTemplates: state.encounterTemplates.map((template) =>
        this.cloneTemplate(template),
      ),
    };
  }
}
