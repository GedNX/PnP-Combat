import { Character } from '../model/character.model';
import { CharacterLibraryService } from './character-library.service';
import { CharacterService } from './character.service';
import { CharacterStorageService } from './character-storage.service';

describe('CharacterService', () => {
  let storage: CharacterStorageService;
  let library: CharacterLibraryService;
  let service: CharacterService;

  beforeEach(() => {
    localStorage.clear();
    storage = new CharacterStorageService();
    library = new CharacterLibraryService(storage);
    service = new CharacterService(storage, library);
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
    service.characters.push(slow, later, fast);

    service.sortByInitiative();

    expect(service.characters).toEqual([fast, slow, later]);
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
    service.characters.push(
      firstHelper,
      rival,
      leader,
      secondHelper,
      chainedHelper,
    );

    service.sortByInitiative();

    expect(service.characters).toEqual([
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

    expect(service.characters[0]).toBe(leader);
    expect(service.characters.slice(1, 4)).toEqual([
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
    service.characters.push(first, second, helper);

    expect(service.find(first.key)).toBe(first);
    expect(service.initiativeTies(9, first)).toEqual([second]);
  });

  it('adds an initiative-placed participant and applies supplied tie breakers', () => {
    const tied = new Character('Tied', 8, false, null, 1);
    tied.initiative = 14;
    service.characters.push(tied);
    localStorage.setItem('pnp-combat-active', 'true');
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
    expect(service.characters).toEqual([tied, newcomer]);
    expect(JSON.parse(localStorage.getItem('pnp-combat-session') ?? '[]').length).toBe(2);
  });

  it('adds a participant directly after its leader and links it for future sorting', () => {
    const leader = new Character('Leader', null, true);
    leader.initiative = 11;
    const existingHelper = new Character('Existing Helper', 3, false, null, 1);
    existingHelper.initiative = 11;
    existingHelper.followsKey = leader.key;
    service.characters.push(leader, existingHelper);
    const summoned = new Character('Summoned', 4, false);

    service.addCharacterInCombat(summoned, {
      kind: 'after',
      leaderKey: leader.key,
    });

    expect(summoned.initiative).toBe(11);
    expect(summoned.followsKey).toBe(leader.key);
    expect(summoned.monsterNumber).toBe(2);
    expect(service.characters).toEqual([leader, existingHelper, summoned]);
  });

  it('clears helper links after combat and loads old sessions without the field', () => {
    const player = new Character('Player', null, true);
    player.followsKey = 'player:other';
    const monster = new Character('Monster', 3, false, null, 1);
    monster.followsKey = player.key;
    service.characters.push(player, monster);

    service.resetAfterCombat();
    expect(player.followsKey).toBeNull();

    localStorage.setItem('pnp-combat-active', 'true');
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
    const loadedStorage = new CharacterStorageService();
    const loaded = new CharacterService(
      loadedStorage,
      new CharacterLibraryService(loadedStorage),
    );

    expect(loaded.characters[0].followsKey).toBeNull();
  });
});