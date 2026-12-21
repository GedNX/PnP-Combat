import { Character } from '../model/character.model';
import { BrowserStorageService } from './browser-storage.service';
import { CombatService } from './combat.service';

describe('CombatService', () => {
  let service: CombatService;
  let storage: BrowserStorageService;

  beforeEach(() => {
    localStorage.clear();
    storage = new BrowserStorageService();
    service = new CombatService(storage);
  });

  afterEach(() => vi.restoreAllMocks());

  it('starts on the first eligible participant and advances rounds while skipping defeated monsters', () => {
    const defeatedFirst = new Character('Defeated First', 0, false, null, 1);
    const player = new Character('Player', null, true);
    const defeatedLater = new Character('Defeated Later', 0, false, null, 2);
    const monster = new Character('Monster', 8, false, null, 3);
    player.setCurrentHitPoint(0);
    const characters = [defeatedFirst, player, defeatedLater, monster];

    service.startCombat(characters);

    expect(service.turnState()).toEqual({ round: 1, activeId: player.id });

    service.nextTurn(characters);
    expect(service.turnState()).toEqual({ round: 1, activeId: monster.id });

    service.nextTurn(characters);
    expect(service.turnState()).toEqual({ round: 2, activeId: player.id });
  });

  it('does not report combat started when the turn state cannot be saved', () => {
    const player = new Character('Player', null, true);
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(
      function (key, value) {
        if (key === 'pnp-combat-turn')
          throw new DOMException('Full', 'QuotaExceededError');
        setItem.call(localStorage, key, value);
      },
    );

    expect(service.startCombat([player])).toBe(false);
    expect(service.isOnCombat()).toBe(false);
    expect(service.hasWriteError()).toBe(true);
    expect(localStorage.getItem('pnp-combat-active')).toBeNull();
    expect(localStorage.getItem('pnp-combat-turn')).toBeNull();
  });

  it('restores the previous turn state when the active flag cannot be saved', () => {
    const player = new Character('Player', null, true);
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(
      function (key, value) {
        if (key === 'pnp-combat-active')
          throw new DOMException('Full', 'QuotaExceededError');
        setItem.call(localStorage, key, value);
      },
    );

    expect(service.startCombat([player])).toBe(false);
    expect(service.isOnCombat()).toBe(false);
    expect(service.turnState()).toEqual({ round: 1, activeId: null });
    expect(service.hasWriteError()).toBe(true);
    expect(localStorage.getItem('pnp-combat-active')).toBeNull();
    expect(localStorage.getItem('pnp-combat-turn')).toBeNull();
  });

  it('updates combat and turn signals and resets them when combat ends', () => {
    const player = new Character('Player', null, true);
    service.startCombat([player]);

    expect(service.isOnCombat()).toBe(true);
    expect(service.turnState()).toEqual({ round: 1, activeId: player.id });

    service.nextTurn([player]);
    expect(service.turnState()).toEqual({ round: 2, activeId: player.id });

    service.finishCombat();
    expect(service.isOnCombat()).toBe(false);
    expect(service.turnState()).toEqual({ round: 1, activeId: null });
  });

  it('keeps the previous turn when saving fails and advances after a retry', () => {
    const player = new Character('Player', null, true);
    service.startCombat([player]);
    const storedTurn = localStorage.getItem('pnp-combat-turn');
    const setItem = Storage.prototype.setItem;
    const setItemSpy = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(function (key, value) {
        if (key === 'pnp-combat-turn')
          throw new DOMException('Full', 'QuotaExceededError');
        setItem.call(localStorage, key, value);
      });

    service.nextTurn([player]);

    expect(service.turnState()).toEqual({ round: 1, activeId: player.id });
    expect(localStorage.getItem('pnp-combat-turn')).toBe(storedTurn);
    expect(service.hasWriteError()).toBe(true);

    setItemSpy.mockRestore();
    service.nextTurn([player]);

    expect(service.turnState()).toEqual({ round: 2, activeId: player.id });
    expect(JSON.parse(localStorage.getItem('pnp-combat-turn')!)).toEqual({
      round: 2,
      activeId: player.id,
    });
    expect(service.hasWriteError()).toBe(false);
  });

  it('does not report combat finished when persisting the inactive state fails', () => {
    const player = new Character('Player', null, true);
    service.startCombat([player]);
    const activeId = service.turnState().activeId;
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(
      function (key, value) {
        if (key === 'pnp-combat-active')
          throw new DOMException('Full', 'QuotaExceededError');
        setItem.call(localStorage, key, value);
      },
    );

    expect(service.finishCombat()).toBe(false);

    expect(service.isOnCombat()).toBe(true);
    expect(service.turnState().activeId).toBe(activeId);
    expect(service.hasWriteError()).toBe(true);
  });

  it('restores active storage when removing the turn snapshot fails', () => {
    const player = new Character('Player', null, true);
    service.startCombat([player]);
    const removeItem = Storage.prototype.removeItem;
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(
      function (key) {
        if (key === 'pnp-combat-turn')
          throw new DOMException('Blocked', 'SecurityError');
        removeItem.call(localStorage, key);
      },
    );

    expect(service.finishCombat()).toBe(false);

    expect(service.isOnCombat()).toBe(true);
    expect(service.turnState()).toEqual({ round: 1, activeId: player.id });
    expect(localStorage.getItem('pnp-combat-active')).toBe('true');
    expect(localStorage.getItem('pnp-combat-turn')).not.toBeNull();
    expect(service.hasWriteError()).toBe(true);
  });

  it('reloads valid external state and rejects invalid stored values', () => {
    localStorage.setItem('pnp-combat-active', 'true');
    localStorage.setItem(
      'pnp-combat-turn',
      JSON.stringify({ round: 5, activeKey: 'player:aria' }),
    );

    service.reload();

    expect(service.isOnCombat()).toBe(true);
    expect(service.turnState()).toEqual({ round: 5, activeId: 'player:aria' });

    localStorage.setItem('pnp-combat-active', 'yes');
    localStorage.setItem(
      'pnp-combat-turn',
      JSON.stringify({ round: 0, activeKey: 10 }),
    );
    service.reload();

    expect(service.isOnCombat()).toBe(false);
    expect(service.turnState()).toEqual({ round: 1, activeId: null });
  });

  it('advances from the displayed fallback participant when the active key is invalid', () => {
    const player = new Character('Player', null, true);
    const monster = new Character('Monster', 8, false, null, 1);
    service.startCombat([player, monster]);
    localStorage.setItem(
      'pnp-combat-turn',
      JSON.stringify({ round: 4, activeId: 'missing-id' }),
    );
    service.reload();

    service.nextTurn([player, monster]);

    expect(service.turnState()).toEqual({ round: 4, activeId: monster.id });
  });

  it('advances from the displayed fallback participant when eligible reinforcements arrive', () => {
    const defeated = new Character('Defeated', 0, false, null, 1);
    const first = new Character('First reinforcement', 5, false, null, 2);
    const second = new Character('Second reinforcement', 5, false, null, 3);
    const participants = [defeated, first, second];
    service.startCombat([defeated]);

    service.nextTurn(participants);

    expect(service.turnState()).toEqual({ round: 1, activeId: second.id });
  });

  it('leaves turn state unchanged when no participant can take a turn', () => {
    const defeated = new Character('Defeated', 0, false, null, 1);
    service.startCombat([defeated]);

    service.nextTurn([defeated]);

    expect(service.turnState()).toEqual({ round: 1, activeId: null });
  });

  it('restores turn state from local storage', () => {
    const player = new Character('Player', null, true);
    service.startCombat([player]);

    expect(new CombatService(storage).turnState()).toEqual({
      round: 1,
      activeId: player.id,
    });
  });

  it('removes turn state and ends combat', () => {
    const player = new Character('Player', null, true);
    service.startCombat([player]);

    service.finishCombat();

    expect(service.isOnCombat()).toBe(false);
    expect(localStorage.getItem('pnp-combat-turn')).toBeNull();
    expect(service.turnState()).toEqual({ round: 1, activeId: null });
  });
});
