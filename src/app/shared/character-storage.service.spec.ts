import { Character } from '../model/character.model';
import { BrowserStorageService } from './browser-storage.service';
import { CharacterStorageService } from './character-storage.service';

describe('CharacterStorageService', () => {
  let service: CharacterStorageService;

  const store = (key: string, value: unknown): void => {
    localStorage.setItem(key, JSON.stringify(value));
  };

  beforeEach(() => {
    localStorage.clear();
    service = new CharacterStorageService(new BrowserStorageService());
  });

  it('round-trips monster and player templates', () => {
    const monsters = [{ name: 'Ogre', maxHitPoint: 30 }];
    const players = [
      { name: 'Ada', maxHitPoint: null },
      { name: 'Borin', maxHitPoint: 18 },
    ];

    service.saveMonsters(monsters);
    service.savePlayers(players);

    expect(service.loadMonsters()).toEqual(monsters);
    expect(service.loadPlayers()).toEqual(players);
  });

  it('filters invalid saved templates', () => {
    store('pnp-combat-monsters', [
      { name: 'Goblin', maxHitPoint: 7 },
      { name: '', maxHitPoint: 4 },
      { name: 'Missing HP' },
      { name: 'Negative HP', maxHitPoint: -1 },
    ]);
    store('pnp-combat-players', [
      { name: 'Ada', maxHitPoint: null },
      { name: 'Borin', maxHitPoint: 18 },
      { name: ' ', maxHitPoint: 10 },
      { name: 'Missing HP' },
      { name: 'Negative HP', maxHitPoint: -1 },
    ]);

    expect(service.loadMonsters()).toEqual([
      { name: 'Goblin', maxHitPoint: 7 },
    ]);
    expect(service.loadPlayers()).toEqual([
      { name: 'Ada', maxHitPoint: null },
      { name: 'Borin', maxHitPoint: 18 },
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
      jasmine.objectContaining({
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
      jasmine.objectContaining({
        name: 'Ada',
        id: 'ada-id',
        isPlayer: true,
        monsterNumber: null,
        currentHitPoint: null,
      }),
    );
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
    expect(service.hasInvalidCurrentState).toBeFalse();
  });

  it('does not fall back or classify the active session as absent when it is invalid', () => {
    localStorage.setItem('pnp-combat-active', 'true');
    store('pnp-combat-preparation', [
      { name: 'Prep', maxHitPoint: 10, isPlayer: false },
    ]);
    store('pnp-combat-session', [{ name: 'Invalid', isPlayer: false }]);
    const raw = localStorage.getItem('pnp-combat-session');

    expect(service.loadCurrentCharacters(true)).toEqual([]);
    expect(service.hasInvalidCurrentState).toBeTrue();
    expect(localStorage.getItem('pnp-combat-session')).toBe(raw);
  });

  it('preserves malformed active combat data instead of falling back to preparation', () => {
    localStorage.setItem('pnp-combat-active', 'true');
    store('pnp-combat-preparation', [
      { name: 'Prep', maxHitPoint: 10, isPlayer: false },
    ]);
    localStorage.setItem('pnp-combat-session', '{broken');

    expect(service.loadCurrentCharacters(true)).toEqual([]);
    expect(service.hasInvalidCurrentState).toBeTrue();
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
    expect(ids.every((id) => id.trim().length > 0)).toBeTrue();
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
    ).toBeTrue();
    expect(
      second.savePreparation([new Character('Stale edit', 10, false)]),
    ).toBeFalse();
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
