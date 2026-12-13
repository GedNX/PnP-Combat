import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, withHashLocation } from '@angular/router';

import { DeckComponent } from './deck.component';

describe('DeckComponent', () => {
  let component: DeckComponent;
  let fixture: ComponentFixture<DeckComponent>;

  const createComponent = async () => {
    await TestBed.configureTestingModule({
      imports: [DeckComponent],
      providers: [provideRouter([], withHashLocation())],
    }).compileComponents();
    fixture = TestBed.createComponent(DeckComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  const activeId = () =>
    JSON.parse(localStorage.getItem('pnp-combat-turn') ?? 'null')?.activeId;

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
  });
  afterEach(() => {
    localStorage.clear();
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
          { name: 'Aria', maxHitPoint: null, isPlayer: true, initiative: 15, id: 'aria-id' },
          { name: 'Goblin', maxHitPoint: 7, isPlayer: false, initiative: 10, monsterNumber: 1, id: 'goblin-id' },
        ]),
      );
      localStorage.setItem(
        'pnp-combat-turn',
        JSON.stringify({ round: 1, activeId: 'aria-id' }),
      );
      await createComponent();
    });

    it('advances to the next turn when space is pressed', () => {
      const event = pressSpace(document.body);

      expect(event.defaultPrevented).toBeTrue();
      expect(activeId()).toBe('goblin-id');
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

      expect(activeId()).toBe('aria-id');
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

      expect(activeId()).toBe('aria-id');
    });
  });

  it('opens the display route in a popup', async () => {
    await createComponent();
    const open = spyOn(window, 'open');

    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.header-actions .display-window-button:not(.theme-toggle)')
      ?.click();

    expect(open.calls.mostRecent().args[0]).toMatch(/#\/display$/);
    expect(open.calls.mostRecent().args[0]).not.toContain('?display');
  });

  it('allows starting combat when equal-initiative participants are a leader and follower', async () => {
    localStorage.setItem(
      'pnp-combat-preparation',
      JSON.stringify([
        { name: 'Leader', maxHitPoint: null, isPlayer: true, initiative: 12, id: 'leader-id' },
        {
          name: 'Follower',
          maxHitPoint: 8,
          isPlayer: false,
          initiative: 12,
          monsterNumber: 1,
          followsId: 'leader-id',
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
