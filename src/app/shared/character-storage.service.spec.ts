import { Character } from '../model/character.model';
import { BrowserStorageService } from './browser-storage.service';
import { CharacterStorageService } from './character-storage.service';

describe('CharacterStorageService', () => {
  let service: CharacterStorageService;

  const store = (key: string, value: unknown): void => {
    localStorage.setItem(key, JSON.stringify(value));
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    service = new CharacterStorageService(new BrowserStorageService());
  });

  it('round-trips monster and player templates', () => {
    const monsters = [{ name: 'Ogre', maxHitPoint: 30 }];
    const players = [
      { name: 'Ada', isAlive: true },
      { name: 'Borin', isAlive: false },
    ];

    service.saveMonsters(monsters);
    service.savePlayers(players);

    expect(service.loadMonsters()).toEqual(monsters);
    expect(service.loadPlayers()).toEqual(players);
    expect(
      JSON.parse(localStorage.getItem('pnp-combat-library-preparation')!)
        .players,
    ).toEqual(players);
  });

  it('round-trips encounter templates and keeps their monster values independent', () => {
    service.saveLibrary([{ name: 'Ogre', maxHitPoint: 30 }], []);
    const state = service.loadLibraryPreparationState()!;
    const encounterTemplates = [
      {
        name: 'Ruined Keep',
        monsters: [
          { name: 'Ogre', maxHitPoint: 30, status: 'Guarding the gate' },
          { name: 'OGRE', maxHitPoint: 18, status: 'Wounded' },
        ],
      },
    ];

    expect(
      service.saveLibraryPreparationState({ ...state, encounterTemplates }),
    ).toBe(true);
    const loaded = service.loadLibraryPreparationState()!;
    expect(loaded.encounterTemplates).toEqual(encounterTemplates);

    loaded.encounterTemplates[0].monsters[0].status = 'Changed outside storage';
    expect(service.loadLibraryPreparationState()!.encounterTemplates).toEqual(
      encounterTemplates,
    );
  });

  it('reads version 1 as version 2 without persisting the migration immediately', () => {
    const oldState = {
      version: 1,
      monsters: [{ name: 'Ogre', maxHitPoint: 30 }],
      players: [{ name: 'Ada', isAlive: true }],
      preparation: [],
      deceasedPlayerNames: [],
    };
    store('pnp-combat-library-preparation', oldState);
    const raw = localStorage.getItem('pnp-combat-library-preparation');

    const migratedState = service.loadLibraryPreparationState()!;

    expect(migratedState).toMatchObject({
      version: 2,
      monsters: oldState.monsters,
      players: oldState.players,
      preparation: [],
      deceasedPlayerNames: [],
      encounterTemplates: [],
    });
    expect(localStorage.getItem('pnp-combat-library-preparation')).toBe(raw);
    expect(service.saveLibraryPreparationState(migratedState)).toBe(true);
    expect(
      JSON.parse(localStorage.getItem('pnp-combat-library-preparation')!),
    ).toMatchObject({ version: 2, encounterTemplates: [] });
  });

  it('rejects invalid encounter templates without changing the saved state', () => {
    service.saveLibrary([{ name: 'Ogre', maxHitPoint: 30 }], []);
    const state = service.loadLibraryPreparationState()!;
    const raw = localStorage.getItem('pnp-combat-library-preparation');
    const validMonster = { name: 'Ogre', maxHitPoint: 30, status: '' };
    const invalidTemplates = [
      [{ name: ' ', monsters: [validMonster] }],
      [
        { name: 'Keep', monsters: [validMonster] },
        { name: ' keep ', monsters: [validMonster] },
      ],
      [{ name: 'Empty', monsters: [] }],
      [
        {
          name: 'Missing Monster',
          monsters: [{ ...validMonster, name: 'Troll' }],
        },
      ],
      [
        {
          name: 'Negative HP',
          monsters: [{ ...validMonster, maxHitPoint: -1 }],
        },
      ],
    ];

    invalidTemplates.forEach((encounterTemplates) => {
      expect(
        service.saveLibraryPreparationState({ ...state, encounterTemplates }),
      ).toBe(false);
      expect(localStorage.getItem('pnp-combat-library-preparation')).toBe(raw);
    });
  });

  it('rejects invalid stored encounter references without overwriting them', () => {
    const invalidState = {
      version: 2,
      monsters: [{ name: 'Ogre', maxHitPoint: 30 }],
      players: [],
      preparation: [],
      deceasedPlayerNames: [],
      encounterTemplates: [
        {
          name: 'Keep',
          monsters: [{ name: 'Troll', maxHitPoint: 8, status: '' }],
        },
      ],
    };
    store('pnp-combat-library-preparation', invalidState);
    const raw = localStorage.getItem('pnp-combat-library-preparation');
    const reloaded = new CharacterStorageService(new BrowserStorageService());

    expect(reloaded.loadLibraryPreparationState()).toBeNull();
    expect(reloaded.hasInvalidLibraryPreparationState).toBe(true);
    expect(localStorage.getItem('pnp-combat-library-preparation')).toBe(raw);
  });

  it('does not overwrite a stale version 1 snapshot while migrating it', () => {
    store('pnp-combat-library-preparation', {
      version: 1,
      monsters: [{ name: 'Ogre', maxHitPoint: 30 }],
      players: [],
      preparation: [],
      deceasedPlayerNames: [],
    });
    const first = new CharacterStorageService(new BrowserStorageService());
    const second = new CharacterStorageService(new BrowserStorageService());
    const firstState = first.loadLibraryPreparationState()!;
    const secondState = second.loadLibraryPreparationState()!;

    expect(first.saveLibraryPreparationState(firstState)).toBe(true);
    expect(second.saveLibraryPreparationState(secondState)).toBe(false);
    expect(
      JSON.parse(localStorage.getItem('pnp-combat-library-preparation')!),
    ).toMatchObject({ version: 2, encounterTemplates: [] });
  });

  it('does not persist a version 1 migration when the snapshot write fails', () => {
    store('pnp-combat-library-preparation', {
      version: 1,
      monsters: [{ name: 'Ogre', maxHitPoint: 30 }],
      players: [],
      preparation: [],
      deceasedPlayerNames: [],
    });
    const raw = localStorage.getItem('pnp-combat-library-preparation');
    const migratedState = service.loadLibraryPreparationState()!;
    vi.spyOn(
      BrowserStorageService.prototype,
      'writeIfUnchanged',
    ).mockReturnValue(false);

    expect(service.saveLibraryPreparationState(migratedState)).toBe(false);
    expect(localStorage.getItem('pnp-combat-library-preparation')).toBe(raw);
  });

  it('migrates valid library and preparation data into one versioned state', () => {
    store('pnp-combat-library', {
      monsters: [{ name: 'Ogre', maxHitPoint: 30 }],
      players: [{ name: 'Ada', isAlive: true }],
      legacyPlayersMigrated: true,
      legacyStoragesMigrated: true,
    });
    const preparation = [
      {
        name: 'Ogre',
        maxHitPoint: 30,
        isPlayer: false,
        monsterNumber: 4,
        id: 'ogre-id',
        currentHitPoint: 18,
      },
    ];
    store('pnp-combat-preparation', preparation);

    expect(
      service.loadCurrentCharacters(false).map((character) => ({
        id: character.id,
        name: character.name,
        currentHitPoint: character.currentHitPoint,
      })),
    ).toEqual([{ id: 'ogre-id', name: 'Ogre', currentHitPoint: 18 }]);
    expect(
      JSON.parse(localStorage.getItem('pnp-combat-library-preparation')!),
    ).toMatchObject({
      version: 2,
      monsters: [{ name: 'Ogre', maxHitPoint: 30 }],
      players: [{ name: 'Ada', isAlive: true }],
      deceasedPlayerNames: [],
      encounterTemplates: [],
      preparation: [expect.objectContaining({ id: 'ogre-id' })],
    });
  });

  it('does not migrate malformed preparation data or remove its source', () => {
    const raw = '[{"name":"Missing HP","isPlayer":false}]';
    localStorage.setItem('pnp-combat-preparation', raw);

    expect(service.loadCurrentCharacters(false)).toEqual([]);
    expect(service.hasInvalidCurrentState).toBe(true);
    expect(localStorage.getItem('pnp-combat-preparation')).toBe(raw);
    expect(localStorage.getItem('pnp-combat-library-preparation')).toBeNull();
  });

  it.each(['"invalid"', 'true', '-1', '1e400'])(
    'does not migrate a monster with invalid current hit points (%s)',
    (currentHitPoint) => {
      const raw = `[{"name":"Ogre","maxHitPoint":10,"isPlayer":false,"currentHitPoint":${currentHitPoint}}]`;
      localStorage.setItem('pnp-combat-preparation', raw);

      expect(service.loadCurrentCharacters(false)).toEqual([]);
      expect(service.hasInvalidCurrentState).toBe(true);
      expect(localStorage.getItem('pnp-combat-preparation')).toBe(raw);
      expect(localStorage.getItem('pnp-combat-library-preparation')).toBeNull();
    },
  );

  it('uses maximum hit points for legacy missing/null values and ignores player hit points', () => {
    store('pnp-combat-preparation', [
      { name: 'Missing Current', maxHitPoint: 10, isPlayer: false },
      {
        name: 'Null Current',
        maxHitPoint: 12,
        isPlayer: false,
        currentHitPoint: null,
      },
      {
        name: 'Ada',
        maxHitPoint: 99,
        isPlayer: true,
        currentHitPoint: 5,
      },
    ]);

    expect(
      service.loadCurrentCharacters(false).map((character) => ({
        name: character.name,
        currentHitPoint: character.currentHitPoint,
      })),
    ).toEqual([
      { name: 'Missing Current', currentHitPoint: 10 },
      { name: 'Null Current', currentHitPoint: 12 },
      { name: 'Ada', currentHitPoint: null },
    ]);
  });

  it('keeps both legacy sources untouched when the shared-state write fails', () => {
    store('pnp-combat-library', {
      monsters: [{ name: 'Ogre', maxHitPoint: 30 }],
      players: [],
      legacyPlayersMigrated: true,
      legacyStoragesMigrated: true,
    });
    store('pnp-combat-preparation', [
      { name: 'Ogre', maxHitPoint: 30, isPlayer: false, id: 'ogre-id' },
    ]);
    const library = localStorage.getItem('pnp-combat-library');
    const preparation = localStorage.getItem('pnp-combat-preparation');
    const writeIfUnchanged = BrowserStorageService.prototype.writeIfUnchanged;
    vi.spyOn(
      BrowserStorageService.prototype,
      'writeIfUnchanged',
    ).mockImplementation(function (
      this: BrowserStorageService,
      key: string,
      expected: string | null,
      value: unknown,
    ) {
      if (key === 'pnp-combat-library-preparation') return false;
      return writeIfUnchanged.call(this, key, expected, value);
    });

    expect(service.loadCurrentCharacters(false).map(({ id }) => id)).toEqual([
      'ogre-id',
    ]);
    expect(localStorage.getItem('pnp-combat-library-preparation')).toBeNull();
    expect(localStorage.getItem('pnp-combat-library')).toBe(library);
    expect(localStorage.getItem('pnp-combat-preparation')).toBe(preparation);
  });

  it('keeps a valid shared state writable when legacy cleanup finds corrupt old keys', () => {
    expect(service.saveLibrary([{ name: 'Ogre', maxHitPoint: 30 }], [])).toBe(
      true,
    );
    localStorage.setItem('pnp-combat-library', '{broken');
    const reloaded = new CharacterStorageService(new BrowserStorageService());

    expect(reloaded.loadLibrary()).toEqual({
      monsters: [{ name: 'Ogre', maxHitPoint: 30 }],
      players: [],
    });
    expect(reloaded.saveLibrary([{ name: 'Ogre', maxHitPoint: 40 }], [])).toBe(
      true,
    );
    expect(reloaded.loadLibrary().monsters).toEqual([
      { name: 'Ogre', maxHitPoint: 40 },
    ]);
    expect(localStorage.getItem('pnp-combat-library')).toBe('{broken');
  });

  it('does not migrate legacy template lists containing invalid entries', () => {
    store('pnp-combat-monsters', [
      { name: 'Goblin', maxHitPoint: 7 },
      { name: '', maxHitPoint: 4 },
      { name: 'Missing HP' },
      { name: 'Negative HP', maxHitPoint: -1 },
    ]);
    store('pnp-combat-players', [
      { name: 'Ada', maxHitPoint: null },
      { name: 'Borin', maxHitPoint: 18, isAlive: false },
      { name: ' ', maxHitPoint: 10 },
      { name: 'Missing HP' },
      { name: 'Negative HP', maxHitPoint: -1 },
      { name: 'Invalid Death', isAlive: 'dead' },
    ]);

    expect(service.loadMonsters()).toEqual([]);
    expect(service.loadPlayers()).toEqual([]);
    expect(localStorage.getItem('pnp-combat-monsters')).not.toBeNull();
    expect(localStorage.getItem('pnp-combat-players')).not.toBeNull();
    expect(localStorage.getItem('pnp-combat-library-preparation')).toBeNull();
  });

  it('migrates old unified library player templates without hit points', () => {
    store('pnp-combat-library', {
      monsters: [],
      players: [
        { name: 'Ada', maxHitPoint: 18 },
        { name: 'Borin', maxHitPoint: 0, isAlive: false },
      ],
    });

    expect(service.loadPlayers()).toEqual([
      { name: 'Ada', isAlive: true },
      { name: 'Borin', isAlive: false },
    ]);
  });

  it('preserves compatibility-equivalent legacy names during migration', () => {
    const monsters = [
      { name: 'Ogre', maxHitPoint: 10 },
      { name: 'Ｏgre', maxHitPoint: 12 },
    ];
    store('pnp-combat-monsters', monsters);
    store('pnp-combat-players', []);

    expect(service.loadMonsters()).toEqual(monsters);
    expect(
      JSON.parse(localStorage.getItem('pnp-combat-library')!).monsters,
    ).toEqual(monsters);
  });

  it('merges legacy players into the unified library without overriding current entries', () => {
    store('pnp-combat-library', {
      monsters: [{ name: 'Ogre', maxHitPoint: 30 }],
      players: [{ name: 'Ada', isAlive: false }],
    });
    store('pnp-combat-players', [
      { name: 'ada', maxHitPoint: null, isAlive: true },
      { name: 'Borin', maxHitPoint: null, isAlive: false },
    ]);
    store('pp-combat-players', [
      { name: 'BORIN', isAlive: true },
      { name: 'Cora', maxHitPoint: null },
    ]);

    expect(service.loadPlayers()).toEqual([
      { name: 'Ada', isAlive: false },
      { name: 'Borin', isAlive: false },
      { name: 'Cora', isAlive: true },
    ]);
    expect(service.loadMonsters()).toEqual([{ name: 'Ogre', maxHitPoint: 30 }]);
  });

  it('reads both legacy player keys when no unified library exists', () => {
    store('pnp-combat-players', [{ name: 'Ada', maxHitPoint: null }]);
    store('pp-combat-players', [
      { name: 'Ada', isAlive: false },
      { name: 'Borin', isAlive: true },
    ]);

    expect(service.loadPlayers()).toEqual([
      { name: 'Ada', isAlive: true },
      { name: 'Borin', isAlive: true },
    ]);
  });

  it('migrates legacy templates into the existing library and removes old keys', () => {
    store('pnp-combat-library', {
      monsters: [{ name: 'Ogre', maxHitPoint: 30 }],
      players: [{ name: 'Ada', isAlive: false }],
    });
    store('pnp-combat-monsters', [
      { name: 'ogre', maxHitPoint: 10 },
      { name: 'Goblin', maxHitPoint: 7 },
    ]);
    store('pnp-combat-players', [
      { name: 'ada', isAlive: true },
      { name: 'Borin', isAlive: true },
    ]);
    store('pp-combat-players', [{ name: 'Cora', isAlive: false }]);

    expect(service.loadLibrary()).toEqual({
      monsters: [
        { name: 'Ogre', maxHitPoint: 30 },
        { name: 'Goblin', maxHitPoint: 7 },
      ],
      players: [
        { name: 'Ada', isAlive: false },
        { name: 'Borin', isAlive: true },
        { name: 'Cora', isAlive: false },
      ],
    });

    expect(localStorage.getItem('pnp-combat-monsters')).toBeNull();
    expect(localStorage.getItem('pnp-combat-players')).toBeNull();
    expect(localStorage.getItem('pp-combat-players')).toBeNull();
    expect(
      JSON.parse(localStorage.getItem('pnp-combat-library')!)
        .legacyStoragesMigrated,
    ).toBe(true);
  });

  it('persists and removes legacy templates when no unified library exists', () => {
    store('pnp-combat-monsters', [{ name: 'Ogre', maxHitPoint: 30 }]);
    store('pnp-combat-players', [{ name: 'Ada', isAlive: true }]);

    expect(service.loadLibrary()).toEqual({
      monsters: [{ name: 'Ogre', maxHitPoint: 30 }],
      players: [{ name: 'Ada', isAlive: true }],
    });

    expect(localStorage.getItem('pnp-combat-library')).not.toBeNull();
    expect(localStorage.getItem('pnp-combat-monsters')).toBeNull();
    expect(localStorage.getItem('pnp-combat-players')).toBeNull();
  });

  it('respects the prior player migration marker while migrating monsters', () => {
    store('pnp-combat-library', {
      monsters: [],
      players: [{ name: 'Current', isAlive: true }],
      legacyPlayersMigrated: true,
    });
    store('pnp-combat-monsters', [{ name: 'Ogre', maxHitPoint: 30 }]);
    store('pnp-combat-players', [{ name: 'Do not restore', isAlive: true }]);

    expect(service.loadLibrary()).toEqual({
      monsters: [{ name: 'Ogre', maxHitPoint: 30 }],
      players: [{ name: 'Current', isAlive: true }],
    });
    expect(localStorage.getItem('pnp-combat-players')).toBeNull();
    expect(localStorage.getItem('pnp-combat-monsters')).toBeNull();
  });

  it('keeps legacy data when writing the migrated library fails', () => {
    store('pnp-combat-monsters', [{ name: 'Ogre', maxHitPoint: 30 }]);
    store('pnp-combat-players', [{ name: 'Ada', isAlive: true }]);
    const writeIfUnchanged = BrowserStorageService.prototype.writeIfUnchanged;
    vi.spyOn(
      BrowserStorageService.prototype,
      'writeIfUnchanged',
    ).mockImplementation(function (
      this: BrowserStorageService,
      key: string,
      expected: string | null,
      value: unknown,
    ) {
      if (key === 'pnp-combat-library') return false;
      return writeIfUnchanged.call(this, key, expected, value);
    });

    const migrated = service.loadLibrary();
    vi.restoreAllMocks();
    expect(migrated).toEqual({
      monsters: [{ name: 'Ogre', maxHitPoint: 30 }],
      players: [{ name: 'Ada', isAlive: true }],
    });
    expect(localStorage.getItem('pnp-combat-library')).toBeNull();
    expect(localStorage.getItem('pnp-combat-monsters')).not.toBeNull();
    expect(localStorage.getItem('pnp-combat-players')).not.toBeNull();
  });

  it('retries migration after a legacy-key deletion fails', () => {
    store('pnp-combat-monsters', [{ name: 'Ogre', maxHitPoint: 30 }]);
    store('pnp-combat-players', [{ name: 'Ada', isAlive: true }]);
    const removeIfUnchanged = BrowserStorageService.prototype.removeIfUnchanged;
    vi.spyOn(
      BrowserStorageService.prototype,
      'removeIfUnchanged',
    ).mockImplementation(function (
      this: BrowserStorageService,
      key: string,
      expected: string,
    ) {
      if (key === 'pnp-combat-players') return false;
      return removeIfUnchanged.call(this, key, expected);
    });

    const firstMigration = service.loadLibrary();
    vi.restoreAllMocks();
    expect(firstMigration).toEqual({
      monsters: [{ name: 'Ogre', maxHitPoint: 30 }],
      players: [{ name: 'Ada', isAlive: true }],
    });
    expect(localStorage.getItem('pnp-combat-monsters')).toBeNull();
    expect(localStorage.getItem('pnp-combat-players')).not.toBeNull();
    expect(
      JSON.parse(localStorage.getItem('pnp-combat-library')!)
        .legacyStoragesMigrated,
    ).toBeUndefined();

    expect(service.loadLibrary()).toEqual({
      monsters: [{ name: 'Ogre', maxHitPoint: 30 }],
      players: [{ name: 'Ada', isAlive: true }],
    });
    expect(localStorage.getItem('pnp-combat-players')).toBeNull();
    expect(
      JSON.parse(localStorage.getItem('pnp-combat-library')!)
        .legacyStoragesMigrated,
    ).toBe(true);
  });

  it('preserves malformed legacy data and blocks the shared-state migration', () => {
    localStorage.setItem('pnp-combat-monsters', '{broken');
    store('pnp-combat-players', [{ name: 'Ada', isAlive: true }]);

    expect(service.loadLibrary()).toEqual({ monsters: [], players: [] });
    expect(localStorage.getItem('pnp-combat-monsters')).toBe('{broken');
    expect(localStorage.getItem('pnp-combat-library-preparation')).toBeNull();
    expect(service.hasInvalidLibraryPreparationState).toBe(false);
  });

  it('does not reimport legacy players after the unified library is replaced', () => {
    store('pnp-combat-library', {
      monsters: [],
      players: [{ name: 'Current', isAlive: true }],
    });
    store('pnp-combat-players', [{ name: 'Legacy', isAlive: true }]);

    const migratedPlayers = service.loadPlayers();
    expect(migratedPlayers).toEqual([
      { name: 'Current', isAlive: true },
      { name: 'Legacy', isAlive: true },
    ]);

    expect(service.saveLibrary([], [{ name: 'Imported', isAlive: true }])).toBe(
      true,
    );
    expect(service.loadPlayers()).toEqual([
      { name: 'Imported', isAlive: true },
    ]);
  });

  it('returns empty templates for malformed JSON or a non-array value', () => {
    localStorage.setItem('pnp-combat-monsters', '{broken');
    store('pnp-combat-players', { name: 'Ada', maxHitPoint: 10 });

    expect(service.loadMonsters()).toEqual([]);
    expect(service.loadPlayers()).toEqual([]);
  });

  it('returns no current characters when no preparation or combat data exists', () => {
    expect(service.loadCurrentCharacters(false)).toEqual([]);
  });

  it('loads characters and restores combatant state from preparation', () => {
    store('pnp-combat-preparation', [
      {
        name: 'Ogre',
        maxHitPoint: 20,
        isPlayer: false,
        monsterNumber: 12,
        dexterityModifier: 2,
        initiative: 15,
        status: 'Ready',
        followsKey: 'player:ada',
        currentHitPoint: 8,
      },
      {
        name: 'Ada',
        maxHitPoint: null,
        isPlayer: true,
        monsterNumber: 99,
        id: 'ada-id',
      },
    ]);

    const characters = service.loadCurrentCharacters(false);

    expect(characters.length).toBe(2);
    expect(characters[0]).toEqual(
      expect.objectContaining({
        name: 'Ogre',
        maxHitPoint: 20,
        isPlayer: false,
        monsterNumber: 12,
        dexterityModifier: 2,
        initiative: 15,
        status: 'Ready',
        followsId: 'ada-id',
        currentHitPoint: 8,
      }),
    );
    expect(characters[1]).toEqual(
      expect.objectContaining({
        name: 'Ada',
        id: 'ada-id',
        isPlayer: true,
        monsterNumber: null,
        currentHitPoint: null,
      }),
    );
  });

  it('ignores legacy player hit points and defaults their state', () => {
    store('pnp-combat-preparation', [
      {
        name: 'Ada',
        maxHitPoint: 18,
        currentHitPoint: 0,
        isPlayer: true,
      },
      {
        name: 'Borin',
        maxHitPoint: 24,
        currentHitPoint: 7,
        isPlayer: true,
      },
    ]);

    const characters = service.loadCurrentCharacters(false);

    expect(characters).toEqual([
      expect.objectContaining({
        name: 'Ada',
        maxHitPoint: null,
        currentHitPoint: null,
        playerState: 'normal',
      }),
      expect.objectContaining({
        name: 'Borin',
        maxHitPoint: null,
        currentHitPoint: null,
        playerState: 'normal',
      }),
    ]);
  });

  it('round-trips explicit player states in preparation and combat snapshots', () => {
    const characters = [
      new Character('Dying', null, true),
      new Character('Stable', null, true),
      new Character('Dead', null, true),
    ];
    characters[0].playerState = 'dying';
    characters[1].playerState = 'stable';
    characters[2].playerState = 'dead';

    service.savePreparation(characters);
    service.saveCombatSession(characters);
    const reloaded = new CharacterStorageService(new BrowserStorageService());

    expect(
      reloaded
        .loadCurrentCharacters(false)
        .map((character) => character.playerState),
    ).toEqual(['dying', 'stable', 'dead']);
    expect(
      reloaded
        .loadCurrentCharacters(true)
        .map((character) => character.playerState),
    ).toEqual(['dying', 'stable', 'dead']);
  });

  it('rejects invalid explicit player states', () => {
    store('pnp-combat-preparation', [
      { name: 'Ada', isPlayer: true, playerState: 'unconscious' },
    ]);

    expect(service.loadCurrentCharacters(false)).toEqual([]);
    expect(service.hasInvalidCurrentState).toBe(true);
  });

  it('loads the combat session when combat is active', () => {
    localStorage.setItem('pnp-combat-active', 'true');
    store('pnp-combat-preparation', [
      { name: 'Prep', maxHitPoint: 10, isPlayer: false },
    ]);
    store('pnp-combat-session', [
      { name: 'Session', maxHitPoint: 12, isPlayer: false },
    ]);

    expect(
      service.loadCurrentCharacters(true).map((character) => character.name),
    ).toEqual(['Session']);
  });

  it('keeps an explicitly empty active session instead of restoring preparation', () => {
    localStorage.setItem('pnp-combat-active', 'true');
    store('pnp-combat-preparation', [
      { name: 'Prep', maxHitPoint: 10, isPlayer: false },
    ]);

    store('pnp-combat-session', []);
    expect(service.loadCurrentCharacters(true)).toEqual([]);
    expect(service.hasInvalidCurrentState).toBe(false);
  });

  it('does not fall back or classify the active session as absent when it is invalid', () => {
    localStorage.setItem('pnp-combat-active', 'true');
    store('pnp-combat-preparation', [
      { name: 'Prep', maxHitPoint: 10, isPlayer: false },
    ]);
    store('pnp-combat-session', [{ name: 'Invalid', isPlayer: false }]);
    const raw = localStorage.getItem('pnp-combat-session');

    expect(service.loadCurrentCharacters(true)).toEqual([]);
    expect(service.hasInvalidCurrentState).toBe(true);
    expect(localStorage.getItem('pnp-combat-session')).toBe(raw);
  });

  it('preserves malformed active combat data instead of falling back to preparation', () => {
    localStorage.setItem('pnp-combat-active', 'true');
    store('pnp-combat-preparation', [
      { name: 'Prep', maxHitPoint: 10, isPlayer: false },
    ]);
    localStorage.setItem('pnp-combat-session', '{broken');

    expect(service.loadCurrentCharacters(true)).toEqual([]);
    expect(service.hasInvalidCurrentState).toBe(true);
    expect(localStorage.getItem('pnp-combat-session')).toBe('{broken');
  });

  it('uses preparation data even when a combat session exists but combat is inactive', () => {
    store('pnp-combat-preparation', [
      { name: 'Prep', maxHitPoint: 10, isPlayer: false },
    ]);
    store('pnp-combat-session', [
      { name: 'Session', maxHitPoint: 12, isPlayer: false },
    ]);

    expect(
      service.loadCurrentCharacters(false).map((character) => character.name),
    ).toEqual(['Prep']);
  });

  it('rejects the entire character list when any entry is invalid', () => {
    store('pnp-combat-preparation', [
      { name: 'Valid', maxHitPoint: 10, isPlayer: false },
      { name: 'Missing HP', isPlayer: false },
    ]);

    expect(service.loadCurrentCharacters(false)).toEqual([]);
  });

  it('repairs missing and duplicate monster numbers and clears numbers for players', () => {
    store('pnp-combat-preparation', [
      { name: 'First', maxHitPoint: 10, isPlayer: false, monsterNumber: 2 },
      { name: 'Duplicate', maxHitPoint: 10, isPlayer: false, monsterNumber: 2 },
      { name: 'Missing', maxHitPoint: 10, isPlayer: false },
      { name: 'Invalid', maxHitPoint: 10, isPlayer: false, monsterNumber: -4 },
      { name: 'Ada', maxHitPoint: null, isPlayer: true, monsterNumber: 10 },
    ]);

    expect(
      service
        .loadCurrentCharacters(false)
        .map((character) => character.monsterNumber),
    ).toEqual([2, 3, 4, 5, null]);
  });

  it('uses defaults for absent initiative, status, and current hit points', () => {
    store('pnp-combat-preparation', [
      { name: 'Ogre', maxHitPoint: 20, isPlayer: false, dexterityModifier: 1 },
    ]);

    const character = service.loadCurrentCharacters(false)[0];

    expect(character.initiative).toBe(-1);
    expect(character.status).toBe('');
    expect(character.currentHitPoint).toBe(20);
    expect(character.dexterityModifier).toBe(1);
  });

  it('creates unique ids when persisted ids are missing or duplicated', () => {
    store('pnp-combat-preparation', [
      { name: 'First', maxHitPoint: 10, isPlayer: false, id: 'shared-id' },
      { name: 'Second', maxHitPoint: 10, isPlayer: false, id: 'shared-id' },
      { name: 'Third', maxHitPoint: 10, isPlayer: false },
    ]);

    const ids = service
      .loadCurrentCharacters(false)
      .map((character) => character.id);

    expect(ids[0]).toBe('shared-id');
    expect(new Set(ids).size).toBe(3);
    expect(ids.every((id) => id.trim().length > 0)).toBe(true);
  });

  it('rejects stale participant snapshots instead of overwriting a newer write', () => {
    store('pnp-combat-preparation', [
      { name: 'Original', maxHitPoint: 10, isPlayer: false },
    ]);
    const first = new CharacterStorageService(new BrowserStorageService());
    const second = new CharacterStorageService(new BrowserStorageService());
    first.loadCurrentCharacters(false);
    second.loadCurrentCharacters(false);

    expect(
      first.savePreparation([new Character('First edit', 10, false)]),
    ).toBe(true);
    expect(
      second.savePreparation([new Character('Stale edit', 10, false)]),
    ).toBe(false);
    expect(
      service.loadCurrentCharacters(false).map((character) => character.name),
    ).toEqual(['First edit']);
  });

  it('clears the combat session', () => {
    service.saveCombatSession([new Character('Ogre', 10, false, null, 1)]);

    service.clearCombatSession();

    expect(localStorage.getItem('pnp-combat-session')).toBeNull();
  });
});
