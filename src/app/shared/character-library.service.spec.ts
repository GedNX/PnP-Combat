import { Character } from '../model/character.model';
import { BrowserStorageService } from './browser-storage.service';
import { CharacterLibraryService } from './character-library.service';
import { CharacterStorageService } from './character-storage.service';

describe('CharacterLibraryService', () => {
  let storage: CharacterStorageService;
  let service: CharacterLibraryService;

  beforeEach(() => {
    localStorage.clear();
    storage = new CharacterStorageService(new BrowserStorageService());
    service = new CharacterLibraryService(storage);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads saved templates from storage when constructed', () => {
    storage.saveMonsters([{ name: 'Ogre', maxHitPoint: 30 }]);
    storage.savePlayers([{ name: 'Ada', isAlive: true }]);

    service = new CharacterLibraryService(storage);

    expect(service.savedMonsters).toEqual([{ name: 'Ogre', maxHitPoint: 30 }]);
    expect(service.savedPlayers).toEqual([{ name: 'Ada', isAlive: true }]);
  });

  it('creates characters from known templates and returns null for unknown names', () => {
    storage.saveMonsters([{ name: 'Ogre', maxHitPoint: 30 }]);
    storage.savePlayers([{ name: 'Ada', isAlive: true }]);
    service = new CharacterLibraryService(storage);

    expect(service.createMonster('Ogre')).toEqual(
      expect.objectContaining({
        name: 'Ogre',
        maxHitPoint: 30,
        isPlayer: false,
      }),
    );
    expect(service.createPlayer('Ada')).toEqual(
      expect.objectContaining({
        name: 'Ada',
        maxHitPoint: null,
        isPlayer: true,
      }),
    );
    expect(service.createMonster('Unknown')).toBeNull();
    expect(service.createPlayer('Unknown')).toBeNull();
  });

  it('persists player death and refuses to recreate or overwrite dead names', () => {
    service.save(new Character('Ada', null, true));

    expect(service.markPlayerDead(' ADA ')).toBe(true);
    expect(service.createPlayer('ada')).toBeNull();
    service.save(new Character('Ada', null, true));

    expect(new CharacterLibraryService(storage).savedPlayers).toEqual([
      { name: 'Ada', isAlive: false },
    ]);
  });

  it('matches Unicode-normalized names when marking players dead', () => {
    service.save(new Character('Ada', null, true));

    expect(service.markPlayerDead('Ａda')).toBe(true);
    expect(service.createPlayer('Ada')).toBeNull();
    expect(service.savedPlayers).toEqual([{ name: 'Ada', isAlive: false }]);
  });

  it('saves new monsters and updates existing names case-insensitively', () => {
    storage.saveMonsters([{ name: 'Ogre', maxHitPoint: 30 }]);
    service = new CharacterLibraryService(storage);

    service.save(new Character('OGRE', 36, false));
    service.save(new Character('Goblin', 7, false));

    expect(service.savedMonsters).toEqual([
      { name: 'Ogre', maxHitPoint: 36 },
      { name: 'Goblin', maxHitPoint: 7 },
    ]);
    expect(new CharacterLibraryService(storage).savedMonsters).toEqual(
      service.savedMonsters,
    );
  });

  it('does not update a referenced monster outside the shared change plan', () => {
    storage.saveLibrary([{ name: 'Ogre', maxHitPoint: 30 }], []);
    const state = storage.loadLibraryPreparationState()!;
    expect(
      storage.saveLibraryPreparationState({
        ...state,
        encounterTemplates: [
          {
            name: 'Cave',
            monsters: [{ name: 'Ogre', maxHitPoint: 30, status: 'Guard' }],
          },
        ],
      }),
    ).toBe(true);
    service = new CharacterLibraryService(storage);

    expect(service.save(new Character('Ogre', 36, false))).toBe(false);
    expect(service.savedMonsters).toEqual([{ name: 'Ogre', maxHitPoint: 30 }]);
    expect(
      storage.loadLibraryPreparationState()?.encounterTemplates[0].monsters,
    ).toEqual([{ name: 'Ogre', maxHitPoint: 30, status: 'Guard' }]);
  });

  it('preserves saved players when saving monsters and reloads them', () => {
    storage.saveLibrary(
      [{ name: 'Ogre', maxHitPoint: 30 }],
      [{ name: 'Ada', isAlive: true }],
    );
    service = new CharacterLibraryService(storage);

    service.save(new Character('Ogre', 36, false));
    service.save(new Character('Goblin', 7, false));

    expect(service.savedPlayers).toEqual([{ name: 'Ada', isAlive: true }]);
    expect(new CharacterLibraryService(storage).savedPlayers).toEqual([
      { name: 'Ada', isAlive: true },
    ]);
  });

  it('preserves saved monsters when saving and marking players dead', () => {
    storage.saveLibrary([{ name: 'Ogre', maxHitPoint: 30 }], []);
    service = new CharacterLibraryService(storage);

    service.save(new Character('Ada', null, true));
    service.save(new Character('Borin', null, true));
    expect(service.markPlayerDead('Ada')).toBe(true);

    expect(service.savedMonsters).toEqual([{ name: 'Ogre', maxHitPoint: 30 }]);
    expect(service.savedPlayers).toEqual([
      { name: 'Ada', isAlive: false },
      { name: 'Borin', isAlive: true },
    ]);
    const reloaded = new CharacterLibraryService(storage);
    expect(reloaded.savedMonsters).toEqual(service.savedMonsters);
    expect(reloaded.savedPlayers).toEqual(service.savedPlayers);
  });

  it('does not save monsters without maximum hit points', () => {
    service.save(new Character('Unknown HP', null, false));

    expect(service.savedMonsters).toEqual([]);
    expect(storage.loadMonsters()).toEqual([]);
  });

  it('saves player names without hit points and updates names case-insensitively', () => {
    storage.savePlayers([{ name: 'Ada', isAlive: true }]);
    service = new CharacterLibraryService(storage);

    service.save(new Character('ADA', null, true));
    service.save(new Character('Borin', 18, true));

    expect(service.savedPlayers).toEqual([
      { name: 'Ada', isAlive: true },
      { name: 'Borin', isAlive: true },
    ]);
    expect(storage.loadPlayers()).toEqual(service.savedPlayers);
  });

  it('exports JSON player death markers without hit points', () => {
    expect(
      storage.saveLibrary(
        [{ name: 'Ogre', maxHitPoint: 30 }],
        [{ name: 'Ada', isAlive: false }],
      ),
    ).toBe(true);
    service = new CharacterLibraryService(storage);

    const exported = JSON.parse(service.export('json')) as {
      version: number;
      monsters: {
        name: string;
        maxHitPoint: number;
      }[];
      players: Record<string, unknown>[];
    };

    expect(exported.version).toBe(1);
    expect(exported.monsters).toEqual([{ name: 'Ogre', maxHitPoint: 30 }]);
    expect(exported.players).toEqual([{ name: 'Ada', isAlive: false }]);
    expect(exported.players[0]['maxHitPoint']).toBeUndefined();
  });

  it('exports YAML that preserves player death markers', () => {
    expect(
      storage.saveLibrary(
        [{ name: 'Ogre', maxHitPoint: 30 }],
        [{ name: 'Ada', isAlive: false }],
      ),
    ).toBe(true);
    service = new CharacterLibraryService(storage);
    const exported = service.export('yaml');
    const imported = new CharacterLibraryService(
      new CharacterStorageService(new BrowserStorageService()),
    );

    expect(exported).toContain('version: 1');
    expect(imported.import(exported, 'replace')).toBe(true);
    expect(imported.savedMonsters).toEqual([{ name: 'Ogre', maxHitPoint: 30 }]);
    expect(imported.savedPlayers).toEqual([{ name: 'Ada', isAlive: false }]);
  });

  it('exports and parses hidden deceased-player name locks in JSON and YAML', () => {
    expect(storage.saveLibrary([], [])).toBe(true);
    const state = storage.loadLibraryPreparationState()!;
    expect(
      storage.saveLibraryPreparationState({
        ...state,
        deceasedPlayerNames: ['ada'],
      }),
    ).toBe(true);

    for (const format of ['json', 'yaml'] as const) {
      const exported = service.export(format);
      const parsed = service.parseImport(exported);
      expect(parsed?.deceasedPlayerNames).toEqual(['ada']);
    }
  });

  it('imports JSON in add mode while keeping existing entries', () => {
    storage.saveMonsters([{ name: 'Ogre', maxHitPoint: 30 }]);
    storage.savePlayers([{ name: 'Ada', isAlive: false }]);
    service = new CharacterLibraryService(storage);
    const content = JSON.stringify({
      version: 1,
      monsters: [
        { name: 'OGRE', maxHitPoint: 99 },
        { name: 'Goblin', maxHitPoint: 7 },
      ],
      players: [{ name: 'ADA' }, { name: 'Borin' }],
    });

    expect(service.import(content, 'add')).toBe(true);

    expect(service.savedMonsters).toEqual([
      { name: 'Ogre', maxHitPoint: 30 },
      { name: 'Goblin', maxHitPoint: 7 },
    ]);
    expect(service.savedPlayers).toEqual([
      { name: 'Ada', isAlive: false },
      { name: 'Borin', isAlive: true },
    ]);
    expect(new CharacterLibraryService(storage).savedPlayers).toEqual(
      service.savedPlayers,
    );
  });

  it('rejects compatibility-equivalent names within an import', () => {
    const monsterImport = JSON.stringify({
      monsters: [
        { name: 'Ada', maxHitPoint: 10 },
        { name: 'Ａda', maxHitPoint: 12 },
      ],
      players: [],
    });
    const playerImport = JSON.stringify({
      monsters: [],
      players: [{ name: 'Ada' }, { name: 'Ａda' }],
    });

    expect(service.parseImport(monsterImport)).toBeNull();
    expect(service.parseImport(playerImport)).toBeNull();
  });

  it('does not restore legacy players after replacing the library by import', () => {
    localStorage.setItem(
      'pnp-combat-library',
      JSON.stringify({ monsters: [], players: [] }),
    );
    localStorage.setItem(
      'pp-combat-players',
      JSON.stringify([{ name: 'Legacy', isAlive: true }]),
    );
    localStorage.removeItem('pnp-combat-library-preparation');
    storage = new CharacterStorageService(new BrowserStorageService());
    service = new CharacterLibraryService(storage);
    expect(service.savedPlayers).toEqual([{ name: 'Legacy', isAlive: true }]);

    expect(
      service.import(
        JSON.stringify({
          version: 1,
          monsters: [],
          players: [{ name: 'Imported', isAlive: true }],
        }),
        'replace',
      ),
    ).toBe(true);

    expect(new CharacterLibraryService(storage).savedPlayers).toEqual([
      { name: 'Imported', isAlive: true },
    ]);
  });

  it('imports YAML documents', () => {
    const content = [
      'version: 1',
      'monsters:',
      '  - name: Troll',
      '    maxHitPoint: 44',
      'players:',
      '  - name: Guest',
    ].join('\n');

    expect(service.import(content, 'replace')).toBe(true);
    expect(service.savedMonsters).toEqual([{ name: 'Troll', maxHitPoint: 44 }]);
    expect(service.savedPlayers).toEqual([{ name: 'Guest', isAlive: true }]);
  });

  it('overwrites existing entries case-insensitively and adds new entries', () => {
    storage.saveMonsters([{ name: 'Ogre', maxHitPoint: 30 }]);
    storage.savePlayers([{ name: 'Ada', isAlive: false }]);
    service = new CharacterLibraryService(storage);
    const content = JSON.stringify({
      monsters: [{ name: 'OGRE', maxHitPoint: 36 }],
      players: [
        { name: 'ADA', isAlive: true },
        { name: 'Borin', isAlive: true },
      ],
    });

    expect(service.import(content, 'overwrite')).toBe(true);

    expect(service.savedMonsters).toEqual([{ name: 'OGRE', maxHitPoint: 36 }]);
    expect(service.savedPlayers).toEqual([
      { name: 'ADA', isAlive: true },
      { name: 'Borin', isAlive: true },
    ]);
  });

  it('merges compatibility-equivalent imported names into existing entries', () => {
    storage.saveMonsters([{ name: 'Ogre', maxHitPoint: 30 }]);
    service = new CharacterLibraryService(storage);

    expect(
      service.import(
        JSON.stringify({
          monsters: [{ name: 'Ｏgre', maxHitPoint: 44 }],
          players: [],
        }),
        'overwrite',
      ),
    ).toBe(true);

    expect(service.savedMonsters).toEqual([{ name: 'Ｏgre', maxHitPoint: 44 }]);
  });

  it('replaces all saved entries in replace mode', () => {
    storage.saveMonsters([{ name: 'Ogre', maxHitPoint: 30 }]);
    storage.savePlayers([{ name: 'Ada', isAlive: false }]);
    service = new CharacterLibraryService(storage);

    expect(
      service.import(
        JSON.stringify({
          monsters: [{ name: 'Troll', maxHitPoint: 44 }],
          players: [{ name: 'Guest', maxHitPoint: 12 }],
        }),
        'replace',
      ),
    ).toBe(true);

    expect(service.savedMonsters).toEqual([{ name: 'Troll', maxHitPoint: 44 }]);
    expect(service.savedPlayers).toEqual([{ name: 'Guest', isAlive: true }]);
    expect(new CharacterLibraryService(storage).savedMonsters).toEqual(
      service.savedMonsters,
    );
  });

  it('round-trips templates through JSON export and import', () => {
    expect(
      storage.saveLibrary(
        [{ name: 'Ogre', maxHitPoint: 30 }],
        [
          { name: 'Ada', isAlive: true },
          { name: 'Borin', isAlive: false },
        ],
      ),
    ).toBe(true);
    const state = storage.loadLibraryPreparationState()!;
    expect(
      storage.saveLibraryPreparationState({
        ...state,
        encounterTemplates: [
          {
            name: 'Lower Hall',
            monsters: [
              { name: 'Ogre', maxHitPoint: 18, status: 'Wounded' },
              { name: 'Ogre', maxHitPoint: 30, status: 'Guard' },
            ],
          },
        ],
      }),
    ).toBe(true);
    service = new CharacterLibraryService(storage);
    const importedStorage = new CharacterStorageService(
      new BrowserStorageService(),
    );
    const imported = new CharacterLibraryService(importedStorage);

    expect(imported.import(service.export('json'), 'replace')).toBe(true);
    expect(imported.savedMonsters).toEqual(service.savedMonsters);
    expect(imported.savedPlayers).toEqual(service.savedPlayers);
    expect(
      importedStorage.loadLibraryPreparationState()?.encounterTemplates,
    ).toEqual([
      {
        name: 'Lower Hall',
        monsters: [
          { name: 'Ogre', maxHitPoint: 18, status: 'Wounded' },
          { name: 'Ogre', maxHitPoint: 30, status: 'Guard' },
        ],
      },
    ]);
  });

  it('imports YAML templates and preserves them for older files without a template list', () => {
    storage.saveMonsters([{ name: 'Ogre', maxHitPoint: 30 }]);
    service = new CharacterLibraryService(storage);
    const yaml = [
      'monsters:',
      '  - name: Ogre',
      '    maxHitPoint: 30',
      'players: []',
      'encounterTemplates:',
      '  - name: Lower Hall',
      '    monsters:',
      '      - name: Ogre',
      '        maxHitPoint: 18',
      '        status: Wounded',
    ].join('\n');

    expect(service.import(yaml, 'replace')).toBe(true);
    expect(storage.loadLibraryPreparationState()?.encounterTemplates).toEqual([
      {
        name: 'Lower Hall',
        monsters: [{ name: 'Ogre', maxHitPoint: 18, status: 'Wounded' }],
      },
    ]);
    expect(
      service.import(
        JSON.stringify({
          monsters: [{ name: 'Ogre', maxHitPoint: 30 }],
          players: [],
        }),
        'replace',
      ),
    ).toBe(true);
    expect(storage.loadLibraryPreparationState()?.encounterTemplates).toEqual([
      {
        name: 'Lower Hall',
        monsters: [{ name: 'Ogre', maxHitPoint: 18, status: 'Wounded' }],
      },
    ]);
  });

  it('rejects invalid documents without changing in-memory or persisted templates', () => {
    storage.saveMonsters([{ name: 'Ogre', maxHitPoint: 30 }]);
    storage.savePlayers([{ name: 'Ada', isAlive: true }]);
    service = new CharacterLibraryService(storage);
    const originalMonsters = [...service.savedMonsters];
    const originalPlayers = [...service.savedPlayers];
    const invalidDocuments = [
      '{broken',
      JSON.stringify({ monsters: [] }),
      JSON.stringify({
        monsters: [
          { name: 'Valid', maxHitPoint: 10 },
          { name: '', maxHitPoint: 1 },
        ],
        players: [],
      }),
      JSON.stringify({
        monsters: [],
        players: [{ name: 'Invalid State', isAlive: 'dead' }],
      }),
    ];

    invalidDocuments.forEach((content) =>
      expect(service.import(content, 'replace')).toBe(false),
    );

    expect(service.savedMonsters).toEqual(originalMonsters);
    expect(service.savedPlayers).toEqual(originalPlayers);
    expect(storage.loadMonsters()).toEqual(originalMonsters);
    expect(storage.loadPlayers()).toEqual(originalPlayers);
  });

  it('normalizes cyclic YAML aliases before storing and exporting templates', () => {
    expect(
      service.import(
        'monsters: [&m {name: Goblin, maxHitPoint: 7, self: *m}]\nplayers: []',
        'replace',
      ),
    ).toBe(true);

    expect(service.savedMonsters).toEqual([{ name: 'Goblin', maxHitPoint: 7 }]);
    expect(storage.loadMonsters()).toEqual([
      { name: 'Goblin', maxHitPoint: 7 },
    ]);
    expect(() => service.export('json')).not.toThrow();
  });

  it('rejects duplicate names after trimming and case normalization', () => {
    const content = JSON.stringify({
      monsters: [
        { name: 'Orc', maxHitPoint: 7 },
        { name: ' Orc ', maxHitPoint: 20 },
      ],
      players: [],
    });

    expect(service.import(content, 'replace')).toBe(false);
    expect(service.savedMonsters).toEqual([]);
  });

  it('does not partially replace a library when the atomic storage write fails', () => {
    storage.savePlayers([{ name: 'Existing', isAlive: true }]);
    service = new CharacterLibraryService(storage);
    const original = localStorage.getItem('pnp-combat-library');
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(
      function (key, value) {
        if (key === 'pnp-combat-library-preparation')
          throw new DOMException('Full', 'QuotaExceededError');
        setItem.call(localStorage, key, value);
      },
    );

    expect(
      service.import(
        JSON.stringify({
          monsters: [{ name: 'Goblin', maxHitPoint: 7 }],
          players: [],
        }),
        'replace',
      ),
    ).toBe(false);

    expect(localStorage.getItem('pnp-combat-library')).toBe(original);
    expect(service.savedPlayers).toEqual([{ name: 'Existing', isAlive: true }]);
    expect(service.hasWriteError).toBe(true);
  });

  it('detects an import from another editor instead of overwriting its library', () => {
    const first = new CharacterLibraryService(
      new CharacterStorageService(new BrowserStorageService()),
    );
    const second = new CharacterLibraryService(
      new CharacterStorageService(new BrowserStorageService()),
    );

    expect(
      first.import(
        JSON.stringify({
          monsters: [{ name: 'Goblin', maxHitPoint: 7 }],
          players: [],
        }),
        'add',
      ),
    ).toBe(true);
    expect(
      second.import(
        JSON.stringify({
          monsters: [{ name: 'Orc', maxHitPoint: 20 }],
          players: [],
        }),
        'add',
      ),
    ).toBe(false);

    expect(
      new CharacterStorageService(new BrowserStorageService()).loadMonsters(),
    ).toEqual([{ name: 'Goblin', maxHitPoint: 7 }]);
    expect(second.hasWriteError).toBe(true);
  });
});
