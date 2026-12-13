import { Character } from '../model/character.model';
import { CharacterStorageService } from './character-storage.service';

describe('CharacterStorageService', () => {
  let service: CharacterStorageService;

  const store = (key: string, value: unknown): void => {
    localStorage.setItem(key, JSON.stringify(value));
  };

  beforeEach(() => {
    localStorage.clear();
    service = new CharacterStorageService();
  });

  it('round-trips monster and player templates', () => {
    const monsters = [{ name: 'Ogre', maxHitPoint: 30 }];
    const players = [{ name: 'Ada', maxHitPoint: null }, { name: 'Borin', maxHitPoint: 18 }];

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

    expect(service.loadMonsters()).toEqual([{ name: 'Goblin', maxHitPoint: 7 }]);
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
    expect(service.loadCurrentCharacters()).toEqual([]);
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
      { name: 'Ada', maxHitPoint: null, isPlayer: true, monsterNumber: 99 },
    ]);

    const characters = service.loadCurrentCharacters();

    expect(characters.length).toBe(2);
    expect(characters[0]).toEqual(jasmine.objectContaining({
      name: 'Ogre',
      maxHitPoint: 20,
      isPlayer: false,
      monsterNumber: 12,
      dexterityModifier: 2,
      initiative: 15,
      status: 'Ready',
      followsKey: 'player:ada',
      currentHitPoint: 8,
    }));
    expect(characters[1]).toEqual(jasmine.objectContaining({
      name: 'Ada',
      isPlayer: true,
      monsterNumber: null,
      currentHitPoint: null,
    }));
  });

  it('loads the combat session when combat is active', () => {
    localStorage.setItem('pnp-combat-active', 'true');
    store('pnp-combat-preparation', [{ name: 'Prep', maxHitPoint: 10, isPlayer: false }]);
    store('pnp-combat-session', [{ name: 'Session', maxHitPoint: 12, isPlayer: false }]);

    expect(service.loadCurrentCharacters().map((character) => character.name)).toEqual(['Session']);
  });

  it('falls back to preparation when the active combat session is empty or invalid', () => {
    localStorage.setItem('pnp-combat-active', 'true');
    store('pnp-combat-preparation', [{ name: 'Prep', maxHitPoint: 10, isPlayer: false }]);

    store('pnp-combat-session', []);
    expect(service.loadCurrentCharacters().map((character) => character.name)).toEqual(['Prep']);

    store('pnp-combat-session', [{ name: 'Invalid', isPlayer: false }]);
    expect(service.loadCurrentCharacters().map((character) => character.name)).toEqual(['Prep']);
  });

  it('falls back to preparation when the active combat session contains malformed JSON', () => {
    localStorage.setItem('pnp-combat-active', 'true');
    store('pnp-combat-preparation', [{ name: 'Prep', maxHitPoint: 10, isPlayer: false }]);
    localStorage.setItem('pnp-combat-session', '{broken');

    expect(service.loadCurrentCharacters().map((character) => character.name)).toEqual(['Prep']);
  });

  it('uses preparation data even when a combat session exists but combat is inactive', () => {
    store('pnp-combat-preparation', [{ name: 'Prep', maxHitPoint: 10, isPlayer: false }]);
    store('pnp-combat-session', [{ name: 'Session', maxHitPoint: 12, isPlayer: false }]);

    expect(service.loadCurrentCharacters().map((character) => character.name)).toEqual(['Prep']);
  });

  it('rejects the entire character list when any entry is invalid', () => {
    store('pnp-combat-preparation', [
      { name: 'Valid', maxHitPoint: 10, isPlayer: false },
      { name: 'Missing HP', isPlayer: false },
    ]);

    expect(service.loadCurrentCharacters()).toEqual([]);
  });

  it('repairs missing and duplicate monster numbers and clears numbers for players', () => {
    store('pnp-combat-preparation', [
      { name: 'First', maxHitPoint: 10, isPlayer: false, monsterNumber: 2 },
      { name: 'Duplicate', maxHitPoint: 10, isPlayer: false, monsterNumber: 2 },
      { name: 'Missing', maxHitPoint: 10, isPlayer: false },
      { name: 'Invalid', maxHitPoint: 10, isPlayer: false, monsterNumber: -4 },
      { name: 'Ada', maxHitPoint: null, isPlayer: true, monsterNumber: 10 },
    ]);

    expect(service.loadCurrentCharacters().map((character) => character.monsterNumber))
      .toEqual([2, 3, 4, 5, null]);
  });

  it('uses defaults for absent initiative, status, and current hit points', () => {
    store('pnp-combat-preparation', [
      { name: 'Ogre', maxHitPoint: 20, isPlayer: false, dexterityModifier: 1 },
    ]);

    const character = service.loadCurrentCharacters()[0];

    expect(character.initiative).toBe(-1);
    expect(character.status).toBe('');
    expect(character.currentHitPoint).toBe(20);
    expect(character.dexterityModifier).toBe(1);
  });

  it('clears the combat session and reports combat activity', () => {
    service.saveCombatSession([new Character('Ogre', 10, false, null, 1)]);
    localStorage.setItem('pnp-combat-active', 'true');
    expect(service.isCombatActive()).toBeTrue();

    service.clearCombatSession();

    expect(localStorage.getItem('pnp-combat-session')).toBeNull();
    expect(service.isCombatActive()).toBeTrue();
    localStorage.setItem('pnp-combat-active', 'false');
    expect(service.isCombatActive()).toBeFalse();
  });
});