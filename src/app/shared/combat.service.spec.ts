import { Character } from '../model/character.model';
import { CombatService } from './combat.service';

describe('CombatService', () => {
  let service: CombatService;

  beforeEach(() => {
    localStorage.clear();
    service = new CombatService();
  });

  it('starts on the first eligible participant and advances rounds while skipping defeated monsters', () => {
    const defeatedFirst = new Character('Defeated First', 0, false, null, 1);
    const player = new Character('Player', null, true);
    const defeatedLater = new Character('Defeated Later', 0, false, null, 2);
    const monster = new Character('Monster', 8, false, null, 3);
    player.hitPoint = 0;
    const characters = [defeatedFirst, player, defeatedLater, monster];

    service.startCombat(characters);

    expect(service.turnState()).toEqual({ round: 1, activeKey: player.key });

    service.nextTurn(characters);
    expect(service.turnState()).toEqual({ round: 1, activeKey: monster.key });

    service.nextTurn(characters);
    expect(service.turnState()).toEqual({ round: 2, activeKey: player.key });
  });

  it('falls back to the first eligible participant when the active key is invalid', () => {
    const player = new Character('Player', null, true);
    const monster = new Character('Monster', 8, false, null, 1);
    service.startCombat([player, monster]);
    localStorage.setItem(
      'pnp-combat-turn',
      JSON.stringify({ round: 4, activeKey: 'monster:99' }),
    );

    service.nextTurn([player, monster]);

    expect(service.turnState()).toEqual({ round: 4, activeKey: player.key });
  });

  it('leaves turn state unchanged when no participant can take a turn', () => {
    const defeated = new Character('Defeated', 0, false, null, 1);
    service.startCombat([defeated]);

    service.nextTurn([defeated]);

    expect(service.turnState()).toEqual({ round: 1, activeKey: null });
  });

  it('restores turn state from local storage', () => {
    const player = new Character('Player', null, true);
    service.startCombat([player]);

    expect(new CombatService().turnState()).toEqual({
      round: 1,
      activeKey: player.key,
    });
  });

  it('removes turn state and ends combat', () => {
    const player = new Character('Player', null, true);
    service.startCombat([player]);

    service.finishCombat();

    expect(service.isOnCombat()).toBeFalse();
    expect(localStorage.getItem('pnp-combat-turn')).toBeNull();
    expect(service.turnState()).toEqual({ round: 1, activeKey: null });
  });
});