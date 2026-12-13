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

  it('creates stable keys for players and monsters', () => {
    const player = new Character('  Aria  ', null, true);
    const monster = new Character('Goblin', 7, false, null, 3);

    expect(player.key).toBe('player:aria');
    expect(monster.key).toBe('monster:3');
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
    firstHelper.followsKey = leader.key;
    secondHelper.followsKey = leader.key;
    chainedHelper.followsKey = firstHelper.key;
    service.setCharacters([
      firstHelper,
      rival,
      leader,
      secondHelper,
      chainedHelper,
    ]);

    service.sortByInitiative();

    expect(service.characters()).toEqual([
      leader,
      firstHelper,
      chainedHelper,
      secondHelper,
      rival,
    ]);
    expect(firstHelper.initiative).toBe(10);
    expect(chainedHelper.initiative).toBe(10);
    expect(secondHelper.initiative).toBe(10);

    leader.setInitiative(15);
    service.sortByInitiative();

    expect(service.characters()[0]).toBe(leader);
    expect(service.characters().slice(1, 4)).toEqual([
      firstHelper,
      chainedHelper,
      secondHelper,
    ]);
    expect(chainedHelper.initiative).toBe(15);
  });

  it('finds participants and initiative ties', () => {
    const first = new Character('First', 5, false, null, 1);
    const second = new Character('Second', 5, false, null, 2);
    const helper = new Character('Helper', 2, false, null, 3);
    first.initiative = 9;
    second.initiative = 9;
    helper.initiative = 9;
    helper.followsKey = first.key;
    service.setCharacters([first, second, helper]);

    expect(service.find(first.key)).toBe(first);
    expect(service.initiativeTies(9, first)).toEqual([second]);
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
      tiedDexterity: { [tied.key]: 4 },
    });

    expect(newcomer.monsterNumber).toBe(2);
    expect(tied.dexterityModifier).toBe(4);
    expect(newcomer.dexterityModifier).toBe(2);
    expect(service.characters()).toEqual([tied, newcomer]);
    expect(JSON.parse(localStorage.getItem('pnp-combat-session') ?? '[]').length).toBe(2);
  });

  it('updates saved template signals after adding a character and importing a library', () => {
    service.addCharacter(new Character('Goblin', 7, false));

    expect(service.savedMonsters()).toEqual([{ name: 'Goblin', maxHitPoint: 7 }]);

    expect(service.importLibrary(JSON.stringify({
      monsters: [{ name: 'Ogre', maxHitPoint: 30 }],
      players: [{ name: 'Ada' }],
    }), 'add')).toBeTrue();

    expect(service.savedMonsters()).toEqual([
      { name: 'Goblin', maxHitPoint: 7 },
      { name: 'Ogre', maxHitPoint: 30 },
    ]);
    expect(service.savedPlayers()).toEqual([{ name: 'Ada', maxHitPoint: null }]);
  });

  it('adds a participant directly after its leader and links it for future sorting', () => {
    const leader = new Character('Leader', null, true);
    leader.initiative = 11;
    const existingHelper = new Character('Existing Helper', 3, false, null, 1);
    existingHelper.initiative = 11;
    existingHelper.followsKey = leader.key;
    service.setCharacters([leader, existingHelper]);
    const summoned = new Character('Summoned', 4, false);

    service.addCharacterInCombat(summoned, {
      kind: 'after',
      leaderKey: leader.key,
    });

    expect(summoned.initiative).toBe(11);
    expect(summoned.followsKey).toBe(leader.key);
    expect(summoned.monsterNumber).toBe(2);
    expect(service.characters()).toEqual([leader, existingHelper, summoned]);
  });

  it('clears helper links after combat and loads old sessions without the field', () => {
    const player = new Character('Player', null, true);
    player.followsKey = 'player:other';
    const monster = new Character('Monster', 3, false, null, 1);
    monster.followsKey = player.key;
    service.setCharacters([player, monster]);

    service.resetAfterCombat();
    expect(player.followsKey).toBeNull();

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

    expect(loaded.characters()[0].followsKey).toBeNull();
  });

  it('removes a participant, emits a new array reference, and persists the change', () => {
    const player = new Character('Player', null, true);
    const monster = new Character('Monster', 5, false, null, 1);
    service.setCharacters([player, monster]);
    const previousCharacters = service.characters();

    service.remove(player);

    expect(service.characters()).toEqual([monster]);
    expect(service.characters()).not.toBe(previousCharacters);
    expect(storage.loadCurrentCharacters(combat.isOnCombat()).map((character) => character.name)).toEqual(['Monster']);
  });

  it('updates status, damage, and healing through persisted state changes', () => {
    const player = new Character('Player', 10, true);
    service.setCharacters([player]);

    let previousCharacters = service.characters();
    service.updateStatus(player, 'Vergiftet');
    expect(service.characters()).not.toBe(previousCharacters);
    expect(storage.loadCurrentCharacters(combat.isOnCombat())[0].status).toBe('Vergiftet');

    previousCharacters = service.characters();
    service.applyDamage(player, 3);
    expect(player.hitPoint).toBe(7);
    expect(service.characters()).not.toBe(previousCharacters);
    expect(storage.loadCurrentCharacters(combat.isOnCombat())[0].hitPoint).toBe(7);

    previousCharacters = service.characters();
    service.applyHeal(player, 2);
    expect(player.hitPoint).toBe(9);
    expect(service.characters()).not.toBe(previousCharacters);
    expect(storage.loadCurrentCharacters(combat.isOnCombat())[0].hitPoint).toBe(9);
  });

  it('clears follower placement and resorts when initiative changes during combat', () => {
    const leader = new Character('Leader', null, true);
    const follower = new Character('Follower', 5, false, null, 1);
    const other = new Character('Other', 5, false, null, 2);
    leader.initiative = 12;
    follower.initiative = 12;
    follower.followsKey = leader.key;
    other.initiative = 8;
    service.setCharacters([leader, follower, other]);
    combat.startCombat(service.characters());

    service.setInitiative(follower, 15);

    expect(follower.followsKey).toBeNull();
    expect(service.characters()).toEqual([follower, leader, other]);
    expect(storage.loadCurrentCharacters(combat.isOnCombat()).map((character) => character.name)).toEqual([
      'Follower',
      'Leader',
      'Other',
    ]);
  });
});