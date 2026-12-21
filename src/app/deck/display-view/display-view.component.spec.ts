import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Character } from '../../model/character.model';
import { CharacterService } from '../../shared/character.service';
import { DisplayViewComponent } from './display-view.component';

describe('DisplayViewComponent', () => {
  let fixture: ComponentFixture<DisplayViewComponent>;

  const createComponent = async () => {
    await TestBed.configureTestingModule({
      imports: [DisplayViewComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(DisplayViewComponent);
    fixture.detectChanges();
  };

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('shows dying and dead badges', async () => {
    localStorage.setItem('pnp-combat-active', 'true');
    localStorage.setItem(
      'pnp-combat-session',
      JSON.stringify([
        {
          name: 'Aria',
          maxHitPoint: 10,
          currentHitPoint: 0,
          isPlayer: true,
          initiative: 15,
          playerState: 'dying',
        },
        {
          name: 'Borin',
          maxHitPoint: 18,
          currentHitPoint: 0,
          isPlayer: true,
          initiative: 14,
          playerState: 'stable',
        },
        {
          name: 'Cara',
          isPlayer: true,
          initiative: 13,
          playerState: 'normal',
        },
        {
          name: 'Doran',
          isPlayer: true,
          initiative: 12,
          playerState: 'dead',
        },
        {
          name: 'Goblin',
          maxHitPoint: 7,
          currentHitPoint: 0,
          isPlayer: false,
          initiative: 10,
          monsterNumber: 1,
        },
      ]),
    );
    await createComponent();

    const element = fixture.nativeElement as HTMLElement;
    expect(
      element
        .querySelector('.display-character .state-badge.dying')
        ?.getAttribute('aria-label'),
    ).toBe('Sterbend');
    expect(
      element
        .querySelector('.display-character .state-badge.dying')
        ?.getAttribute('title'),
    ).toBe('Sterbend');
    expect(
      element
        .querySelector('.display-character .state-badge.dead')
        ?.getAttribute('aria-label'),
    ).toBe('Tot');
    expect(
      element
        .querySelector('.display-character .state-badge.dead')
        ?.getAttribute('title'),
    ).toBe('Tot');
    expect(
      Array.from(element.querySelectorAll('.player-state-label')).map((label) =>
        label.textContent?.trim(),
      ),
    ).toEqual(['Sterbend', 'Stabilisiert', 'Normal', 'Tot']);
  });

  it('shows only player characters during preparation', async () => {
    localStorage.setItem(
      'pnp-combat-preparation',
      JSON.stringify([
        { name: 'Aria', maxHitPoint: null, isPlayer: true, initiative: -1 },
        {
          name: 'Goblin',
          maxHitPoint: 7,
          isPlayer: false,
          initiative: -1,
          monsterNumber: 1,
        },
      ]),
    );
    await createComponent();

    const characters = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.display-character',
    );
    expect(characters.length).toBe(1);
    expect(characters[0].textContent).toContain('Aria');
  });

  it('reloads roster and combat state after an external storage event', async () => {
    const initialSession = JSON.stringify([
      {
        id: 'aria-id',
        name: 'Aria',
        maxHitPoint: null,
        currentHitPoint: null,
        isPlayer: true,
        initiative: 15,
      },
    ]);
    localStorage.setItem('pnp-combat-active', 'true');
    localStorage.setItem(
      'pnp-combat-turn',
      JSON.stringify({ round: 1, activeId: 'aria-id' }),
    );
    localStorage.setItem('pnp-combat-session', initialSession);
    await createComponent();

    const updatedSession = JSON.stringify([
      {
        id: 'borin-id',
        name: 'Borin',
        maxHitPoint: null,
        currentHitPoint: null,
        isPlayer: true,
        initiative: 14,
      },
      {
        id: 'goblin-id',
        name: 'Goblin',
        maxHitPoint: 7,
        currentHitPoint: 7,
        isPlayer: false,
        initiative: 10,
        monsterNumber: 1,
      },
    ]);
    localStorage.setItem('pnp-combat-session', updatedSession);
    localStorage.setItem(
      'pnp-combat-turn',
      JSON.stringify({ round: 2, activeId: 'goblin-id' }),
    );
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'pnp-combat-session',
        oldValue: initialSession,
        newValue: updatedSession,
      }),
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h1')?.textContent).toContain(
      'Initiativereihenfolge',
    );
    expect(element.querySelector('.display-round')?.textContent).toContain(
      'Runde 2',
    );
    expect(element.textContent).toContain('Borin');
    expect(element.textContent).toContain('Goblin');
    expect(
      element.querySelector('.display-character.active .character-name')
        ?.textContent,
    ).toContain('Goblin');
  });

  it('shows fled participants and a paused combat status', async () => {
    localStorage.setItem('pnp-combat-active', 'true');
    await createComponent();
    const participant = new Character('Aria', null, true);
    participant.isFled = true;
    TestBed.inject(CharacterService).setCharacters([participant]);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.status')?.textContent?.trim()).toBe(
      'KAMPF PAUSIERT',
    );
    expect(
      element.querySelector('.display-character .fled-state-label')
        ?.textContent,
    ).toContain('Geflüchtet');
  });
});
