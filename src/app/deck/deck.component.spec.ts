import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, withHashLocation } from '@angular/router';

import { DeckComponent } from './deck.component';
import { CharacterService } from '../shared/character.service';
import { CombatService } from '../shared/combat.service';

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
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('should create', async () => {
    await createComponent();
    expect(component).toBeTruthy();
  });

  it('opens and closes the encounter-template manager', async () => {
    await createComponent();

    const element = fixture.nativeElement as HTMLElement;
    const templatesButton = element.querySelector<HTMLButtonElement>(
      '.participant-library-actions [aria-label="Kampfvorlagen verwalten"]',
    );
    expect(templatesButton?.disabled).toBe(false);
    expect(
      templatesButton?.querySelector('svg')?.getAttribute('aria-hidden'),
    ).toBe('true');
    templatesButton?.click();
    fixture.detectChanges();
    expect(
      element.querySelector('app-encounter-templates dialog'),
    ).not.toBeNull();

    const closeButton = Array.from(
      element.querySelectorAll<HTMLButtonElement>(
        'app-encounter-templates button',
      ),
    ).find((button) => button.getAttribute('aria-label') === 'Schliessen');
    expect(closeButton?.closest('header')).not.toBeNull();
    expect(
      closeButton?.querySelector('svg[aria-hidden="true"]'),
    ).not.toBeNull();
    closeButton?.click();
    fixture.detectChanges();
    expect(element.querySelector('app-encounter-templates')).toBeNull();
  });

  it('keeps the encounter-template manager unavailable during combat', async () => {
    localStorage.setItem('pnp-combat-active', 'true');
    await createComponent();

    const element = fixture.nativeElement as HTMLElement;
    element.querySelector<HTMLButtonElement>('.add-panel-toggle')?.click();
    fixture.detectChanges();
    const templatesButton = element.querySelector<HTMLButtonElement>(
      '.participant-library-actions [aria-label="Kampfvorlagen verwalten"]',
    );

    expect(templatesButton?.disabled).toBe(true);
    templatesButton?.click();
    fixture.detectChanges();
    expect(element.querySelector('app-encounter-templates')).toBeNull();
  });

  it('closes the combat participant form from its top-right icon', async () => {
    localStorage.setItem('pnp-combat-active', 'true');
    await createComponent();

    const element = fixture.nativeElement as HTMLElement;
    const openButton =
      element.querySelector<HTMLButtonElement>('.add-panel-toggle');
    openButton?.click();
    fixture.detectChanges();

    const panel = element.querySelector('#combat-add-panel');
    const closeButton = panel?.querySelector<HTMLButtonElement>('.setup-close');
    expect(closeButton?.getAttribute('aria-label')).toBe(
      'Teilnehmerformular schliessen',
    );
    expect(closeButton?.closest('header')).not.toBeNull();
    expect(
      closeButton?.querySelector('svg[aria-hidden="true"]'),
    ).not.toBeNull();
    expect(element.querySelector('.add-panel-toggle')).toBeNull();

    closeButton?.click();
    fixture.detectChanges();
    expect(element.querySelector('#combat-add-panel')).toBeNull();
    expect(element.querySelector('.add-panel-toggle')).not.toBeNull();
  });

  it('shows icon dismiss actions in the top-right of combat notices', async () => {
    await createComponent();
    const characterService = TestBed.inject(CharacterService);
    characterService.allMonstersDeadNotice.set(true);
    characterService.automaticCombatEndNotice.set({
      name: 'Goblin',
      reason: 'Es gibt keine zugfähige Figur mehr.',
      removedParticipantCount: 1,
      allMonstersDead: false,
    });
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const allDeadClose = element.querySelector<HTMLButtonElement>(
      '.all-monsters-dead-notice .combat-notice-dismiss',
    );
    const combatEndClose = element.querySelector<HTMLButtonElement>(
      '.combat-end-notice:not(.all-monsters-dead-notice) .combat-notice-dismiss',
    );
    expect(allDeadClose?.getAttribute('aria-label')).toBe(
      'Meldung über tote Monster schliessen',
    );
    expect(combatEndClose?.getAttribute('aria-label')).toBe(
      'Kampfendmeldung schliessen',
    );
    for (const closeButton of [allDeadClose, combatEndClose]) {
      expect(closeButton?.classList).toContain('btn-icon');
      expect(
        closeButton?.querySelector('svg[aria-hidden="true"]'),
      ).not.toBeNull();
      expect(closeButton?.textContent?.trim()).toBe('');
    }

    allDeadClose?.click();
    combatEndClose?.click();
    fixture.detectChanges();
    expect(characterService.allMonstersDeadNotice()).toBe(false);
    expect(characterService.automaticCombatEndNotice()).toBeNull();
  });

  it('uses the shared secondary button style for the display window action', async () => {
    await createComponent();

    const element = fixture.nativeElement as HTMLElement;
    const displayButton = element.querySelector<HTMLButtonElement>(
      '.hero .display-window-button:not(.theme-toggle)',
    );

    expect(displayButton?.classList).toContain('btn');
    expect(displayButton?.classList).toContain('btn-secondary');
    expect(
      displayButton?.querySelector('svg')?.getAttribute('aria-hidden'),
    ).toBe('true');
  });

  it('prevents combat start while the library editor is open', async () => {
    localStorage.setItem(
      'pnp-combat-preparation',
      JSON.stringify([
        {
          name: 'Aria',
          maxHitPoint: null,
          isPlayer: true,
          initiative: 15,
          id: 'aria-id',
        },
      ]),
    );
    await createComponent();

    const element = fixture.nativeElement as HTMLElement;
    const openEditor = element.querySelector<HTMLButtonElement>(
      '.library-picker-actions [aria-label="Bibliothek bearbeiten"]',
    );
    expect(openEditor).toBeTruthy();
    expect(openEditor?.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    openEditor!.click();
    fixture.detectChanges();
    expect(element.querySelector('.library-editor-dialog')).not.toBeNull();

    const startButton = element.querySelector(
      '.btn-start',
    ) as HTMLButtonElement;
    expect(startButton.disabled).toBe(true);
    expect(TestBed.inject(CharacterService).beginCombat()).toBe(false);
    expect(
      TestBed.inject(CombatService).startCombat(
        TestBed.inject(CharacterService).characters(),
      ),
    ).toBe(false);
    expect(localStorage.getItem('pnp-combat-active')).not.toBe('true');
  });

  it('keeps the library editor unavailable during combat', async () => {
    localStorage.setItem('pnp-combat-active', 'true');
    await createComponent();

    const element = fixture.nativeElement as HTMLElement;
    element.querySelector<HTMLButtonElement>('.add-panel-toggle')?.click();
    fixture.detectChanges();
    const editButton = element.querySelector<HTMLButtonElement>(
      '.library-picker-actions [aria-label="Bibliothek bearbeiten"]',
    );

    expect(editButton?.disabled).toBe(true);
    editButton?.click();
    fixture.detectChanges();
    expect(element.querySelector('.library-editor-dialog')).toBeNull();
  });

  it('offers an automatic combat-end retry after a storage failure', async () => {
    localStorage.setItem('pnp-combat-active', 'true');
    localStorage.setItem(
      'pnp-combat-session',
      JSON.stringify([
        {
          name: 'Aria',
          maxHitPoint: null,
          isPlayer: true,
          playerState: 'dead',
          initiative: 15,
          id: 'aria-id',
        },
      ]),
    );
    localStorage.setItem(
      'pnp-combat-library',
      JSON.stringify({
        monsters: [],
        players: [{ name: 'Aria', isAlive: false }],
        legacyPlayersMigrated: true,
        legacyStoragesMigrated: true,
      }),
    );
    localStorage.setItem(
      'pnp-combat-turn',
      JSON.stringify({ round: 1, activeId: 'aria-id' }),
    );
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(
      function (key, value) {
        if (key === 'pnp-combat-library-preparation')
          throw new DOMException('Full', 'QuotaExceededError');
        setItem.call(localStorage, key, value);
      },
    );

    await createComponent();

    const retry = (fixture.nativeElement as HTMLElement).querySelector(
      '.combat-end-retry button',
    ) as HTMLButtonElement;
    expect(retry).not.toBeNull();
    expect(retry.textContent).toContain('Erneut versuchen');

    vi.restoreAllMocks();
    retry.click();
    fixture.detectChanges();

    expect(localStorage.getItem('pnp-combat-active')).toBe('false');
    expect(localStorage.getItem('pnp-combat-session')).toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.combat-end-notice')
        ?.textContent,
    ).toContain('Aria');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.victory-notice'),
    ).toBeNull();
  });

  describe('in combat', () => {
    beforeEach(async () => {
      localStorage.setItem('pnp-combat-active', 'true');
      localStorage.setItem(
        'pnp-combat-session',
        JSON.stringify([
          {
            name: 'Aria',
            maxHitPoint: null,
            isPlayer: true,
            initiative: 15,
            id: 'aria-id',
          },
          {
            name: 'Goblin',
            maxHitPoint: 7,
            isPlayer: false,
            initiative: 10,
            monsterNumber: 1,
            id: 'goblin-id',
          },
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

      expect(event.defaultPrevented).toBe(true);
      expect(activeId()).toBe('goblin-id');
    });

    it('reactively updates the round and active card after turn changes', () => {
      pressSpace(document.body);
      fixture.detectChanges();

      let activeCard = (fixture.nativeElement as HTMLElement).querySelector(
        '.participant-card.active-turn h3',
      );
      expect(activeCard?.textContent).toContain('Goblin');
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('.round-counter')
          ?.textContent,
      ).toContain('Runde 1');

      pressSpace(document.body);
      fixture.detectChanges();

      activeCard = (fixture.nativeElement as HTMLElement).querySelector(
        '.participant-card.active-turn h3',
      );
      expect(activeCard?.textContent).toContain('Aria');
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('.round-counter')
          ?.textContent,
      ).toContain('Runde 2');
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
        new KeyboardEvent('keydown', {
          key: ' ',
          code: 'Space',
          shiftKey: true,
          bubbles: true,
        }),
      );
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: ' ',
          code: 'Space',
          repeat: true,
          bubbles: true,
        }),
      );

      expect(activeId()).toBe('aria-id');
    });

    it('shows a paused fight without offering a combat-end retry while a participant fled', () => {
      const characterService = TestBed.inject(CharacterService);
      const player = characterService
        .characters()
        .find((item) => item.isPlayer)!;
      const monster = characterService
        .characters()
        .find((item) => !item.isPlayer)!;
      characterService.setPlayerState(player, 'dead');
      characterService.setFled(monster, true);
      fixture.detectChanges();

      const element = fixture.nativeElement as HTMLElement;
      expect(element.querySelector('.hero .status')?.textContent?.trim()).toBe(
        'KAMPF PAUSIERT',
      );
      expect(element.querySelector('.combat-paused')).not.toBeNull();
      expect(
        element.querySelector<HTMLButtonElement>('.next-turn')?.disabled,
      ).toBe(true);
      expect(element.querySelector('.combat-end-retry')).toBeNull();

      characterService.setFled(characterService.find(monster.id)!, false);
      fixture.detectChanges();

      expect(element.querySelector('.hero .status')?.textContent?.trim()).toBe(
        'KAMPF LÄUFT',
      );
      expect(element.querySelector('.combat-paused')).toBeNull();
      expect(
        element.querySelector<HTMLButtonElement>('.next-turn')?.disabled,
      ).toBe(false);
    });

    it('shows and dismisses a complete automatic combat end message', () => {
      const characterService = TestBed.inject(CharacterService);
      const player = characterService
        .characters()
        .find((item) => item.isPlayer)!;
      const monster = characterService
        .characters()
        .find((item) => !item.isPlayer)!;
      characterService.applyDamage(monster, 7);
      characterService.setPlayerState(player, 'dead');
      fixture.detectChanges();

      const notice = (fixture.nativeElement as HTMLElement).querySelector(
        '.combat-end-notice',
      );
      expect(notice?.textContent).toContain('Aria ist tot');
      expect(notice?.classList.contains('victory-notice')).toBe(false);
      expect(notice?.textContent).toContain(
        'Es gibt keine zugfähige Figur mehr.',
      );
      expect(notice?.textContent).toContain(
        'Alle 2 Kampfteilnehmer wurden entfernt.',
      );

      (notice?.querySelector('button') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(
        (fixture.nativeElement as HTMLElement).querySelector(
          '.combat-end-notice',
        ),
      ).toBeNull();
    });

    it('shows a dismissible all-monsters-dead notice while combat continues', () => {
      const characterService = TestBed.inject(CharacterService);
      const monster = characterService
        .characters()
        .find((item) => !item.isPlayer)!;

      characterService.applyDamage(monster, 7);
      fixture.detectChanges();

      const element = fixture.nativeElement as HTMLElement;
      const notice = element.querySelector('.all-monsters-dead-notice');
      expect(notice?.textContent).toContain('Sieg!');
      expect(notice?.textContent).toContain('Alle Monster sind besiegt.');
      expect(notice?.querySelector('.victory-icon svg')).not.toBeNull();
      expect(notice?.textContent).not.toContain('endet automatisch');
      expect(notice?.classList.contains('victory-notice')).toBe(true);
      expect(
        element.querySelector(
          '.combat-end-notice:not(.all-monsters-dead-notice)',
        ),
      ).toBeNull();
      expect(localStorage.getItem('pnp-combat-active')).toBe('true');
      expect(element.querySelectorAll('.participant-card')).toHaveLength(2);

      (notice?.querySelector('button') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(element.querySelector('.all-monsters-dead-notice')).toBeNull();
    });

    it('shows the combined automatic ending when the last monster dies and no one can act', () => {
      const characterService = TestBed.inject(CharacterService);
      const player = characterService
        .characters()
        .find((item) => item.isPlayer)!;
      const monster = characterService
        .characters()
        .find((item) => !item.isPlayer)!;

      characterService.setPlayerState(player, 'dead');
      characterService.applyDamage(characterService.find(monster.id)!, 7);
      fixture.detectChanges();

      const notice = (fixture.nativeElement as HTMLElement).querySelector(
        '.combat-end-notice:not(.all-monsters-dead-notice)',
      );
      expect(notice?.textContent).toContain('Sieg!');
      expect(notice?.textContent).toContain('Alle Monster sind besiegt.');
      expect(notice?.textContent).toContain('Der Kampf endet automatisch.');
      expect(notice?.textContent).toContain(
        'Es gibt keine zugfähige Figur mehr.',
      );
      expect(notice?.textContent).toContain(
        'Alle 2 Kampfteilnehmer wurden entfernt.',
      );
      expect(notice?.textContent).not.toContain('Goblin ist tot');
      expect(notice?.querySelector('.victory-icon svg')).not.toBeNull();
      expect(characterService.characters()).toEqual([]);
      expect(localStorage.getItem('pnp-combat-active')).toBe('false');
    });
  });

  it('opens the display route in a popup', async () => {
    await createComponent();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);

    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>(
        '.header-actions .display-window-button:not(.theme-toggle)',
      )
      ?.click();

    const popupUrl = open.mock.lastCall?.[0];
    expect(popupUrl).toMatch(/#\/display$/);
    expect(popupUrl).not.toContain('?display');
  });

  it('allows starting combat when equal-initiative participants are a leader and follower', async () => {
    localStorage.setItem(
      'pnp-combat-preparation',
      JSON.stringify([
        {
          name: 'Leader',
          maxHitPoint: null,
          isPlayer: true,
          initiative: 12,
          id: 'leader-id',
        },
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

    expect(
      (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        '.btn-start',
      )?.disabled,
    ).toBe(false);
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

    expect(
      (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        '.btn-start',
      )?.disabled,
    ).toBe(true);
  });

  it('starts combat after the final initiative is entered without leaving the field', async () => {
    localStorage.setItem(
      'pnp-combat-preparation',
      JSON.stringify([
        {
          name: 'Goblin',
          maxHitPoint: 7,
          currentHitPoint: 7,
          isPlayer: false,
          initiative: -1,
          monsterNumber: 1,
          id: 'goblin-id',
        },
      ]),
    );
    await createComponent();

    const element = fixture.nativeElement as HTMLElement;
    const initiative = element.querySelectorAll(
      '.monster-group .fields input',
    )[1] as HTMLInputElement;
    initiative.value = '14';
    initiative.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const startButton = element.querySelector<HTMLButtonElement>('.btn-start')!;
    expect(startButton.disabled).toBe(false);
    expect(TestBed.inject(CharacterService).characters()[0].initiative).toBe(
      14,
    );
    expect(
      JSON.parse(localStorage.getItem('pnp-combat-library-preparation') ?? '{}')
        .preparation[0].initiative,
    ).toBe(14);

    startButton.click();
    fixture.detectChanges();

    expect(localStorage.getItem('pnp-combat-active')).toBe('true');
    expect(
      JSON.parse(localStorage.getItem('pnp-combat-session') ?? '[]')[0]
        .initiative,
    ).toBe(14);
  });

  it('keeps combat disabled when an initiative input creates an unresolved tie', async () => {
    localStorage.setItem(
      'pnp-combat-preparation',
      JSON.stringify([
        {
          name: 'First',
          maxHitPoint: null,
          isPlayer: true,
          initiative: 12,
          id: 'first-id',
        },
        {
          name: 'Second',
          maxHitPoint: null,
          isPlayer: true,
          initiative: -1,
          id: 'second-id',
        },
      ]),
    );
    await createComponent();

    const element = fixture.nativeElement as HTMLElement;
    const initiatives = element.querySelectorAll(
      '.player-group .participant-card .fields input',
    );
    const secondInitiative = initiatives[1] as HTMLInputElement;
    secondInitiative.value = '12';
    secondInitiative.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(
      TestBed.inject(CharacterService)
        .characters()
        .find((character) => character.id === 'second-id')?.initiative,
    ).toBe(12);
    expect(
      element.querySelector<HTMLButtonElement>('.btn-start')?.disabled,
    ).toBe(true);
  });

  it('does not overwrite an invalid stored roster during deck initialization', async () => {
    const raw = JSON.stringify([
      { name: 'Valid', maxHitPoint: 10, isPlayer: false },
      { name: 'Invalid', isPlayer: false },
    ]);
    localStorage.setItem('pnp-combat-preparation', raw);

    await createComponent();

    expect(localStorage.getItem('pnp-combat-preparation')).toBe(raw);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')
        ?.textContent,
    ).toContain('wurden nicht überschrieben');
  });

  it('keeps combat disabled when a participant initiative is cleared', async () => {
    localStorage.setItem(
      'pnp-combat-preparation',
      JSON.stringify([
        {
          name: 'Goblin',
          maxHitPoint: 7,
          isPlayer: false,
          initiative: 12,
          id: 'goblin-id',
        },
      ]),
    );
    await createComponent();
    const initiative = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.fields input',
    )[1] as HTMLInputElement;
    initiative.value = '';
    initiative.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(
      JSON.parse(localStorage.getItem('pnp-combat-library-preparation') ?? '{}')
        .preparation[0].initiative,
    ).toBe(-1);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        '.btn-start',
      )?.disabled,
    ).toBe(true);
  });

  it('keeps combat disabled after a participant enters a negative initiative', async () => {
    localStorage.setItem(
      'pnp-combat-preparation',
      JSON.stringify([
        {
          name: 'Goblin',
          maxHitPoint: 7,
          isPlayer: false,
          initiative: 12,
          id: 'goblin-id',
        },
      ]),
    );
    await createComponent();

    const element = fixture.nativeElement as HTMLElement;
    const initiative = element.querySelectorAll(
      '.fields input',
    )[1] as HTMLInputElement;
    initiative.value = '-2';
    initiative.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(TestBed.inject(CharacterService).characters()[0].initiative).toBe(
      -2,
    );
    expect(
      element.querySelector<HTMLButtonElement>('.btn-start')?.disabled,
    ).toBe(true);
  });

  it('ignores space outside of combat', async () => {
    await createComponent();

    pressSpace(document.body);

    expect(localStorage.getItem('pnp-combat-turn')).toBeNull();
  });
});
