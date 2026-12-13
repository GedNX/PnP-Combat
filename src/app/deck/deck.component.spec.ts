import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DeckComponent } from './deck.component';
import { CharacterService } from '../shared/character.service';
import { CombatService } from '../shared/combat.service';

describe('DeckComponent', () => {
  let component: DeckComponent;
  let fixture: ComponentFixture<DeckComponent>;

  const createComponent = async () => {
    await TestBed.configureTestingModule({
      imports: [DeckComponent],
      providers: [CharacterService, CombatService],
    }).compileComponents();
    fixture = TestBed.createComponent(DeckComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  const activeKey = () =>
    JSON.parse(localStorage.getItem('pnp-combat-turn') ?? 'null')?.activeKey;

  const pressSpace = (target: EventTarget) => {
    const event = new KeyboardEvent('keydown', {
      key: ' ',
      code: 'Space',
      bubbles: true,
      cancelable: true,
    });
    target.dispatchEvent(event);
    return event;
  };

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('should create', async () => {
    await createComponent();
    expect(component).toBeTruthy();
  });

  describe('in combat', () => {
    beforeEach(async () => {
      localStorage.setItem('pnp-combat-active', 'true');
      localStorage.setItem(
        'pnp-combat-session',
        JSON.stringify([
          { name: 'Aria', maxHitPoint: null, isPlayer: true, initiative: 15 },
          { name: 'Goblin', maxHitPoint: 7, isPlayer: false, initiative: 10, monsterNumber: 1 },
        ]),
      );
      localStorage.setItem(
        'pnp-combat-turn',
        JSON.stringify({ round: 1, activeKey: 'player:aria' }),
      );
      await createComponent();
    });

    it('advances to the next turn when space is pressed', () => {
      const event = pressSpace(document.body);

      expect(event.defaultPrevented).toBeTrue();
      expect(activeKey()).toBe('monster:1');
    });

    it('ignores space while typing in a field or on a focused button', () => {
      const input = document.createElement('input');
      const button = document.createElement('button');
      document.body.append(input, button);

      pressSpace(input);
      pressSpace(button);

      expect(activeKey()).toBe('player:aria');
      input.remove();
      button.remove();
    });

    it('ignores space with modifier keys or repeated key presses', () => {
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: ' ', code: 'Space', shiftKey: true, bubbles: true }),
      );
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: ' ', code: 'Space', repeat: true, bubbles: true }),
      );

      expect(activeKey()).toBe('player:aria');
    });
  });

  it('ignores space outside of combat', async () => {
    await createComponent();

    pressSpace(document.body);

    expect(localStorage.getItem('pnp-combat-turn')).toBeNull();
  });
});
