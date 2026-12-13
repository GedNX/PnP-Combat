import { Character } from '../model/character.model';
import { BrowserStorageService } from './browser-storage.service';
import { CharacterLibraryService } from './character-library.service';
import { CharacterService } from './character.service';
import { CharacterStorageService } from './character-storage.service';
import { CombatService } from './combat.service';

describe('CharacterService', () => {
  let storage: CharacterStorageService;
  let library: CharacterLibraryService;
  let browserStorage: BrowserStorageService;
  let combat: CombatService;
  let service: CharacterService;

  beforeEach(() => {
    localStorage.clear();
    browserStorage = new BrowserStorageService();
    storage = new CharacterStorageService(browserStorage);
    library = new CharacterLibraryService(storage);
    combat = new CombatService(browserStorage);
    service = new CharacterService(storage, library, combat);
  });

  it('creates stable unique ids and preserves them when cloning', () => {
    const player = new Character('  Aria  ', null, true);
    const monster = new Character('Goblin', 7, false, null, 3);
    const playerId = player.id;

    player.name = 'Aria renamed';
    expect(player.id).toBe(playerId);
    expect(monster.id).not.toBe(playerId);
    expect(player.clone().id).toBe(playerId);
  });

  it('clones participant state and exposes defeated and turn eligibility', () => {
    const player = new Character('Player', 10, true, 2, null);
    player.currentHitPoint = 0;
    player.initiative = 12;
    player.status = 'Vergiftet';
    player.followsId = 'leader-id';
    const clone = player.clone();

    expect(player.isDefeated).toBeTrue();
    expect(player.canTakeTurn).toBeTrue();
    expect(clone).not.toBe(player);
    expect(clone).toEqual(player);

    const monster = new Character('Monster', 5, false, null, 1);
    monster.currentHitPoint = 0;
    monster.setCurrentHitPoint(-5);
    expect(monster.isDefeated).toBeTrue();
    expect(monster.currentHitPoint).toBe(0);
    expect(monster.canTakeTurn).toBeFalse();
  });

  it('sorts by initiative and uses dexterity to break ties', () => {
    const slow = new Character('Slow', 10, false, 1, 1);
    const fast = new Character('Fast', 10, false, 3, 2);
    const later = new Character('Later', 10, false, null, 3);
    slow.initiative = 12;
    fast.initiative = 12;
    later.initiative = 8;
    service.setCharacters([slow, later, fast]);

    service.sortByInitiative();

    expect(service.characters()).toEqual([fast, slow, later]);
  });

  it('keeps followers behind their leader, including chains, and inherits initiative', () => {
    const leader = new Character('Aria', null, true);
    const rival = new Character('Rival', 12, false, null, 1);
    const firstHelper = new Character('Helper One', 4, false, null, 2);
    const secondHelper = new Character('Helper Two', 4, false, null, 3);
    const chainedHelper = new Character('Tiny Helper', 2, false, null, 4);
    leader.initiative = 10;
    rival.initiative = 8;
    firstHelper.initiative = 1;
    secondHelper.initiative = 2;
    chainedHelper.initiative = 3;
    firstHelper.followsId = leader.id;
    secondHelper.followsId = leader.id;
    chainedHelper.followsId = firstHelper.id;
    service.setCharacters([
      firstHelper,
      rival,
      leader,
      secondHelper,
      chainedHelper,
    ]);

    service.sortByInitiative();

    expect(service.characters().map((character) => character.name)).toEqual([
      'Aria',
      'Helper One',
      'Tiny Helper',
      'Helper Two',
      'Rival',
    ]);
    expect(
      service
        .characters()
        .slice(1, 4)
        .map((character) => character.initiative),
    ).toEqual([10, 10, 10]);
    expect(firstHelper.initiative).toBe(1);
    expect(chainedHelper.initiative).toBe(3);
    expect(secondHelper.initiative).toBe(2);

    service.setInitiative(service.find(leader.id)!, 15);
    service.sortByInitiative();

    expect(service.characters()[0].id).toBe(leader.id);
    expect(
      service
        .characters()
        .slice(1, 4)
        .map((character) => character.name),
    ).toEqual(['Helper One', 'Tiny Helper', 'Helper Two']);
    expect(service.find(chainedHelper.id)?.initiative).toBe(15);
  });

  it('finds participants and initiative ties', () => {
    const first = new Character('First', 5, false, null, 1);
    const second = new Character('Second', 5, false, null, 2);
    const helper = new Character('Helper', 2, false, null, 3);
    first.initiative = 9;
    second.initiative = 9;
    helper.initiative = 9;
    helper.followsId = first.id;
    service.setCharacters([first, second, helper]);

    expect(service.find(first.id)).toBe(first);
    expect(service.initiativeTies(9, first)).toEqual([second]);
  });

  it('requires dexterity modifiers for tied participants but not active followers', () => {
    const leader = new Character('Leader', null, true);
    const follower = new Character('Follower', 4, false, null, 1);
    const rival = new Character('Rival', 6, false, 1, 2);
    const orphan = new Character('Orphan', 3, false, null, 3);
    [leader, follower, rival, orphan].forEach(
      (character) => (character.initiative = 12),
    );
    follower.followsId = leader.id;
    orphan.followsId = 'missing:leader';
    service.setCharacters([leader, follower, rival, orphan]);

    expect(service.needsDexterityModifier(leader)).toBeTrue();
    expect(service.needsDexterityModifier(follower)).toBeFalse();
    expect(service.needsDexterityModifier(orphan)).toBeTrue();
    expect(service.isActiveFollower(follower)).toBeTrue();
    expect(service.isActiveFollower(orphan)).toBeFalse();

    service.setCharacters([leader]);
    expect(service.needsDexterityModifier(leader)).toBeFalse();
  });

  it('validates initiative and all missing dexterity modifiers for placement', () => {
    const first = new Character('First', 5, false, null, 1);
    const second = new Character('Second', 6, false, 2, 2);
    first.initiative = 10;
    second.initiative = 10;
    service.setCharacters([first, second]);

    expect(service.validatePlacement({ initiative: '' }).error).toBe(
      'initiative',
    );

    const missingDexterity = service.validatePlacement({ initiative: '10' });
    expect(missingDexterity.error).toBe('dexterity');
    expect(missingDexterity.ties).toEqual([first, second]);
    expect(missingDexterity.tiedWithoutDexterity).toEqual([first]);

    const valid = service.validatePlacement({
      initiative: '10',
      dexterity: '3',
      tiedDexterity: { [first.id]: '-1' },
    });
    expect(valid.error).toBeNull();
    expect(valid.initiative).toBe(10);
    expect(valid.dexterityModifier).toBe(3);
    expect(valid.tiedDexterity).toEqual({ [first.id]: -1 });
  });

  it('does not require a dexterity tie-breaker for an unchanged active follower', () => {
    const leader = new Character('Leader', null, true);
    const follower = new Character('Follower', 4, false, null, 1);
    const rival = new Character('Rival', 6, false, null, 2);
    [leader, follower, rival].forEach(
      (character) => (character.initiative = 10),
    );
    follower.followsId = leader.id;
    service.setCharacters([leader, follower, rival]);

    const placement = service.validatePlacement({
      initiative: 10,
      character: follower,
    });

    expect(placement.ties).toEqual([]);
    expect(placement.error).toBeNull();
  });

  it('adds an initiative-placed participant and applies supplied tie breakers', () => {
    const tied = new Character('Tied', 8, false, null, 1);
    tied.initiative = 14;
    service.setCharacters([tied]);
    combat.startCombat(service.characters());
    const newcomer = new Character('Newcomer', 6, false);

    service.addCharacterInCombat(newcomer, {
      kind: 'initiative',
      initiative: 14,
      dexterityModifier: 2,
      tiedDexterity: { [tied.id]: 4 },
    });

    expect(newcomer.monsterNumber).toBe(2);
    expect(service.find(tied.id)?.dexterityModifier).toBe(4);
    expect(newcomer.dexterityModifier).toBe(2);
    expect(
      service
        .characters()
        .map((character) => [character.name, character.dexterityModifier]),
    ).toEqual([
      ['Tied', 4],
      ['Newcomer', 2],
    ]);
    expect(
      JSON.parse(localStorage.getItem('pnp-combat-session') ?? '[]').length,
    ).toBe(2);
  });

  it('updates saved template signals after adding a character and importing a library', () => {
    service.addCharacter(new Character('Goblin', 7, false));

    expect(service.savedMonsters()).toEqual([
      { name: 'Goblin', maxHitPoint: 7 },
    ]);

    expect(
      service.importLibrary(
        JSON.stringify({
          monsters: [{ name: 'Ogre', maxHitPoint: 30 }],
          players: [{ name: 'Ada' }],
        }),
        'add',
      ),
    ).toBeTrue();

    expect(service.savedMonsters()).toEqual([
      { name: 'Goblin', maxHitPoint: 7 },
      { name: 'Ogre', maxHitPoint: 30 },
    ]);
    expect(service.savedPlayers()).toEqual([
      { name: 'Ada', maxHitPoint: null },
    ]);
  });

  it('adds a participant directly after its leader and links it for future sorting', () => {
    const leader = new Character('Leader', null, true);
    leader.initiative = 11;
    const existingHelper = new Character('Existing Helper', 3, false, null, 1);
    existingHelper.initiative = 11;
    existingHelper.followsId = leader.id;
    service.setCharacters([leader, existingHelper]);
    const summoned = new Character('Summoned', 4, false);

    service.addCharacterInCombat(summoned, {
      kind: 'after',
      leaderId: leader.id,
    });

    expect(summoned.initiative).toBe(11);
    expect(summoned.followsId).toBe(leader.id);
    expect(summoned.monsterNumber).toBe(2);
    expect(service.characters()).toEqual([leader, existingHelper, summoned]);
  });

  it('clears helper links after combat and loads old sessions without the field', () => {
    const player = new Character('Player', null, true);
    player.followsId = 'player:other';
    const monster = new Character('Monster', 3, false, null, 1);
    monster.followsId = player.id;
    service.setCharacters([player, monster]);

    service.resetAfterCombat();
    expect(service.find(player.id)?.followsId).toBeNull();
    expect(service.find(player.id)?.initiative).toBe(-1);

    combat.startCombat([]);
    localStorage.setItem(
      'pnp-combat-session',
      JSON.stringify([
        {
          name: 'Legacy',
          maxHitPoint: 5,
          isPlayer: false,
          initiative: 7,
        },
      ]),
    );
    const loadedStorage = new CharacterStorageService(browserStorage);
    const loadedCombat = new CombatService(browserStorage);
    const loaded = new CharacterService(
      loadedStorage,
      new CharacterLibraryService(loadedStorage),
      loadedCombat,
    );

    expect(loaded.characters()[0].followsId).toBeNull();
  });

  it('removes a participant, emits a new array reference, and persists the change', () => {
    const player = new Character('Player', null, true);
    const monster = new Character('Monster', 5, false, null, 1);
    service.setCharacters([player, monster]);
    const previousCharacters = service.characters();

    service.remove(player);

    expect(service.characters()).toEqual([monster]);
    expect(service.characters()).not.toBe(previousCharacters);
    expect(
      storage
        .loadCurrentCharacters(combat.isOnCombat())
        .map((character) => character.name),
    ).toEqual(['Monster']);
  });

  it('migrates a legacy active key to the loaded participant id', () => {
    localStorage.setItem('pnp-combat-active', 'true');
    localStorage.setItem(
      'pnp-combat-session',
      JSON.stringify([
        { name: 'Aria', maxHitPoint: null, isPlayer: true, initiative: 12 },
        { name: 'Borin', maxHitPoint: null, isPlayer: true, initiative: 10 },
      ]),
    );
    localStorage.setItem(
      'pnp-combat-turn',
      JSON.stringify({ round: 3, activeKey: 'player:borin' }),
    );
    const loadedCombat = new CombatService(browserStorage);
    const loadedStorage = new CharacterStorageService(browserStorage);
    const loaded = new CharacterService(
      loadedStorage,
      new CharacterLibraryService(loadedStorage),
      loadedCombat,
    );

    expect(loadedCombat.turnState()).toEqual({
      round: 3,
      activeId: loaded.characters()[1].id,
    });
    const persistedSession = JSON.parse(
      localStorage.getItem('pnp-combat-session') ?? '[]',
    );
    expect(
      persistedSession.every((character: { id?: string }) => !!character.id),
    ).toBeTrue();
    expect(
      JSON.parse(localStorage.getItem('pnp-combat-turn') ?? 'null'),
    ).toEqual({
      round: 3,
      activeId: loaded.characters()[1].id,
    });

    const reloadedStorage = new CharacterStorageService(browserStorage);
    const reloadedCombat = new CombatService(browserStorage);
    const reloaded = new CharacterService(
      reloadedStorage,
      new CharacterLibraryService(reloadedStorage),
      reloadedCombat,
    );
    expect(reloaded.characters()[1].id).toBe(loaded.characters()[1].id);
    expect(reloadedCombat.turnState().activeId).toBe(
      reloaded.characters()[1].id,
    );
  });

  it('detects an edit from another editor instead of overwriting newer damage', () => {
    localStorage.setItem('pnp-combat-active', 'true');
    localStorage.setItem(
      'pnp-combat-session',
      JSON.stringify([
        {
          name: 'Goblin',
          maxHitPoint: 10,
          currentHitPoint: 10,
          isPlayer: false,
          id: 'goblin-id',
        },
      ]),
    );
    const makeEditor = () => {
      const editorStorage = new CharacterStorageService(
        new BrowserStorageService(),
      );
      return new CharacterService(
        editorStorage,
        new CharacterLibraryService(editorStorage),
        new CombatService(new BrowserStorageService()),
      );
    };
    const first = makeEditor();
    const second = makeEditor();

    first.applyDamage(first.characters()[0], 3);
    second.applyDamage(second.characters()[0], 2);

    expect(
      JSON.parse(localStorage.getItem('pnp-combat-session') ?? '[]')[0]
        .currentHitPoint,
    ).toBe(7);
    expect(first.persistenceError()).toBeNull();
    expect(second.persistenceError()).toContain(
      'konnten nicht gespeichert werden',
    );
  });

  it('prevents a whitespace-variant saved player from duplicating a participant', () => {
    service.setCharacters([new Character('Ada', null, true)]);
    library.savedPlayers.push({ name: 'Ada ', maxHitPoint: null });

    expect(service.addSavedPlayer('Ada ')).toBeNull();
  });

  it('advances to the next participant before removing the active one', () => {
    const first = new Character('First', null, true);
    const second = new Character('Second', null, true);
    const third = new Character('Third', null, true);
    service.setCharacters([first, second, third]);
    combat.startCombat(service.characters());
    combat.nextTurn(service.characters());

    service.remove(second);

    expect(combat.turnState().activeId).toBe(third.id);
    expect(service.characters().map((character) => character.id)).toEqual([
      first.id,
      third.id,
    ]);
  });

  it('wraps the round when the last active participant is removed', () => {
    const first = new Character('First', null, true);
    const last = new Character('Last', null, true);
    service.setCharacters([first, last]);
    combat.startCombat(service.characters());
    combat.nextTurn(service.characters());

    service.remove(last);

    expect(combat.turnState()).toEqual({ round: 2, activeId: first.id });
  });

  it('updates status, damage, and healing immutably through persisted state changes', () => {
    const player = new Character('Player', 10, true);
    const other = new Character('Other', 8, true);
    service.setCharacters([player, other]);

    let previousCharacters = service.characters();
    const currentPlayer = service.characters()[0];
    service.updateStatus(currentPlayer, 'Vergiftet');
    expect(service.characters()).not.toBe(previousCharacters);
    expect(service.characters()[0]).not.toBe(currentPlayer);
    expect(service.characters()[1]).toBe(other);
    expect(currentPlayer.status).toBe('');
    expect(service.characters()[0].status).toBe('Vergiftet');
    expect(storage.loadCurrentCharacters(combat.isOnCombat())[0].status).toBe(
      'Vergiftet',
    );

    previousCharacters = service.characters();
    service.applyDamage(service.characters()[0], 3);
    expect(service.characters()[0].currentHitPoint).toBe(7);
    expect(service.characters()).not.toBe(previousCharacters);
    expect(
      storage.loadCurrentCharacters(combat.isOnCombat())[0].currentHitPoint,
    ).toBe(7);

    previousCharacters = service.characters();
    service.applyHeal(service.characters()[0], 2);
    expect(service.characters()[0].currentHitPoint).toBe(9);
    expect(service.characters()).not.toBe(previousCharacters);
    expect(
      storage.loadCurrentCharacters(combat.isOnCombat())[0].currentHitPoint,
    ).toBe(9);
  });

  it('clears follower placement and resorts when initiative changes during combat', () => {
    const leader = new Character('Leader', null, true);
    const follower = new Character('Follower', 5, false, null, 1);
    const other = new Character('Other', 5, false, null, 2);
    leader.initiative = 12;
    follower.initiative = 12;
    follower.followsId = leader.id;
    other.initiative = 8;
    service.setCharacters([leader, follower, other]);
    combat.startCombat(service.characters());

    service.setInitiative(follower, 15);

    expect(service.characters().map((character) => character.name)).toEqual([
      'Follower',
      'Leader',
      'Other',
    ]);
    expect(service.find(follower.id)?.followsId).toBeNull();
    expect(follower.followsId).toBe(leader.id);
    expect(
      storage
        .loadCurrentCharacters(combat.isOnCombat())
        .map((character) => character.name),
    ).toEqual(['Follower', 'Leader', 'Other']);
  });
});
