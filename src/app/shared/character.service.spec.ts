import { Character } from '../model/character.model';
import { BrowserStorageService } from './browser-storage.service';
import { CharacterLibraryService } from './character-library.service';
import { CharacterService } from './character.service';
import { CharacterStorageService } from './character-storage.service';
import { CombatService } from './combat.service';
import { LibraryEditingService } from './library-editing.service';

describe('CharacterService', () => {
  let storage: CharacterStorageService;
  let library: CharacterLibraryService;
  let browserStorage: BrowserStorageService;
  let combat: CombatService;
  let libraryEditing: LibraryEditingService;
  let service: CharacterService;

  beforeEach(() => {
    localStorage.clear();
    browserStorage = new BrowserStorageService();
    storage = new CharacterStorageService(browserStorage);
    library = new CharacterLibraryService(storage);
    combat = new CombatService(browserStorage);
    libraryEditing = new LibraryEditingService();
    service = new CharacterService(storage, library, combat, libraryEditing);
  });

  afterEach(() => vi.restoreAllMocks());

  it('does not automatically save combat reinforcements to the library', () => {
    const leader = new Character('Leader', null, true);
    leader.setInitiative(12);
    service.setCharacters([leader]);
    expect(service.beginCombat()).toBe(true);
    expect(combat.startCombat(service.characters())).toBe(true);
    const saveLibrary = vi.spyOn(library, 'save');

    service.addCharacterInCombat(new Character('Summoned', 4, false), {
      kind: 'initiative',
      initiative: 14,
      dexterityModifier: null,
    });
    service.addCharacter(new Character('Extra', 5, false));

    expect(saveLibrary).not.toHaveBeenCalled();
    expect(library.savedMonsters).toEqual([]);
    expect(service.characters().map(({ name }) => name)).toEqual([
      'Summoned',
      'Leader',
      'Extra',
    ]);
  });

  it('keeps deleted dead-player names blocked after reloading the shared state', () => {
    const state = storage.loadLibraryPreparationState()!;
    expect(
      storage.saveLibraryPreparationState({
        ...state,
        deceasedPlayerNames: ['ada'],
      }),
    ).toBe(true);

    service.addCharacter(new Character(' ADA ', null, true));

    expect(service.characters()).toEqual([]);
    expect(library.createPlayer('Ada')).toBeNull();
  });

  it('rejects damage to fled monsters and permits it after their return', () => {
    const monster = new Character('Goblin', 5, false);
    service.setCharacters([monster]);
    service.beginCombat();
    combat.startCombat(service.characters());
    service.setFled(monster, true);
    const fled = service.find(monster.id)!;
    expect(service.applyDamage(fled, 5)).toBeUndefined();
    expect(service.find(monster.id)?.currentHitPoint).toBe(5);
    expect(combat.isOnCombat()).toBe(true);
    service.setFled(fled, false);
    service.applyDamage(service.find(monster.id)!, 1);
    expect(service.find(monster.id)?.currentHitPoint).toBe(4);
  });

  it('rejects healing fled monsters and permits it after their return', () => {
    const monster = new Character('Goblin', 5, false);
    monster.takeDamage(2);
    service.setCharacters([monster]);
    service.beginCombat();
    combat.startCombat(service.characters());
    service.setFled(monster, true);
    const fled = service.find(monster.id)!;
    const copy = fled.clone();
    copy.heal(1);
    expect(copy.currentHitPoint).toBe(3);
    service.applyHeal(fled, 1);
    expect(service.find(monster.id)?.currentHitPoint).toBe(3);
    service.setFled(fled, false);
    service.applyHeal(service.find(monster.id)!, 1);
    expect(service.find(monster.id)?.currentHitPoint).toBe(4);
  });

  it('keeps monster deaths final and advances the active turn for both death paths', () => {
    const player = new Character('Player', null, true);
    const damagedMonster = new Character('Damaged', 5, false, null, 1);
    const zeroHpMonster = new Character('Zero HP', 3, false, null, 2);
    service.setCharacters([player, damagedMonster, zeroHpMonster]);
    service.beginCombat();
    combat.startCombat(service.characters());
    combat.setActiveId(damagedMonster.id);

    service.applyDamage(damagedMonster, 5);

    expect(combat.turnState().activeId).toBe(zeroHpMonster.id);
    expect(service.find(damagedMonster.id)?.isDead).toBe(true);
    service.applyHeal(service.find(damagedMonster.id)!, 5);
    service.configureHitPoints(service.find(damagedMonster.id)!, 10);
    expect(service.find(damagedMonster.id)?.currentHitPoint).toBe(0);
    expect(service.find(damagedMonster.id)?.maxHitPoint).toBe(5);

    combat.setActiveId(zeroHpMonster.id);
    service.configureHitPoints(zeroHpMonster, 0);

    expect(combat.turnState().activeId).toBe(player.id);
    expect(service.find(zeroHpMonster.id)?.isDead).toBe(true);
    expect(service.allMonstersDeadNotice()).toBe(true);
    expect(combat.isOnCombat()).toBe(true);
  });

  it('automatically ends combat after the last monster dies when no participant can act', () => {
    const player = new Character('Fled player', null, true);
    const monster = new Character('Last monster', 5, false, null, 1);
    service.setCharacters([player, monster]);
    service.beginCombat();
    combat.startCombat(service.characters());
    service.setFled(player, true);

    service.applyDamage(service.find(monster.id)!, 5);

    expect(combat.isOnCombat()).toBe(false);
    expect(service.characters()).toEqual([]);
    expect(service.automaticCombatEndNotice()).toEqual({
      name: null,
      reason: 'Es gibt keine zugfähige Figur mehr.',
      removedParticipantCount: 2,
      allMonstersDead: true,
    });
  });

  it('recovers a failed automatic monster-death combat end from the saved session', () => {
    const player = new Character('Fled player', null, true);
    const monster = new Character('Last monster', 5, false, null, 1);
    service.setCharacters([player, monster]);
    service.beginCombat();
    combat.startCombat(service.characters());
    service.setFled(player, true);
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(
      function (key, value) {
        if (key === 'pnp-combat-library-preparation')
          throw new DOMException('Full', 'QuotaExceededError');
        setItem.call(localStorage, key, value);
      },
    );

    service.applyDamage(service.find(monster.id)!, 5);
    expect(combat.isOnCombat()).toBe(true);

    vi.restoreAllMocks();
    const restoredStorage = new CharacterStorageService(browserStorage);
    const restoredCombat = new CombatService(browserStorage);
    const restored = new CharacterService(
      restoredStorage,
      new CharacterLibraryService(restoredStorage),
      restoredCombat,
    );

    expect(restoredCombat.isOnCombat()).toBe(false);
    expect(restored.characters()).toEqual([]);
    expect(restored.automaticCombatEndNotice()?.allMonstersDead).toBe(true);
  });

  it('skips fleeing participants, preserves their position, and resumes a paused fight', () => {
    const first = new Character('First', null, true);
    const second = new Character('Second', 10, false);
    const third = new Character('Third', null, true);
    service.setCharacters([first, second, third]);
    service.beginCombat();
    combat.startCombat(service.characters());

    expect(service.setFled(second, true)).toBe(true);
    combat.nextTurn(service.characters());
    expect(combat.turnState()).toEqual({ round: 1, activeId: third.id });
    expect(service.setFled(service.find(second.id)!, false)).toBe(true);
    combat.nextTurn(service.characters());
    expect(combat.turnState()).toEqual({ round: 2, activeId: first.id });
    combat.nextTurn(service.characters());
    expect(combat.turnState()).toEqual({ round: 2, activeId: second.id });

    service.setFled(service.find(first.id)!, true);
    service.setFled(service.find(third.id)!, true);
    service.setFled(service.find(second.id)!, true);
    expect(combat.isOnCombat()).toBe(true);
    expect(combat.turnState().activeId).toBeNull();
    expect(
      storage.loadCurrentCharacters(true).every((item) => item.isFled),
    ).toBe(true);
    service.setFled(service.find(third.id)!, false);
    expect(combat.turnState()).toEqual({ round: 2, activeId: third.id });
  });

  it('does not end combat on death while a fled participant can return', () => {
    const player = new Character('Player', null, true);
    const monster = new Character('Monster', 5, false);
    service.setCharacters([player, monster]);
    service.beginCombat();
    combat.startCombat(service.characters());
    service.setFled(monster, true);
    service.setPlayerState(player, 'dead');
    expect(combat.isOnCombat()).toBe(true);
    expect(combat.turnState().activeId).toBeNull();
    service.reloadCurrentState();
    expect(combat.isOnCombat()).toBe(true);
    service.setFled(service.find(monster.id)!, false);
    expect(combat.turnState().activeId).toBe(monster.id);
  });

  it('lets a returning participant act in the current round if its position is still ahead', () => {
    const first = new Character('First', null, true);
    const second = new Character('Second', 5, false);
    const third = new Character('Third', null, true);
    service.setCharacters([first, second, third]);
    service.beginCombat();
    combat.startCombat(service.characters());
    service.setFled(second, true);
    service.setFled(service.find(second.id)!, false);
    combat.nextTurn(service.characters());
    expect(combat.turnState()).toEqual({ round: 1, activeId: second.id });
  });

  it('restores a paused fight and clears flight after manual combat end', () => {
    const player = new Character('Player', null, true);
    service.setCharacters([player]);
    service.beginCombat();
    combat.startCombat(service.characters());
    service.setFled(player, true);
    const restoredCombat = new CombatService(browserStorage);
    const restored = new CharacterService(
      new CharacterStorageService(browserStorage),
      new CharacterLibraryService(new CharacterStorageService(browserStorage)),
      restoredCombat,
    );
    expect(restored.find(player.id)?.isFled).toBe(true);
    expect(restoredCombat.turnState().activeId).toBeNull();
    expect(restored.setFled(restored.find(player.id)!, false)).toBe(true);
    expect(restoredCombat.turnState().activeId).toBe(player.id);
    restored.setFled(restored.find(player.id)!, true);
    expect(restored.finishCombat()).toBe(true);
    expect(restored.find(player.id)?.isFled).toBe(false);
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
    player.playerState = 'dying';
    player.initiative = 12;
    player.status = 'Vergiftet';
    player.followsId = 'leader-id';
    const clone = player.clone();

    expect(player.isDying).toBe(true);
    expect(player.isDefeated).toBe(false);
    expect(player.canTakeTurn).toBe(true);
    expect(clone).not.toBe(player);
    expect(clone).toEqual(player);

    player.playerState = 'dead';
    expect(player.isDead).toBe(true);
    expect(player.isDefeated).toBe(true);
    expect(player.canTakeTurn).toBe(false);

    const monster = new Character('Monster', 5, false, null, 1);
    monster.currentHitPoint = 0;
    monster.setCurrentHitPoint(-5);
    expect(monster.isDefeated).toBe(true);
    expect(monster.currentHitPoint).toBe(0);
    expect(monster.canTakeTurn).toBe(false);
  });

  it('ignores hit point construction and service operations for players', () => {
    const player = new Character('Aria', 10, true);
    service.setCharacters([player]);

    player.setCurrentHitPoint(5);
    player.takeDamage(2);
    player.heal(1);
    service.configureHitPoints(player, 20);
    service.applyHeal(player, 3);

    expect(service.applyDamage(player, 3)).toBeUndefined();
    expect(service.characters()[0].maxHitPoint).toBeNull();
    expect(service.characters()[0].currentHitPoint).toBeNull();
  });

  it('persists player states and advances after the active death across a round', () => {
    const first = new Character('First', null, true);
    const nonActive = new Character('Nonactive', null, true);
    const last = new Character('Last', null, true);
    service.setCharacters([first, nonActive, last]);
    service.beginCombat();
    combat.startCombat(service.characters());

    expect(service.setPlayerState(first, 'dying')).toBe(true);
    expect(service.find(first.id)?.canTakeTurn).toBe(true);
    expect(service.setPlayerState(nonActive, 'stable')).toBe(true);
    expect(service.find(nonActive.id)?.canTakeTurn).toBe(true);
    expect(service.setPlayerState(nonActive, 'dead')).toBe(true);
    expect(combat.turnState().activeId).toBe(first.id);

    combat.nextTurn(service.characters());
    expect(combat.turnState().activeId).toBe(last.id);
    expect(service.setPlayerState(last, 'dead')).toBe(true);

    expect(combat.turnState()).toEqual({ round: 2, activeId: first.id });
    expect(service.find(last.id)?.playerState).toBe('dead');
    expect(
      storage.loadCurrentCharacters(true).map((item) => item.playerState),
    ).toEqual(['dying', 'dead', 'dead']);
    expect(service.setPlayerState(service.find(last.id)!, 'stable')).toBe(
      false,
    );
  });

  it('automatically ends combat and removes all participants when nobody can act', () => {
    const player = new Character('Aria', null, true);
    const defeatedMonster = new Character('Defeated', 0, false, null, 1);
    service.setCharacters([player, defeatedMonster]);
    service.beginCombat();
    combat.startCombat(service.characters());

    expect(service.setPlayerState(player, 'dead')).toBe(true);

    expect(service.characters()).toEqual([]);
    expect(combat.isOnCombat()).toBe(false);
    expect(storage.loadCurrentCharacters(false)).toEqual([]);
    expect(
      JSON.parse(localStorage.getItem('pnp-combat-library-preparation') ?? '{}')
        .preparation,
    ).toEqual([]);
    expect(localStorage.getItem('pnp-combat-session')).toBeNull();
    expect(service.savedPlayers()).toEqual([{ name: 'Aria', isAlive: false }]);
    expect(service.automaticCombatEndNotice()).toEqual({
      name: 'Aria',
      reason: 'Es gibt keine zugfähige Figur mehr.',
      removedParticipantCount: 2,
    });
  });

  it('keeps only living players and resets their state after a manual end', () => {
    const dying = new Character('Dying', null, true);
    const surviving = new Character('Surviving', null, true);
    const monster = new Character('Monster', 8, false, null, 1);
    service.setCharacters([dying, surviving, monster]);
    service.beginCombat();
    combat.startCombat(service.characters());
    service.setPlayerState(dying, 'dead');
    service.setPlayerState(surviving, 'stable');

    expect(service.finishCombat()).toBe(true);

    expect(combat.isOnCombat()).toBe(false);
    expect(service.characters()).toEqual([
      expect.objectContaining({
        name: 'Surviving',
        playerState: 'normal',
        initiative: -1,
      }),
    ]);
    expect(
      storage.loadCurrentCharacters(false).map((item) => item.name),
    ).toEqual(['Surviving']);
  });

  it('keeps combat and its roster when manual preparation storage fails', () => {
    const player = new Character('Aria', null, true);
    service.setCharacters([player]);
    service.beginCombat();
    combat.startCombat(service.characters());
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(
      function (key, value) {
        if (key === 'pnp-combat-library-preparation')
          throw new DOMException('Full', 'QuotaExceededError');
        setItem.call(localStorage, key, value);
      },
    );

    expect(service.finishCombat()).toBe(false);

    expect(combat.isOnCombat()).toBe(true);
    expect(service.characters()).toEqual([player]);
    expect(service.persistenceError()).toContain(
      'konnten nicht gespeichert werden',
    );
  });

  it('keeps the active session when manual combat cleanup fails late', () => {
    const player = new Character('Aria', null, true);
    service.setCharacters([player]);
    service.beginCombat();
    combat.startCombat(service.characters());
    const removeItem = Storage.prototype.removeItem;
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(
      function (key) {
        if (key === 'pnp-combat-turn')
          throw new DOMException('Unavailable', 'UnknownError');
        removeItem.call(localStorage, key);
      },
    );

    expect(service.finishCombat()).toBe(false);

    expect(combat.isOnCombat()).toBe(true);
    expect(service.characters().map((character) => character.name)).toEqual([
      'Aria',
    ]);
    expect(localStorage.getItem('pnp-combat-session')).not.toBeNull();
  });

  it('does not change player state or turn when the death marker cannot be saved', () => {
    const player = new Character('Aria', null, true);
    service.addCharacter(player);
    service.beginCombat();
    combat.startCombat(service.characters());
    const activeId = combat.turnState().activeId;
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(
      function (key, value) {
        if (key === 'pnp-combat-library-preparation')
          throw new DOMException('Full', 'QuotaExceededError');
        setItem.call(localStorage, key, value);
      },
    );

    expect(service.setPlayerState(player, 'dead')).toBe(false);

    expect(service.find(player.id)?.playerState).toBe('normal');
    expect(combat.turnState().activeId).toBe(activeId);
    expect(service.persistenceError()).toContain('Bibliotheksänderungen');
  });

  it('recovers a partial automatic end from the persisted tombstone and session', () => {
    const player = new Character('Aria', null, true);
    const monster = new Character('Defeated', 0, false, null, 1);
    service.setCharacters([player, monster]);
    service.beginCombat();
    combat.startCombat(service.characters());
    const setItem = Storage.prototype.setItem;
    let sharedStateWrites = 0;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(
      function (key, value) {
        if (
          key === 'pnp-combat-library-preparation' &&
          ++sharedStateWrites === 2
        )
          throw new DOMException('Full', 'QuotaExceededError');
        setItem.call(localStorage, key, value);
      },
    );

    expect(service.setPlayerState(player, 'dead')).toBe(false);
    expect(service.find(player.id)?.playerState).toBe('dead');
    expect(combat.isOnCombat()).toBe(true);
    expect(service.automaticCombatEndNotice()).toBeNull();

    vi.restoreAllMocks();
    const reloadedStorage = new CharacterStorageService(
      new BrowserStorageService(),
    );
    const reloadedCombat = new CombatService(new BrowserStorageService());
    const reloaded = new CharacterService(
      reloadedStorage,
      new CharacterLibraryService(reloadedStorage),
      reloadedCombat,
    );

    expect(reloaded.characters()).toEqual([]);
    expect(reloadedCombat.isOnCombat()).toBe(false);
    expect(reloaded.automaticCombatEndNotice()?.name).toBe('Aria');
    expect(
      JSON.parse(localStorage.getItem('pnp-combat-library-preparation') ?? '{}')
        .preparation,
    ).toEqual([]);
    expect(localStorage.getItem('pnp-combat-session')).toBeNull();
  });

  it('retries an automatic end when the already-dead participant is applied again', () => {
    const player = new Character('Aria', null, true);
    const monster = new Character('Defeated', 0, false, null, 1);
    service.setCharacters([player, monster]);
    service.beginCombat();
    combat.startCombat(service.characters());
    const setItem = Storage.prototype.setItem;
    let sharedStateWrites = 0;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(
      function (key, value) {
        if (
          key === 'pnp-combat-library-preparation' &&
          ++sharedStateWrites === 2
        )
          throw new DOMException('Full', 'QuotaExceededError');
        setItem.call(localStorage, key, value);
      },
    );

    expect(service.setPlayerState(player, 'dead')).toBe(false);
    vi.restoreAllMocks();

    expect(service.setPlayerState(service.find(player.id)!, 'dead')).toBe(true);

    expect(combat.isOnCombat()).toBe(false);
    expect(service.characters()).toEqual([]);
    expect(service.automaticCombatEndNotice()?.name).toBe('Aria');
  });

  it('reports the last death that triggered automatic end after reloading', () => {
    const first = new Character('First', null, true);
    const last = new Character('Last', null, true);
    service.setCharacters([first, last]);
    service.beginCombat();
    combat.startCombat(service.characters());
    expect(service.setPlayerState(first, 'dead')).toBe(true);
    const setItem = Storage.prototype.setItem;
    let sharedStateWrites = 0;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(
      function (key, value) {
        if (
          key === 'pnp-combat-library-preparation' &&
          ++sharedStateWrites === 2
        )
          throw new DOMException('Full', 'QuotaExceededError');
        setItem.call(localStorage, key, value);
      },
    );

    expect(service.setPlayerState(last, 'dead')).toBe(false);
    vi.restoreAllMocks();
    const reloadedStorage = new CharacterStorageService(
      new BrowserStorageService(),
    );
    const reloadedCombat = new CombatService(new BrowserStorageService());
    const reloaded = new CharacterService(
      reloadedStorage,
      new CharacterLibraryService(reloadedStorage),
      reloadedCombat,
    );

    expect(reloaded.automaticCombatEndNotice()?.name).toBe('Last');
  });

  it('restores participants and retries when automatic combat state storage fails', () => {
    const player = new Character('Aria', null, true);
    const monster = new Character('Defeated', 0, false, null, 1);
    service.setCharacters([player, monster]);
    service.beginCombat();
    combat.startCombat(service.characters());
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(
      function (key, value) {
        if (key === 'pnp-combat-active')
          throw new DOMException('Full', 'QuotaExceededError');
        setItem.call(localStorage, key, value);
      },
    );

    expect(service.setPlayerState(player, 'dead')).toBe(false);

    expect(service.characters().map((item) => item.name)).toEqual([
      'Aria',
      'Defeated',
    ]);
    expect(combat.isOnCombat()).toBe(true);
    expect(service.automaticCombatEndNotice()).toBeNull();
    expect(
      JSON.parse(localStorage.getItem('pnp-combat-session') ?? '{}')
        .characters[0].playerState,
    ).toBe('dead');

    vi.restoreAllMocks();
    const reloadedStorage = new CharacterStorageService(
      new BrowserStorageService(),
    );
    const reloadedCombat = new CombatService(new BrowserStorageService());
    const reloaded = new CharacterService(
      reloadedStorage,
      new CharacterLibraryService(reloadedStorage),
      reloadedCombat,
    );

    expect(reloaded.characters()).toEqual([]);
    expect(reloadedCombat.isOnCombat()).toBe(false);
    expect(reloaded.automaticCombatEndNotice()?.name).toBe('Aria');
  });

  it('moves a restored active turn off a dead participant', () => {
    const dead = new Character('Dead', null, true);
    dead.playerState = 'dead';
    const living = new Character('Living', null, true);
    localStorage.setItem('pnp-combat-active', 'true');
    localStorage.setItem(
      'pnp-combat-turn',
      JSON.stringify({ round: 3, activeId: dead.id }),
    );
    localStorage.setItem(
      'pnp-combat-library',
      JSON.stringify({
        monsters: [],
        players: [{ name: 'Dead', isAlive: false }],
      }),
    );
    localStorage.setItem('pnp-combat-session', JSON.stringify([dead, living]));
    const reloadedStorage = new CharacterStorageService(
      new BrowserStorageService(),
    );
    const reloadedCombat = new CombatService(new BrowserStorageService());

    new CharacterService(
      reloadedStorage,
      new CharacterLibraryService(reloadedStorage),
      reloadedCombat,
    );

    expect(reloadedCombat.turnState()).toEqual({
      round: 3,
      activeId: living.id,
    });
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

    expect(service.needsDexterityModifier(leader)).toBe(true);
    expect(service.needsDexterityModifier(follower)).toBe(false);
    expect(service.needsDexterityModifier(orphan)).toBe(true);
    expect(service.isActiveFollower(follower)).toBe(true);
    expect(service.isActiveFollower(orphan)).toBe(false);

    service.setCharacters([leader]);
    expect(service.needsDexterityModifier(leader)).toBe(false);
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
    ).toBe(true);

    expect(service.savedMonsters()).toEqual([
      { name: 'Goblin', maxHitPoint: 7 },
      { name: 'Ogre', maxHitPoint: 30 },
    ]);
    expect(service.savedPlayers()).toEqual([{ name: 'Ada', isAlive: true }]);
  });

  it('cancels indirect library changes without changing referenced templates', () => {
    storage.saveLibrary([{ name: 'Ogre', maxHitPoint: 10 }], []);
    const prepared = new Character('Ogre', 10, false, null, 1, 'prepared-ogre');
    prepared.setCurrentHitPoint(6);
    storage.savePreparation([prepared]);
    const state = storage.loadLibraryPreparationState()!;
    expect(
      storage.saveLibraryPreparationState({
        ...state,
        encounterTemplates: [
          {
            name: 'Lair',
            monsters: [
              { name: 'Ogre', maxHitPoint: 10, status: 'Guard' },
              { name: 'Ogre', maxHitPoint: 18, status: 'Wounded' },
            ],
          },
        ],
      }),
    ).toBe(true);
    service.reloadCurrentState();
    const before = localStorage.getItem('pnp-combat-library-preparation');

    service.addCharacter(new Character('Ogre', 20, false));

    expect(service.pendingLibraryAddition()).not.toBeNull();
    expect(service.characters()).toHaveLength(1);
    expect(localStorage.getItem('pnp-combat-library-preparation')).toBe(before);
    service.cancelPendingLibraryAddition();
    expect(service.pendingLibraryAddition()).toBeNull();
    expect(localStorage.getItem('pnp-combat-library-preparation')).toBe(before);
  });

  it('confirms linked library, participant, and template changes atomically', () => {
    storage.saveLibrary([{ name: 'Ogre', maxHitPoint: 10 }], []);
    const prepared = new Character('Ogre', 10, false, null, 1, 'prepared-ogre');
    prepared.setCurrentHitPoint(6);
    prepared.status = 'Concentrating';
    storage.savePreparation([prepared]);
    const state = storage.loadLibraryPreparationState()!;
    expect(
      storage.saveLibraryPreparationState({
        ...state,
        encounterTemplates: [
          {
            name: 'Lair',
            monsters: [
              { name: 'Ogre', maxHitPoint: 10, status: 'Guard' },
              { name: 'Ogre', maxHitPoint: 18, status: 'Wounded' },
            ],
          },
        ],
      }),
    ).toBe(true);
    service.reloadCurrentState();

    service.addCharacter(new Character('Ogre', 20, false));
    const pending = service.pendingLibraryAddition();
    expect(pending?.templateChanges).toHaveLength(1);
    expect(pending?.participantChanges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ identity: 'prepared-ogre', oldValue: 10 }),
      ]),
    );
    expect(service.confirmPendingLibraryAddition()).toBe(true);

    expect(storage.loadLibraryPreparationState()).toMatchObject({
      monsters: [{ name: 'Ogre', maxHitPoint: 20 }],
      preparation: [
        expect.objectContaining({
          id: 'prepared-ogre',
          maxHitPoint: 20,
          currentHitPoint: 6,
          status: 'Concentrating',
        }),
        expect.objectContaining({
          name: 'Ogre',
          maxHitPoint: 20,
          currentHitPoint: 20,
        }),
      ],
      encounterTemplates: [
        {
          name: 'Lair',
          monsters: [
            { name: 'Ogre', maxHitPoint: 20, status: 'Guard' },
            { name: 'Ogre', maxHitPoint: 18, status: 'Wounded' },
          ],
        },
      ],
    });
    expect(service.characters()).toHaveLength(2);
    expect(service.pendingLibraryAddition()).toBeNull();
  });

  it('applies imported death markers to prepared participants immediately', () => {
    const player = new Character('Aria', null, true);
    service.setCharacters([player]);
    expect(storage.savePreparation([player])).toBe(true);
    service.reloadCurrentState();

    expect(
      service.importLibrary(
        JSON.stringify({
          monsters: [],
          players: [{ name: 'Aria', isAlive: false }],
        }),
        'replace',
      ),
    ).toBe(true);

    expect(service.find(player.id)?.playerState).toBe('dead');
    expect(storage.loadCurrentCharacters(false)[0].playerState).toBe('dead');
  });

  it('rejects an import during combat without changing participants or the turn', () => {
    const active = new Character('Active', null, true);
    const next = new Character('Next', null, true);
    service.setCharacters([active, next]);
    service.beginCombat();
    combat.startCombat(service.characters());

    expect(
      service.importLibrary(
        JSON.stringify({
          monsters: [],
          players: [
            { name: 'Active', isAlive: false },
            { name: 'Next', isAlive: true },
          ],
        }),
        'replace',
      ),
    ).toBe(false);

    expect(service.find(active.id)?.playerState).toBe('normal');
    expect(combat.turnState().activeId).toBe(active.id);
    expect(
      storage
        .loadCurrentCharacters(true)
        .find((character) => character.id === active.id)?.playerState,
    ).toBe('normal');
    expect(service.libraryImportError()).toContain('während eines Kampfes');
  });

  it('keeps combat active when an import attempts to kill the last eligible player', () => {
    const player = new Character('Aria', null, true);
    service.setCharacters([player]);
    service.beginCombat();
    combat.startCombat(service.characters());

    expect(
      service.importLibrary(
        JSON.stringify({
          monsters: [],
          players: [{ name: 'Aria', isAlive: false }],
        }),
        'replace',
      ),
    ).toBe(false);

    expect(combat.isOnCombat()).toBe(true);
    expect(service.find(player.id)?.playerState).toBe('normal');
    expect(service.automaticCombatEndNotice()).toBeNull();
  });

  it('does not revive a prepared dead participant when an import restores its template', () => {
    const dead = new Character('Dead', null, true);
    dead.playerState = 'dead';
    const living = new Character('Living', null, true);
    service.setCharacters([dead, living]);
    expect(storage.savePreparation([dead, living])).toBe(true);
    service.reloadCurrentState();

    expect(
      service.importLibrary(
        JSON.stringify({
          monsters: [],
          players: [
            { name: 'Dead', isAlive: true },
            { name: 'Living', isAlive: true },
          ],
        }),
        'replace',
      ),
    ).toBe(true);

    expect(service.find(dead.id)?.playerState).toBe('dead');
    expect(service.find(dead.id)?.canTakeTurn).toBe(false);
    expect(combat.isOnCombat()).toBe(false);
  });

  it('reports a storage error without applying any part of an import', () => {
    const player = new Character('Aria', null, true);
    service.setCharacters([player]);
    expect(storage.savePreparation([player])).toBe(true);
    service.reloadCurrentState();
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(
      function (key, value) {
        if (key === 'pnp-combat-library-preparation')
          throw new DOMException('Full', 'QuotaExceededError');
        setItem.call(localStorage, key, value);
      },
    );

    expect(
      service.importLibrary(
        JSON.stringify({
          monsters: [],
          players: [{ name: 'Aria', isAlive: false }],
        }),
        'replace',
      ),
    ).toBe(false);

    expect(service.find(player.id)?.playerState).toBe('normal');
    expect(service.savedPlayers()).toEqual([]);
    expect(storage.loadCurrentCharacters(false)[0].playerState).toBe('normal');
    expect(service.libraryImportError()).toContain('unverändert');
  });

  it('does not apply an import to a concurrent active session edit', () => {
    const active = new Character('Active', null, true);
    const next = new Character('Next', null, true);
    service.setCharacters([active, next]);
    service.beginCombat();
    combat.startCombat(service.characters());
    const concurrentSession = [
      { ...active, status: 'Changed elsewhere' },
      next,
    ];
    localStorage.setItem(
      'pnp-combat-session',
      JSON.stringify(concurrentSession),
    );

    expect(
      service.importLibrary(
        JSON.stringify({
          monsters: [],
          players: [
            { name: 'Active', isAlive: false },
            { name: 'Next', isAlive: true },
          ],
        }),
        'replace',
      ),
    ).toBe(false);

    expect(service.find(active.id)?.playerState).toBe('normal');
    expect(
      JSON.parse(localStorage.getItem('pnp-combat-session') ?? '[]')[0].status,
    ).toBe('Changed elsewhere');
    expect(service.libraryImportError()).toContain('während eines Kampfes');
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
    ).toBe(true);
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
    library.savedPlayers.push({ name: 'Ada ', isAlive: true });

    expect(service.addSavedPlayer('Ada ')).toBeNull();
  });

  it('blocks dead player names through direct participant service calls', () => {
    expect(
      service.importLibrary(
        JSON.stringify({
          monsters: [],
          players: [{ name: 'Ada', isAlive: false }],
        }),
        'replace',
      ),
    ).toBe(true);

    service.addCharacter(new Character(' ada ', null, true));
    service.addCharacterInCombat(new Character('ADA', null, true), {
      kind: 'initiative',
      initiative: 12,
      dexterityModifier: null,
      tiedDexterity: {},
    });

    expect(service.characters()).toEqual([]);
    expect(service.addSavedPlayer('Ada')).toBeNull();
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

  it('updates status, monster damage, and healing immutably through persisted state changes', () => {
    const monster = new Character('Monster', 10, false, null, 1);
    const other = new Character('Other', 8, true);
    service.setCharacters([monster, other]);

    let previousCharacters = service.characters();
    const currentMonster = service.characters()[0];
    service.updateStatus(currentMonster, 'Vergiftet');
    expect(service.characters()).not.toBe(previousCharacters);
    expect(service.characters()[0]).not.toBe(currentMonster);
    expect(service.characters()[1]).toBe(other);
    expect(currentMonster.status).toBe('');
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

  it('adds demo entries without overwriting existing names and is repeatable', () => {
    const first = service.createDemoData('library');
    expect(first).toMatchObject({
      ok: true,
      addedMonsters: 3,
      addedPlayers: 3,
      reason: null,
    });

    const state = storage.loadLibraryPreparationState()!;
    state.monsters.find((monster) =>
      monster.name.includes('Goblin'),
    )!.maxHitPoint = 22;
    expect(storage.saveLibraryPreparationState(state)).toBe(true);

    const repeated = service.createDemoData('library');

    expect(repeated).toMatchObject({
      ok: true,
      addedMonsters: 0,
      addedPlayers: 0,
      reason: null,
    });
    expect(
      storage
        .loadLibraryPreparationState()!
        .monsters.find((monster) => monster.name.includes('Goblin'))
        ?.maxHitPoint,
    ).toBe(22);
    expect(service.characters()).toEqual([]);
  });

  it('leaves a saved preparation unchanged when creating only library demos', () => {
    service.addCharacter(new Character('Existing preparation', null, true));
    const preparationBefore =
      storage.loadLibraryPreparationState()!.preparation;

    const result = service.createDemoData('library');

    expect(result.ok).toBe(true);
    expect(service.characters().map((character) => character.name)).toEqual([
      'Existing preparation',
    ]);
    expect(
      storage
        .loadLibraryPreparationState()!
        .preparation.map((character) => character.name),
    ).toEqual(preparationBefore.map((character) => character.name));
  });

  it('uses existing demo values and does not restore a deceased demo player', () => {
    const state = storage.loadLibraryPreparationState()!;
    state.monsters.push({ name: '🧪 Ork', maxHitPoint: 22 });
    state.players.push(
      { name: '🧪 Mira', isAlive: true },
      { name: '🧪 Taro', isAlive: false },
    );
    state.deceasedPlayerNames.push('🧪 taro');
    expect(storage.saveLibraryPreparationState(state)).toBe(true);

    const result = service.createDemoData('preparation');
    const goblin = service
      .characters()
      .find((character) => character.name.toLowerCase().includes('goblin'));

    expect(result).toMatchObject({
      ok: true,
      addedMonsters: 2,
      addedPlayers: 1,
    });
    expect(goblin?.maxHitPoint).toBe(7);
    expect(
      storage
        .loadLibraryPreparationState()!
        .monsters.find((monster) => monster.name.includes('Ork'))?.maxHitPoint,
    ).toBe(22);
    expect(
      service.characters().some((character) => character.name.includes('Taro')),
    ).toBe(false);
    expect(
      storage
        .loadLibraryPreparationState()!
        .players.find((player) => player.name.includes('Taro'))?.isAlive,
    ).toBe(false);
  });

  it('recognizes demo-name conflicts regardless of case and surrounding spaces', () => {
    const state = storage.loadLibraryPreparationState()!;
    state.monsters.push({ name: '🧪 GOBLIN', maxHitPoint: 22 });
    expect(storage.saveLibraryPreparationState(state)).toBe(true);

    const result = service.createDemoData('library');

    expect(result).toMatchObject({ ok: true, addedMonsters: 2 });
    expect(
      storage
        .loadLibraryPreparationState()!
        .monsters.filter((monster) =>
          monster.name.toLowerCase().includes('goblin'),
        ),
    ).toHaveLength(1);
    expect(
      storage
        .loadLibraryPreparationState()!
        .monsters.find((monster) => monster.name.includes('GOBLIN'))
        ?.maxHitPoint,
    ).toBe(22);
  });

  it('requires an empty preparation and keeps existing participants unchanged', () => {
    const existing = new Character('Existing', null, true);
    service.addCharacter(existing);
    const before = localStorage.getItem('pnp-combat-library-preparation');

    const result = service.createDemoData('preparation');

    expect(result).toMatchObject({
      ok: false,
      addedMonsters: 0,
      addedPlayers: 0,
      reason: 'preparation-not-empty',
    });
    expect(localStorage.getItem('pnp-combat-library-preparation')).toBe(before);
    expect(service.characters().map((character) => character.name)).toEqual([
      'Existing',
    ]);
  });

  it('does not replace participants that have not yet been persisted', () => {
    const existing = new Character('Unsaved participant', null, true);
    service.setCharacters([existing]);

    const result = service.createDemoData('combat');

    expect(result.reason).toBe('preparation-not-empty');
    expect(service.characters()).toEqual([existing]);
    expect(combat.isOnCombat()).toBe(false);
  });

  it('creates a running demo combat with varied states and saved initiative', () => {
    const result = service.createDemoData('combat');
    const participants = service.characters();
    const player = participants.find((character) =>
      character.name.includes('Taro'),
    );
    const fledPlayer = participants.find((character) =>
      character.name.includes('Nera'),
    );
    const damagedMonster = participants.find((character) =>
      character.name.includes('Goblin'),
    );
    const defeatedMonster = participants.find((character) =>
      character.name.includes('Schleim'),
    );

    expect(result.ok).toBe(true);
    expect(combat.isOnCombat()).toBe(true);
    expect(combat.turnState()).toEqual({
      round: 1,
      activeId: participants.find((character) =>
        character.name.includes('Mira'),
      )?.id,
    });
    expect(player?.playerState).toBe('dying');
    expect(fledPlayer).toMatchObject({ playerState: 'stable', isFled: true });
    expect(damagedMonster).toMatchObject({
      currentHitPoint: 4,
      status: 'Leicht verletzt',
    });
    expect(defeatedMonster?.isDead).toBe(true);
    expect(
      storage
        .loadCurrentCharacters(true)
        .map((character) => character.initiative),
    ).toEqual(participants.map((character) => character.initiative));

    const restoredStorage = new CharacterStorageService(browserStorage);
    const restoredCombat = new CombatService(browserStorage);
    const restored = new CharacterService(
      restoredStorage,
      new CharacterLibraryService(restoredStorage),
      restoredCombat,
    );
    expect(restoredCombat.isOnCombat()).toBe(true);
    expect(restoredCombat.turnState().activeId).toBe(
      combat.turnState().activeId,
    );
    expect(restored.characters().map((character) => character.name)).toEqual(
      participants.map((character) => character.name),
    );
  });

  it('does not create demo data during combat or library editing', () => {
    combat.startCombat([new Character('Active', null, true)]);
    expect(service.createDemoData('library').reason).toBe('combat-active');
    expect(storage.loadLibraryPreparationState()!.monsters).toEqual([]);

    combat.finishCombat();
    libraryEditing.setEditing(true);
    expect(service.createDemoData('library').reason).toBe('library-editing');
    expect(storage.loadLibraryPreparationState()!.monsters).toEqual([]);
  });

  it('protects concurrent library changes with the shared-state snapshot', () => {
    const save = storage.saveLibraryPreparationState.bind(storage);
    vi.spyOn(storage, 'saveLibraryPreparationState').mockImplementation(
      (nextState, expectedSnapshot) => {
        const raw = JSON.parse(
          localStorage.getItem('pnp-combat-library-preparation')!,
        ) as { players: Array<{ name: string; isAlive: boolean }> };
        raw.players.push({ name: 'Other tab', isAlive: true });
        localStorage.setItem(
          'pnp-combat-library-preparation',
          JSON.stringify(raw),
        );
        return save(nextState, expectedSnapshot);
      },
    );

    const result = service.createDemoData('library');

    expect(result.reason).toBe('stale-state');
    expect(
      JSON.parse(localStorage.getItem('pnp-combat-library-preparation')!)
        .players,
    ).toEqual([{ name: 'Other tab', isAlive: true }]);
    expect(service.savedMonsters()).toEqual([]);
  });

  it('reports a combat start storage failure without claiming the fight started', () => {
    vi.spyOn(storage, 'saveCombatSession').mockReturnValue(false);

    const result = service.createDemoData('combat');

    expect(result).toMatchObject({ ok: false, reason: 'combat-start-failed' });
    expect(combat.isOnCombat()).toBe(false);
    expect(service.characters().length).toBeGreaterThan(0);
    expect(storage.loadLibraryPreparationState()!.monsters).toHaveLength(3);
    expect(service.persistenceError()).not.toBeNull();
  });

  it('keeps the existing library unchanged when saving demo data fails', () => {
    const before = localStorage.getItem('pnp-combat-library-preparation');
    vi.spyOn(storage, 'saveLibraryPreparationState').mockReturnValue(false);

    const result = service.createDemoData('library');

    expect(result).toMatchObject({ ok: false, reason: 'storage-error' });
    expect(localStorage.getItem('pnp-combat-library-preparation')).toBe(before);
    expect(service.savedMonsters()).toEqual([]);
    expect(service.savedPlayers()).toEqual([]);
  });
});
