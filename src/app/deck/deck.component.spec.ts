import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DeckComponent } from './deck.component';

describe('DeckComponent', () => {
  let component: DeckComponent;
  let fixture: ComponentFixture<DeckComponent>;
  let originalSearch: string;

  const createComponent = async () => {
    await TestBed.configureTestingModule({
      imports: [DeckComponent],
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

  beforeEach(() => {
    localStorage.clear();
    originalSearch = window.location.search;
  });
  afterEach(() => {
    localStorage.clear();
    window.history.replaceState({}, '', `${window.location.pathname}${originalSearch}`);
  });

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

    it('reactively updates the round and active card after turn changes', () => {
      pressSpace(document.body);
      fixture.detectChanges();

      let activeCard = (fixture.nativeElement as HTMLElement).querySelector('.participant-card.active-turn h3');
      expect(activeCard?.textContent).toContain('Goblin');
      expect((fixture.nativeElement as HTMLElement).querySelector('.round-counter')?.textContent).toContain('Runde 1');

      pressSpace(document.body);
      fixture.detectChanges();

      activeCard = (fixture.nativeElement as HTMLElement).querySelector('.participant-card.active-turn h3');
      expect(activeCard?.textContent).toContain('Aria');
      expect((fixture.nativeElement as HTMLElement).querySelector('.round-counter')?.textContent).toContain('Runde 2');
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

  it('shows dying and dead badges in display mode', async () => {
    localStorage.setItem('pnp-combat-active', 'true');
    localStorage.setItem(
      'pnp-combat-session',
      JSON.stringify([
        { name: 'Aria', maxHitPoint: 10, currentHitPoint: 0, isPlayer: true, initiative: 15 },
        { name: 'Goblin', maxHitPoint: 7, currentHitPoint: 0, isPlayer: false, initiative: 10, monsterNumber: 1 },
      ]),
    );
    window.history.replaceState({}, '', `${window.location.pathname}?display`);
    await createComponent();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.display-character .state-badge.dying')?.getAttribute('aria-label')).toBe('Sterbend');
    expect(element.querySelector('.display-character .state-badge.dying')?.getAttribute('title')).toBe('Sterbend');
    expect(element.querySelector('.display-character .state-badge.dead')?.getAttribute('aria-label')).toBe('Tot');
    expect(element.querySelector('.display-character .state-badge.dead')?.getAttribute('title')).toBe('Tot');
  });

  it('allows starting combat when equal-initiative participants are a leader and follower', async () => {
    localStorage.setItem(
      'pnp-combat-preparation',
      JSON.stringify([
        { name: 'Leader', maxHitPoint: null, isPlayer: true, initiative: 12 },
        {
          name: 'Follower',
          maxHitPoint: 8,
          isPlayer: false,
          initiative: 12,
          monsterNumber: 1,
          followsKey: 'player:leader',
        },
      ]),
    );
    await createComponent();

    expect((fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.btn-start')?.disabled).toBeFalse();
  });

  it('requires dexterity modifiers for equal-initiative independent participants', async () => {
    localStorage.setItem(
      'pnp-combat-preparation',
      JSON.stringify([
        { name: 'First', maxHitPoint: null, isPlayer: true, initiative: 12 },
        { name: 'Second', maxHitPoint: null, isPlayer: true, initiative: 12 },
      ]),
    );
    await createComponent();

    expect((fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.btn-start')?.disabled).toBeTrue();
  });

  it('ignores space outside of combat', async () => {
    await createComponent();

    pressSpace(document.body);

    expect(localStorage.getItem('pnp-combat-turn')).toBeNull();
  });
});
