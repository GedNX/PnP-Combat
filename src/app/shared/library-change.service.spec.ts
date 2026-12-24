import { Character } from '../model/character.model';
import { BrowserStorageService } from './browser-storage.service';
import { CharacterStorageService } from './character-storage.service';
import { LibraryChangeService } from './library-change.service';
import { CombatService } from './combat.service';
import { LibraryEditingService } from './library-editing.service';
import { CharacterLibraryService } from './character-library.service';

describe('LibraryChangeService', () => {
  let browserStorage: BrowserStorageService;
  let storage: CharacterStorageService;
  let library: CharacterLibraryService;
  let combat: CombatService;
  let libraryEditing: LibraryEditingService;
  let service: LibraryChangeService;

  beforeEach(() => {
    localStorage.clear();
    browserStorage = new BrowserStorageService();
    storage = new CharacterStorageService(browserStorage);
    libraryEditing = new LibraryEditingService();
    libraryEditing.setEditing(true);
    combat = new CombatService(browserStorage, libraryEditing);
    storage.saveLibrary(
      [{ name: 'Ogre', maxHitPoint: 10 }],
      [{ name: 'Ada', isAlive: false }],
    );
    library = new CharacterLibraryService(storage);
    service = new LibraryChangeService(
      storage,
      combat,
      libraryEditing,
      library,
    );
  });

  it('updates inherited HP for every matching participant and preserves custom values', () => {
    const fullHealth = new Character('OGRE', 10, false, 2, 4, 'full-health');
    fullHealth.initiative = 17;
    fullHealth.status = 'poisoned';
    fullHealth.followsId = 'ada-id';
    const wounded = new Character('Ogre', 10, false, 1, 8, 'wounded');
    wounded.setCurrentHitPoint(6);
    const customized = new Character('ogre', 15, false, 0, 9, 'customized');
    customized.setCurrentHitPoint(11);
    storage.savePreparation([fullHealth, wounded, customized]);

    const planned = service.planLibraryChange({
      type: 'update-monster-hit-points',
      name: ' ogRE ',
      maxHitPoint: 20,
    });

    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(Object.isFrozen(planned.value)).toBe(true);
    expect(Object.isFrozen(planned.value.nextState.preparation)).toBe(true);
    expect(Object.isFrozen(planned.value.participantChanges)).toBe(true);
    expect(planned.value.participantChanges).toEqual([
      expect.objectContaining({
        identity: 'full-health',
        field: 'maxHitPoint',
        oldValue: 10,
        newValue: 20,
      }),
      expect.objectContaining({
        identity: 'full-health',
        field: 'currentHitPoint',
        oldValue: 10,
        newValue: 20,
      }),
      expect.objectContaining({
        identity: 'wounded',
        field: 'maxHitPoint',
        oldValue: 10,
        newValue: 20,
      }),
    ]);

    expect(service.commitLibraryChange(planned.value)).toEqual(
      expect.objectContaining({ ok: true }),
    );
    const [savedFullHealth, savedWounded, savedCustomized] =
      storage.loadCurrentCharacters(false);
    expect(savedFullHealth).toMatchObject({
      id: 'full-health',
      name: 'OGRE',
      maxHitPoint: 20,
      currentHitPoint: 20,
      initiative: 17,
      status: 'poisoned',
      followsId: 'ada-id',
      dexterityModifier: 2,
      monsterNumber: 4,
    });
    expect(savedWounded).toMatchObject({
      id: 'wounded',
      maxHitPoint: 20,
      currentHitPoint: 6,
      monsterNumber: 8,
    });
    expect(savedCustomized).toMatchObject({
      id: 'customized',
      maxHitPoint: 15,
      currentHitPoint: 11,
      monsterNumber: 9,
    });
  });

  it('updates inherited template HP values while preserving custom HP and status', () => {
    const prepared = new Character('Ogre', 10, false, null, 1, 'prepared-ogre');
    prepared.status = 'Concentrating';
    storage.savePreparation([prepared]);
    const state = storage.loadLibraryPreparationState()!;
    expect(
      storage.saveLibraryPreparationState({
        ...state,
        encounterTemplates: [
          {
            name: 'Lower Hall',
            monsters: [
              { name: 'OGRE', maxHitPoint: 10, status: 'Guard' },
              { name: 'Ogre', maxHitPoint: 15, status: 'Wounded' },
            ],
          },
        ],
      }),
    ).toBe(true);

    const planned = service.planLibraryChange({
      type: 'update-monster-hit-points',
      name: 'Ogre',
      maxHitPoint: 20,
    });

    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.value.templateChanges).toEqual([
      expect.objectContaining({
        entity: 'template',
        name: 'Lower Hall — OGRE #1',
        field: 'maxHitPoint',
        oldValue: 10,
        newValue: 20,
      }),
    ]);
    expect(planned.value.nextState.encounterTemplates[0].monsters).toEqual([
      { name: 'OGRE', maxHitPoint: 20, status: 'Guard' },
      { name: 'Ogre', maxHitPoint: 15, status: 'Wounded' },
    ]);
    expect(planned.value.participantChanges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          entity: 'participant',
          identity: 'prepared-ogre',
          field: 'maxHitPoint',
          oldValue: 10,
          newValue: 20,
        }),
      ]),
    );
    expect(
      storage.loadLibraryPreparationState()?.encounterTemplates[0].monsters[0]
        .maxHitPoint,
    ).toBe(10);

    expect(service.commitLibraryChange(planned.value).ok).toBe(true);
    expect(
      storage.loadLibraryPreparationState()?.encounterTemplates[0].monsters,
    ).toEqual([
      { name: 'OGRE', maxHitPoint: 20, status: 'Guard' },
      { name: 'Ogre', maxHitPoint: 15, status: 'Wounded' },
    ]);
  });

  it('prevents deleting monsters required by templates and names those templates', () => {
    const state = storage.loadLibraryPreparationState()!;
    expect(
      storage.saveLibraryPreparationState({
        ...state,
        encounterTemplates: [
          {
            name: 'Lower Hall',
            monsters: [{ name: 'Ogre', maxHitPoint: 10, status: '' }],
          },
          {
            name: 'Finale',
            monsters: [{ name: 'OGRE', maxHitPoint: 14, status: 'Armored' }],
          },
        ],
      }),
    ).toBe(true);

    expect(
      service.planLibraryChange({ type: 'delete-monster', name: 'Ogre' }),
    ).toMatchObject({
      ok: false,
      error: 'referenced-template',
      relatedTemplates: ['Lower Hall', 'Finale'],
    });
    expect(storage.loadLibrary().monsters).toEqual([
      { name: 'Ogre', maxHitPoint: 10 },
    ]);
  });

  it('plans indirect monster changes and participant addition as one transaction', () => {
    libraryEditing.setEditing(false);
    const existing = new Character('Ogre', 10, false, null, 1, 'existing-ogre');
    storage.savePreparation([existing]);
    const state = storage.loadLibraryPreparationState()!;
    expect(
      storage.saveLibraryPreparationState({
        ...state,
        encounterTemplates: [
          {
            name: 'Lower Hall',
            monsters: [{ name: 'Ogre', maxHitPoint: 10, status: 'Guard' }],
          },
        ],
      }),
    ).toBe(true);
    const incoming = new Character('Ogre', 20, false, null, 2, 'new-ogre');

    const planned = service.planParticipantAddition(incoming);

    expect(planned.ok).toBe(true);
    if (!planned.ok || !planned.value) return;
    expect(planned.value.source).toBe('participant');
    expect(planned.value.templateChanges).toHaveLength(1);
    expect(planned.value.addedParticipants).toEqual([
      expect.objectContaining({ id: 'new-ogre', name: 'Ogre' }),
    ]);
    expect(planned.value.nextState.preparation).toHaveLength(2);
    expect(storage.loadLibraryPreparationState()?.preparation).toHaveLength(1);

    const committed = service.commitLibraryChange(planned.value);

    expect(committed.ok).toBe(true);
    expect(storage.loadLibraryPreparationState()).toMatchObject({
      monsters: [{ name: 'Ogre', maxHitPoint: 20 }],
      preparation: [
        expect.objectContaining({ id: 'existing-ogre', maxHitPoint: 20 }),
        expect.objectContaining({ id: 'new-ogre', maxHitPoint: 20 }),
      ],
      encounterTemplates: [
        {
          name: 'Lower Hall',
          monsters: [{ name: 'Ogre', maxHitPoint: 20, status: 'Guard' }],
        },
      ],
    });
  });

  it('plans a new library monster and its preparation participant together', () => {
    libraryEditing.setEditing(false);
    const incoming = new Character('Goblin', 7, false, null, 1, 'new-goblin');

    const planned = service.planParticipantAddition(incoming);

    expect(planned.ok).toBe(true);
    if (!planned.ok || !planned.value) return;
    expect(planned.value.libraryChanges).toEqual([
      expect.objectContaining({
        entity: 'library',
        field: 'entry',
        oldValue: null,
        newValue: { name: 'Goblin', maxHitPoint: 7 },
      }),
    ]);
    expect(planned.value.addedParticipants).toEqual([
      expect.objectContaining({ id: 'new-goblin', name: 'Goblin' }),
    ]);
    expect(storage.loadLibrary().monsters).toEqual([
      { name: 'Ogre', maxHitPoint: 10 },
    ]);
    expect(storage.loadLibraryPreparationState()?.preparation).toEqual([]);

    expect(service.commitLibraryChange(planned.value).ok).toBe(true);
    expect(storage.loadLibraryPreparationState()).toMatchObject({
      monsters: [
        { name: 'Ogre', maxHitPoint: 10 },
        { name: 'Goblin', maxHitPoint: 7 },
      ],
      preparation: [
        expect.objectContaining({ id: 'new-goblin', name: 'Goblin' }),
      ],
    });
  });

  it('plans deleting a dead player with a persistent normalized name lock', () => {
    const deadPlayer = new Character(' ada ', null, true, null, null, 'ada-id');
    const unrelated = new Character('Other', 12, false, null, 2, 'other-id');
    storage.savePreparation([deadPlayer, unrelated]);

    const planned = service.planLibraryChange({
      type: 'delete-player',
      name: 'ADA',
    });

    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.value.removedParticipants).toEqual([
      expect.objectContaining({ id: 'ada-id', name: ' ada ', isPlayer: true }),
    ]);
    expect(storage.loadLibraryPreparationState()?.players).toEqual([
      { name: 'Ada', isAlive: false },
    ]);
    expect(storage.loadLibraryPreparationState()?.deceasedPlayerNames).toEqual(
      [],
    );

    const committed = service.commitLibraryChange(planned.value);

    expect(committed.ok).toBe(true);
    expect(storage.loadLibraryPreparationState()).toMatchObject({
      players: [],
      deceasedPlayerNames: ['ada'],
      preparation: [expect.objectContaining({ id: 'other-id' })],
    });
  });

  it('deletes every matching monster participant without changing other participants', () => {
    storage.savePreparation([
      new Character('Ogre', 10, false, null, 1, 'ogre-1'),
      new Character(' OGRE ', 14, false, null, 2, 'ogre-2'),
      new Character('Goblin', 4, false, null, 3, 'goblin'),
    ]);

    const planned = service.planLibraryChange({
      type: 'delete-monster',
      name: 'ogre',
    });

    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.value.removedParticipants.map(({ id }) => id)).toEqual([
      'ogre-1',
      'ogre-2',
    ]);
    expect(service.commitLibraryChange(planned.value).ok).toBe(true);
    expect(storage.loadCurrentCharacters(false).map(({ id }) => id)).toEqual([
      'goblin',
    ]);
    expect(storage.loadLibrary().monsters).toEqual([]);
  });

  it('rejects stale plans without overwriting the newer state', () => {
    const planned = service.planLibraryChange({
      type: 'update-monster-hit-points',
      name: 'Ogre',
      maxHitPoint: 20,
    });
    const current = storage.loadLibraryPreparationState()!;
    expect(
      storage.saveLibraryPreparationState({
        ...current,
        players: [{ name: 'Borin', isAlive: true }],
      }),
    ).toBe(true);

    if (!planned.ok) throw new Error('Expected a change plan');
    expect(service.commitLibraryChange(planned.value)).toEqual({
      ok: false,
      error: 'stale-plan',
    });
    expect(storage.loadLibrary()).toEqual({
      monsters: [{ name: 'Ogre', maxHitPoint: 10 }],
      players: [{ name: 'Borin', isAlive: true }],
    });
  });

  it('reports a storage failure without changing the state', () => {
    const planned = service.planLibraryChange({
      type: 'update-monster-hit-points',
      name: 'Ogre',
      maxHitPoint: 20,
    });
    if (!planned.ok) throw new Error('Expected a change plan');
    const write = vi
      .spyOn(browserStorage, 'writeIfUnchanged')
      .mockReturnValue(false);

    expect(service.commitLibraryChange(planned.value)).toEqual({
      ok: false,
      error: 'save-failed',
    });
    write.mockRestore();
    expect(storage.loadLibrary().monsters).toEqual([
      { name: 'Ogre', maxHitPoint: 10 },
    ]);
  });

  it('rejects invalid hit points, missing entries, and duplicate names', () => {
    expect(
      service.planLibraryChange({
        type: 'update-monster-hit-points',
        name: 'Ogre',
        maxHitPoint: Number.NaN,
      }),
    ).toEqual({ ok: false, error: 'invalid-command' });
    expect(
      service.planLibraryChange({ type: 'delete-monster', name: 'Missing' }),
    ).toEqual({ ok: false, error: 'missing-entry' });

    const state = storage.loadLibraryPreparationState()!;
    expect(
      storage.saveLibraryPreparationState({
        ...state,
        monsters: [
          { name: 'Ogre', maxHitPoint: 10 },
          { name: ' OGRE ', maxHitPoint: 11 },
        ],
      }),
    ).toBe(false);
  });

  it('rejects plans when editing is closed or a combat is active', () => {
    libraryEditing.setEditing(false);
    expect(
      service.planLibraryChange({
        type: 'update-monster-hit-points',
        name: 'Ogre',
        maxHitPoint: 20,
      }),
    ).toEqual({ ok: false, error: 'editing-closed' });

    libraryEditing.setEditing(true);
    browserStorage.writeText('pnp-combat-active', 'true');
    expect(
      service.planLibraryChange({
        type: 'update-monster-hit-points',
        name: 'Ogre',
        maxHitPoint: 20,
      }),
    ).toEqual({ ok: false, error: 'combat-active' });
  });

  it('plans import updates, additions, and death-mark changes without preview', () => {
    const ogre = new Character('Ogre', 10, false, null, 2, 'ogre-id');
    ogre.setCurrentHitPoint(10);
    const ada = new Character('Ada', null, true, null, null, 'ada-id');
    storage.savePreparation([ogre, ada]);
    const content = JSON.stringify({
      monsters: [
        { name: 'Ogre', maxHitPoint: 20 },
        { name: 'Goblin', maxHitPoint: 7 },
      ],
      players: [{ name: 'Ada', isAlive: false }],
    });

    const planned = service.planLibraryImport(content, 'overwrite');

    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.value.source).toBe('import');
    expect(planned.value.addedLibraryEntries).toEqual([
      expect.objectContaining({ type: 'monster', name: 'Goblin' }),
    ]);
    expect(planned.value.libraryChanges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          entity: 'library',
          name: 'Ogre',
          field: 'maxHitPoint',
          oldValue: 10,
          newValue: 20,
        }),
      ]),
    );
    expect(planned.value.participantChanges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          identity: 'ogre-id',
          field: 'maxHitPoint',
          oldValue: 10,
          newValue: 20,
        }),
        expect.objectContaining({
          identity: 'ada-id',
          field: 'playerState',
          oldValue: 'normal',
          newValue: 'dead',
        }),
      ]),
    );

    const committed = service.commitLibraryChange(planned.value);

    expect(committed.ok).toBe(true);
    expect(storage.loadLibrary()).toEqual({
      monsters: [
        { name: 'Ogre', maxHitPoint: 20 },
        { name: 'Goblin', maxHitPoint: 7 },
      ],
      players: [{ name: 'Ada', isAlive: false }],
    });
    expect(storage.loadCurrentCharacters(false)).toMatchObject([
      { id: 'ogre-id', maxHitPoint: 20, currentHitPoint: 20 },
      { id: 'ada-id', playerState: 'dead' },
    ]);
  });

  it('keeps existing entries in add mode and reports only newly added templates', () => {
    const planned = service.planLibraryImport(
      JSON.stringify({
        monsters: [
          { name: 'OGRE', maxHitPoint: 99 },
          { name: 'Goblin', maxHitPoint: 7 },
        ],
        players: [{ name: 'Ada', isAlive: true }, { name: 'Borin' }],
      }),
      'add',
    );

    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.value.nextState.monsters).toEqual([
      { name: 'Ogre', maxHitPoint: 10 },
      { name: 'Goblin', maxHitPoint: 7 },
    ]);
    expect(planned.value.nextState.players).toEqual([
      { name: 'Ada', isAlive: false },
      { name: 'Borin', isAlive: true },
    ]);
    expect(planned.value.addedLibraryEntries).toEqual([
      expect.objectContaining({ type: 'monster', name: 'Goblin' }),
      expect.objectContaining({ type: 'player', name: 'Borin' }),
    ]);
    expect(planned.value.participantChanges).toEqual([]);
  });

  it('removes participants and leaves a death-name lock when replace deletes a dead player', () => {
    const deadPlayer = new Character('Ada', null, true, null, null, 'ada-id');
    deadPlayer.playerState = 'dead';
    const ogre = new Character('Ogre', 10, false, null, 1, 'ogre-id');
    storage.savePreparation([deadPlayer, ogre]);

    const planned = service.planLibraryImport(
      JSON.stringify({ monsters: [], players: [] }),
      'replace',
    );

    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.value.removedLibraryEntries).toHaveLength(2);
    expect(planned.value.removedParticipants.map(({ id }) => id)).toEqual([
      'ada-id',
      'ogre-id',
    ]);
    expect(service.commitLibraryChange(planned.value).ok).toBe(true);
    expect(storage.loadLibraryPreparationState()).toMatchObject({
      monsters: [],
      players: [],
      deceasedPlayerNames: ['ada'],
      preparation: [],
    });
  });

  it('preserves death-name locks in add mode and clears them only for explicit overwrite or replace', () => {
    const current = storage.loadLibraryPreparationState()!;
    expect(
      storage.saveLibraryPreparationState({
        ...current,
        players: [],
        deceasedPlayerNames: ['ada'],
      }),
    ).toBe(true);
    const replacePlan = service.planLibraryImport(
      JSON.stringify({ monsters: [], players: [] }),
      'replace',
    );
    expect(replacePlan.ok).toBe(true);
    if (!replacePlan.ok) return;
    expect(replacePlan.value.nextState.deceasedPlayerNames).toEqual(['ada']);
    expect(service.commitLibraryChange(replacePlan.value).ok).toBe(true);
    const aliveAda = JSON.stringify({
      monsters: [],
      players: [{ name: 'Ada', isAlive: true }],
    });

    const addPlan = service.planLibraryImport(aliveAda, 'add');
    expect(addPlan.ok).toBe(true);
    if (!addPlan.ok) return;
    expect(addPlan.value.nextState.deceasedPlayerNames).toEqual(['ada']);
    expect(addPlan.value.nextState.players).toEqual([]);
    expect(service.commitLibraryChange(addPlan.value).ok).toBe(true);

    const overwritePlan = service.planLibraryImport(aliveAda, 'overwrite');
    expect(overwritePlan.ok).toBe(true);
    if (!overwritePlan.ok) return;
    expect(overwritePlan.value.nextState.deceasedPlayerNames).toEqual([]);
    expect(overwritePlan.value.nextState.players).toEqual([
      { name: 'Ada', isAlive: true },
    ]);
  });

  it('applies add, overwrite, and replace modes to templates and reports previous and new values', () => {
    const prepared = new Character('Ogre', 10, false, null, 1, 'ogre-id');
    storage.savePreparation([prepared]);
    const initial = storage.loadLibraryPreparationState()!;
    expect(
      storage.saveLibraryPreparationState({
        ...initial,
        encounterTemplates: [
          {
            name: 'Hall',
            monsters: [{ name: 'Ogre', maxHitPoint: 10, status: 'Old guard' }],
          },
          {
            name: 'Legacy',
            monsters: [{ name: 'Ogre', maxHitPoint: 15, status: 'Custom' }],
          },
        ],
      }),
    ).toBe(true);
    const content = JSON.stringify({
      monsters: [
        { name: 'Ogre', maxHitPoint: 30 },
        { name: 'Goblin', maxHitPoint: 8 },
      ],
      players: [{ name: 'Ada', isAlive: false }],
      encounterTemplates: [
        {
          name: 'Hall',
          monsters: [
            { name: 'Ogre', maxHitPoint: 30, status: 'Updated guard' },
          ],
        },
        {
          name: 'New Hall',
          monsters: [{ name: 'Goblin', maxHitPoint: 8, status: '' }],
        },
      ],
    });

    const addPlan = service.planLibraryImport(content, 'add');
    expect(addPlan.ok).toBe(true);
    if (!addPlan.ok) return;
    expect(
      addPlan.value.nextState.encounterTemplates.map(({ name }) => name),
    ).toEqual(['Hall', 'Legacy', 'New Hall']);
    expect(addPlan.value.nextState.encounterTemplates[0].monsters[0]).toEqual({
      name: 'Ogre',
      maxHitPoint: 10,
      status: 'Old guard',
    });
    expect(addPlan.value.templateChanges).toEqual([
      expect.objectContaining({
        entity: 'template',
        field: 'entry',
        oldValue: null,
        newValue: expect.objectContaining({ name: 'New Hall' }),
      }),
    ]);
    expect(service.commitLibraryChange(addPlan.value).ok).toBe(true);

    const overwritePlan = service.planLibraryImport(content, 'overwrite');
    expect(overwritePlan.ok).toBe(true);
    if (!overwritePlan.ok) return;
    expect(overwritePlan.value.nextState.encounterTemplates).toEqual([
      {
        name: 'Hall',
        monsters: [{ name: 'Ogre', maxHitPoint: 30, status: 'Updated guard' }],
      },
      {
        name: 'Legacy',
        monsters: [{ name: 'Ogre', maxHitPoint: 15, status: 'Custom' }],
      },
      {
        name: 'New Hall',
        monsters: [{ name: 'Goblin', maxHitPoint: 8, status: '' }],
      },
    ]);
    expect(overwritePlan.value.participantChanges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          identity: 'ogre-id',
          field: 'maxHitPoint',
          oldValue: 10,
          newValue: 30,
        }),
      ]),
    );
    expect(overwritePlan.value.templateChanges).toEqual([
      expect.objectContaining({
        entity: 'template',
        field: 'monsters',
        oldValue: [{ name: 'Ogre', maxHitPoint: 10, status: 'Old guard' }],
        newValue: [{ name: 'Ogre', maxHitPoint: 30, status: 'Updated guard' }],
      }),
    ]);
    const overwriteReport = service.commitLibraryChange(overwritePlan.value);
    expect(overwriteReport.ok).toBe(true);
    if (overwriteReport.ok)
      expect(overwriteReport.value.templateChanges).toEqual(
        overwritePlan.value.templateChanges,
      );

    const replacePlan = service.planLibraryImport(content, 'replace');
    expect(replacePlan.ok).toBe(true);
    if (!replacePlan.ok) return;
    expect(
      replacePlan.value.nextState.encounterTemplates.map(({ name }) => name),
    ).toEqual(['Hall', 'New Hall']);
    expect(replacePlan.value.templateChanges).toEqual([
      expect.objectContaining({
        entity: 'template',
        name: 'Legacy',
        field: 'entry',
        newValue: null,
      }),
    ]);
  });

  it('preserves templates for old imports, but rejects missing references and replaces explicit empty lists', () => {
    const state = storage.loadLibraryPreparationState()!;
    expect(
      storage.saveLibraryPreparationState({
        ...state,
        encounterTemplates: [
          {
            name: 'Keep',
            monsters: [{ name: 'Ogre', maxHitPoint: 10, status: 'Guard' }],
          },
        ],
      }),
    ).toBe(true);
    const oldFile = JSON.stringify({
      monsters: [{ name: 'Ogre', maxHitPoint: 10 }],
      players: [{ name: 'Ada', isAlive: false }],
    });
    const oldPlan = service.planLibraryImport(oldFile, 'replace');
    expect(oldPlan.ok).toBe(true);
    if (!oldPlan.ok) return;
    expect(oldPlan.value.nextState.encounterTemplates).toEqual([
      {
        name: 'Keep',
        monsters: [{ name: 'Ogre', maxHitPoint: 10, status: 'Guard' }],
      },
    ]);

    const missingMonsterPlan = service.planLibraryImport(
      JSON.stringify({ monsters: [], players: [] }),
      'replace',
    );
    expect(missingMonsterPlan).toMatchObject({
      ok: false,
      error: 'invalid-import',
      diagnostics: [
        'Vorlage „Keep“ verweist auf das fehlende Bibliotheksmonster „Ogre“.',
      ],
    });

    const emptyListPlan = service.planLibraryImport(
      JSON.stringify({
        monsters: [{ name: 'Ogre', maxHitPoint: 10 }],
        players: [{ name: 'Ada', isAlive: false }],
        encounterTemplates: [],
      }),
      'replace',
    );
    expect(emptyListPlan.ok).toBe(true);
    if (!emptyListPlan.ok) return;
    expect(emptyListPlan.value.nextState.encounterTemplates).toEqual([]);
    expect(emptyListPlan.value.templateChanges).toEqual([
      expect.objectContaining({
        entity: 'template',
        name: 'Keep',
        field: 'entry',
        newValue: null,
      }),
    ]);
  });

  it('collects line-numbered template diagnostics for JSON and YAML without writing data', () => {
    const before = localStorage.getItem('pnp-combat-library-preparation');
    const malformedJson = JSON.stringify({
      monsters: [{ name: 'Ogre', maxHitPoint: 10 }],
      players: [],
      encounterTemplates: [
        {
          name: '',
          monsters: [{ name: 'Troll', maxHitPoint: 5, status: '' }],
        },
        { name: 'Cave', monsters: [] },
        {
          name: 'cave',
          monsters: [{ name: 'Goblin', maxHitPoint: 8, status: '' }],
        },
      ],
    });
    const jsonResult = service.planLibraryImport(malformedJson, 'replace');
    expect(jsonResult).toMatchObject({ ok: false, error: 'invalid-import' });
    expect(jsonResult.ok ? [] : jsonResult.diagnostics).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Vorlagenname ist leer (Zeile 1)'),
        expect.stringContaining('Zeile 1: Vorlage in Zeile 1'),
        expect.stringContaining(
          'Vorlage „Cave“ enthält keine Monster (Zeile 1)',
        ),
        expect.stringContaining('Doppelter Vorlagenname „cave“ in Zeile 1'),
        expect.stringContaining('Zeile 1: Vorlage „cave“'),
      ]),
    );

    const malformedYaml = [
      'monsters:',
      '  - name: Ogre',
      '    maxHitPoint: 10',
      'players: []',
      'encounterTemplates:',
      '  - name: ""',
      '    monsters:',
      '      - name: Troll',
      '        maxHitPoint: 5',
      '        status: Wounded',
      '  - name: Cave',
      '    monsters: []',
      '  - name: cave',
      '    monsters:',
      '      - name: Ogre',
      '        maxHitPoint: 10',
      '        status: Guard',
    ].join('\n');
    const yamlResult = service.planLibraryImport(malformedYaml, 'replace');
    expect(yamlResult).toMatchObject({ ok: false, error: 'invalid-import' });
    const yamlDiagnostics = yamlResult.ok ? [] : (yamlResult.diagnostics ?? []);
    expect(yamlDiagnostics).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Vorlagenname ist leer (Zeile 6)'),
        expect.stringContaining('Zeile 6: Vorlage in Zeile 6'),
        expect.stringContaining(
          'Vorlage „Cave“ enthält keine Monster (Zeile 11)',
        ),
        expect.stringContaining('Doppelter Vorlagenname „cave“ in Zeile 13'),
      ]),
    );
    expect(localStorage.getItem('pnp-combat-library-preparation')).toBe(before);
  });

  it('rejects invalid imports and refuses import planning during combat', () => {
    expect(service.planLibraryImport('{invalid', 'replace')).toMatchObject({
      ok: false,
      error: 'invalid-import',
    });
    const syntaxError = service.planLibraryImport('{invalid', 'replace');
    expect(!syntaxError.ok && syntaxError.diagnostics?.[0]).toContain(
      'Syntaxfehler in Zeile 1',
    );
    expect(
      service.planLibraryImport(
        JSON.stringify({
          monsters: [],
          players: [{ name: 'Ada', isAlive: true }],
          deceasedPlayerNames: ['ada'],
        }),
        'replace',
      ),
    ).toEqual({ ok: false, error: 'invalid-import' });
    browserStorage.writeText('pnp-combat-active', 'true');
    expect(
      service.planLibraryImport(
        JSON.stringify({ monsters: [], players: [] }),
        'replace',
      ),
    ).toEqual({ ok: false, error: 'combat-active' });
  });
});
