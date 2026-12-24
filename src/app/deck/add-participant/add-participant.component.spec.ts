import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Character } from '../../model/character.model';
import { AddParticipantComponent } from './add-participant.component';
import { CharacterService } from '../../shared/character.service';
import { BrowserStorageService } from '../../shared/browser-storage.service';
import { CharacterLibraryService } from '../../shared/character-library.service';
import { CharacterStorageService } from '../../shared/character-storage.service';

describe('AddParticipantComponent', () => {
  let fixture: ComponentFixture<AddParticipantComponent>;
  let characterService: CharacterService;

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  const createComponent = async (
    onFight: boolean,
    seed?: (storage: CharacterStorageService) => void,
  ) => {
    await TestBed.configureTestingModule({
      imports: [AddParticipantComponent],
    }).compileComponents();
    seed?.(TestBed.inject(CharacterStorageService));
    fixture = TestBed.createComponent(AddParticipantComponent);
    fixture.componentRef.setInput('onFight', onFight);
    characterService = TestBed.inject(CharacterService);
    fixture.detectChanges();
  };

  const enterValue = (element: HTMLInputElement, value: string) => {
    element.value = value;
    element.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  it('associates visible labels with participant name and hit point fields', async () => {
    await createComponent(false);
    const element = fixture.nativeElement as HTMLElement;
    const nameLabel = element.querySelector<HTMLLabelElement>('.name-field');
    const nameInput = nameLabel?.querySelector('input');
    const hitPointsLabel =
      element.querySelector<HTMLLabelElement>('.hit-points-field');
    const hitPointsInput = hitPointsLabel?.querySelector('input');

    expect(nameLabel?.textContent?.trim()).toBe('Name (erforderlich)');
    expect(nameLabel?.control).toBe(nameInput);
    expect(hitPointsLabel?.textContent?.trim()).toBe('Max. TP (erforderlich)');
    expect(hitPointsLabel?.control).toBe(hitPointsInput);
  });

  it('offers an accessible close icon in the combat form header', async () => {
    await createComponent(true);
    const closeRequested = vi.fn();
    fixture.componentInstance.closeRequested.subscribe(closeRequested);
    const element = fixture.nativeElement as HTMLElement;
    const closeButton = element.querySelector<HTMLButtonElement>(
      '.setup-header .setup-close',
    );

    expect(closeButton?.getAttribute('aria-label')).toBe(
      'Teilnehmerformular schliessen',
    );
    expect(closeButton?.getAttribute('title')).toBe(
      'Teilnehmerformular schliessen',
    );
    expect(
      closeButton?.querySelector('svg[aria-hidden="true"]'),
    ).not.toBeNull();
    closeButton?.click();
    expect(closeRequested).toHaveBeenCalledOnce();
  });

  it('keeps template management grouped with the template picker', async () => {
    await createComponent(false);
    const element = fixture.nativeElement as HTMLElement;
    const templateActions = element.querySelector(
      '.encounter-template-actions',
    );
    const templatePicker = templateActions?.querySelector(
      'app-encounter-template-picker',
    );
    const manageButton = templateActions?.querySelector<HTMLButtonElement>(
      '.encounter-templates-manage',
    );
    const templatesRequested = vi.fn();
    fixture.componentInstance.encounterTemplatesRequested.subscribe(
      templatesRequested,
    );

    expect(templatePicker).not.toBeNull();
    expect(manageButton?.getAttribute('aria-label')).toBe(
      'Kampfvorlagen verwalten',
    );
    manageButton?.click();

    expect(templatesRequested).toHaveBeenCalledOnce();
  });

  it('keeps library editing grouped with the participant picker', async () => {
    await createComponent(false);
    const element = fixture.nativeElement as HTMLElement;
    const libraryActions = element.querySelector('.library-picker-actions');
    const libraryPicker = libraryActions?.querySelector('app-library-picker');
    const editButton =
      libraryActions?.querySelector<HTMLButtonElement>('.library-edit');
    const editRequested = vi.fn();
    fixture.componentInstance.libraryEditRequested.subscribe(editRequested);

    expect(libraryPicker).not.toBeNull();
    expect(editButton?.getAttribute('aria-label')).toBe(
      'Bibliothek bearbeiten',
    );
    expect(editButton?.getAttribute('title')).toBe('Bibliothek bearbeiten');
    expect(editButton?.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    editButton?.click();

    expect(editRequested).toHaveBeenCalledOnce();
  });

  it('disables library editing during combat', async () => {
    await createComponent(true);
    const editButton = (fixture.nativeElement as HTMLElement).querySelector(
      '.library-edit',
    ) as HTMLButtonElement;
    const editRequested = vi.fn();
    fixture.componentInstance.libraryEditRequested.subscribe(editRequested);

    expect(editButton.disabled).toBe(true);
    editButton.click();
    expect(editRequested).not.toHaveBeenCalled();
  });

  it('adds a participant during preparation', async () => {
    await createComponent(false);
    const element = fixture.nativeElement as HTMLElement;
    enterValue(
      element.querySelector<HTMLInputElement>(
        '.add-form input[type="text"]',
      ) as HTMLInputElement,
      'Aria',
    );
    enterValue(
      element.querySelector<HTMLInputElement>(
        '.add-form input[type="number"]',
      ) as HTMLInputElement,
      '18',
    );
    (element.querySelector('.add-form .btn') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(
      characterService
        .characters()
        .map((character) => [
          character.name,
          character.maxHitPoint,
          character.isPlayer,
        ]),
    ).toEqual([['Aria', 18, false]]);
  });

  it('cancels a linked monster change without altering library or templates', async () => {
    let before: string | null = null;
    await createComponent(false, (storage) => {
      expect(storage.saveLibrary([{ name: 'Ogre', maxHitPoint: 10 }], [])).toBe(
        true,
      );
      const prepared = new Character('Ogre', 10, false, null, 1, 'ogre-id');
      prepared.setCurrentHitPoint(6);
      expect(storage.savePreparation([prepared])).toBe(true);
      const state = storage.loadLibraryPreparationState()!;
      expect(
        storage.saveLibraryPreparationState({
          ...state,
          encounterTemplates: [
            {
              name: 'Lair',
              monsters: [{ name: 'Ogre', maxHitPoint: 10, status: 'Guard' }],
            },
          ],
        }),
      ).toBe(true);
      before = localStorage.getItem('pnp-combat-library-preparation');
    });
    const element = fixture.nativeElement as HTMLElement;
    enterValue(
      element.querySelector('.add-form input[type="text"]') as HTMLInputElement,
      'Ogre',
    );
    enterValue(
      element.querySelector(
        '.add-form input[type="number"]',
      ) as HTMLInputElement,
      '20',
    );
    (element.querySelector('.add-form .btn') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(element.textContent).toContain('Bibliotheksmonster aktualisieren?');
    expect(element.textContent).toContain('Lair — Ogre #1');
    expect(element.textContent).toContain('10');
    expect(element.textContent).toContain('20');
    expect(localStorage.getItem('pnp-combat-library-preparation')).toBe(before);
    expect(characterService.characters()).toHaveLength(1);

    (
      Array.from(element.querySelectorAll('button')).find(
        (button) => button.textContent?.trim() === 'Abbrechen',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    expect(characterService.pendingLibraryAddition()).toBeNull();
    expect(localStorage.getItem('pnp-combat-library-preparation')).toBe(before);
  });

  it('confirms linked monster, preparation, and template changes together', async () => {
    let storage!: CharacterStorageService;
    await createComponent(false, (currentStorage) => {
      storage = currentStorage;
      expect(storage.saveLibrary([{ name: 'Ogre', maxHitPoint: 10 }], [])).toBe(
        true,
      );
      const prepared = new Character('Ogre', 10, false, null, 1, 'ogre-id');
      prepared.setCurrentHitPoint(6);
      expect(storage.savePreparation([prepared])).toBe(true);
      const state = storage.loadLibraryPreparationState()!;
      expect(
        storage.saveLibraryPreparationState({
          ...state,
          encounterTemplates: [
            {
              name: 'Lair',
              monsters: [{ name: 'Ogre', maxHitPoint: 10, status: 'Guard' }],
            },
          ],
        }),
      ).toBe(true);
    });
    const element = fixture.nativeElement as HTMLElement;
    enterValue(
      element.querySelector('.add-form input[type="text"]') as HTMLInputElement,
      'Ogre',
    );
    enterValue(
      element.querySelector(
        '.add-form input[type="number"]',
      ) as HTMLInputElement,
      '20',
    );
    (element.querySelector('.add-form .btn') as HTMLButtonElement).click();
    fixture.detectChanges();

    (
      Array.from(element.querySelectorAll('button')).find(
        (button) => button.textContent?.trim() === 'Gemeinsam speichern',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    expect(storage.loadLibraryPreparationState()).toMatchObject({
      monsters: [{ name: 'Ogre', maxHitPoint: 20 }],
      preparation: [
        expect.objectContaining({ id: 'ogre-id', maxHitPoint: 20 }),
        expect.objectContaining({ name: 'Ogre', maxHitPoint: 20 }),
      ],
      encounterTemplates: [
        {
          name: 'Lair',
          monsters: [{ name: 'Ogre', maxHitPoint: 20, status: 'Guard' }],
        },
      ],
    });
    expect(characterService.pendingLibraryAddition()).toBeNull();
    expect(characterService.characters()).toHaveLength(2);
  });

  it('adds and persists players without showing or storing hit points', async () => {
    await createComponent(false);
    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.type-trigger') as HTMLButtonElement).click();
    fixture.detectChanges();
    (
      Array.from(
        element.querySelectorAll<HTMLButtonElement>('.type-menu button'),
      ).find((button) =>
        button.textContent?.includes('Spielerfigur'),
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    expect(element.querySelector('.add-form input[type="number"]')).toBeNull();
    enterValue(
      element.querySelector<HTMLInputElement>(
        '.add-form input[type="text"]',
      ) as HTMLInputElement,
      'Aria',
    );
    (element.querySelector('.add-form .btn') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(characterService.characters()).toEqual([
      expect.objectContaining({
        name: 'Aria',
        isPlayer: true,
        maxHitPoint: null,
      }),
    ]);
    expect(
      new CharacterLibraryService(
        new CharacterStorageService(new BrowserStorageService()),
      ).savedPlayers,
    ).toEqual([{ name: 'Aria', isAlive: true }]);
  });

  it('blocks adding a player whose deleted dead-name lock is stored', async () => {
    localStorage.setItem(
      'pnp-combat-library-preparation',
      JSON.stringify({
        version: 1,
        monsters: [],
        players: [],
        preparation: [],
        deceasedPlayerNames: ['ada'],
      }),
    );
    await createComponent(false);
    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.type-trigger') as HTMLButtonElement).click();
    fixture.detectChanges();
    (
      Array.from(
        element.querySelectorAll<HTMLButtonElement>('.type-menu button'),
      ).find((button) =>
        button.textContent?.includes('Spielerfigur'),
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    enterValue(
      element.querySelector<HTMLInputElement>(
        '.add-form input[type="text"]',
      ) as HTMLInputElement,
      'ADA',
    );

    expect(element.querySelector('.duplicate-hint')?.textContent).toContain(
      'ist gesperrt',
    );
    expect(
      (element.querySelector('.add-form .btn') as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(characterService.characters()).toEqual([]);
  });

  it('keeps saved players selectable after saving a monster', async () => {
    localStorage.setItem(
      'pnp-combat-players',
      JSON.stringify([{ name: 'Aria', maxHitPoint: null }]),
    );
    await createComponent(false);
    const element = fixture.nativeElement as HTMLElement;

    enterValue(
      element.querySelector<HTMLInputElement>(
        '.add-form input[type="text"]',
      ) as HTMLInputElement,
      'Goblin',
    );
    enterValue(
      element.querySelector<HTMLInputElement>(
        '.add-form input[type="number"]',
      ) as HTMLInputElement,
      '7',
    );
    (element.querySelector('.add-form .btn') as HTMLButtonElement).click();
    fixture.detectChanges();

    (element.querySelector('.library-trigger') as HTMLButtonElement).click();
    fixture.detectChanges();
    const savedPlayer = Array.from(
      element.querySelectorAll<HTMLButtonElement>('.library-item'),
    ).find(
      (button) => button.querySelector('span')?.textContent?.trim() === 'Aria',
    );

    expect(savedPlayer).toBeDefined();
    savedPlayer?.click();
    fixture.detectChanges();

    expect(
      characterService.characters().map((character) => character.name),
    ).toEqual(['Goblin', 'Aria']);

    (element.querySelector('.library-trigger') as HTMLButtonElement).click();
    fixture.detectChanges();
    const alreadyAddedPlayer = Array.from(
      element.querySelectorAll<HTMLButtonElement>('.library-item'),
    ).find(
      (button) => button.querySelector('span')?.textContent?.trim() === 'Aria',
    );
    expect(alreadyAddedPlayer).toBeDefined();
    expect(alreadyAddedPlayer?.disabled).toBe(true);
    expect(alreadyAddedPlayer?.textContent).toContain('Bereits hinzugefügt');
  });

  it('requires hit points for a monster', async () => {
    await createComponent(false);
    const element = fixture.nativeElement as HTMLElement;
    enterValue(
      element.querySelector<HTMLInputElement>(
        '.add-form input[type="text"]',
      ) as HTMLInputElement,
      'Orc',
    );

    expect(
      (element.querySelector('.add-form .btn') as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('rejects a player name already stored in the library', async () => {
    localStorage.setItem(
      'pnp-combat-players',
      JSON.stringify([{ name: 'Aria', maxHitPoint: null }]),
    );
    await createComponent(false);
    const element = fixture.nativeElement as HTMLElement;

    (element.querySelector('.type-trigger') as HTMLButtonElement).click();
    fixture.detectChanges();
    (
      Array.from(
        element.querySelectorAll<HTMLButtonElement>('.type-menu button'),
      ).find((button) =>
        button.textContent?.includes('Spielerfigur'),
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    enterValue(
      element.querySelector<HTMLInputElement>(
        '.add-form input[type="text"]',
      ) as HTMLInputElement,
      'Aria',
    );

    expect(element.querySelector('.duplicate-hint')?.textContent).toContain(
      'bereits in der Bibliothek',
    );
    expect(
      (element.querySelector('.add-form .btn') as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('requires a leader for after-placement and resets the form after adding', async () => {
    localStorage.setItem('pnp-combat-active', 'true');
    localStorage.setItem(
      'pnp-combat-session',
      JSON.stringify([
        { name: 'Aria', maxHitPoint: null, isPlayer: true, initiative: 12 },
      ]),
    );
    await createComponent(true);
    const element = fixture.nativeElement as HTMLElement;
    (
      element.querySelector(
        '.placement-switch button:nth-child(2)',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    enterValue(
      element.querySelector<HTMLInputElement>(
        '.add-form input[type="text"]',
      ) as HTMLInputElement,
      'Orc',
    );
    enterValue(
      element.querySelector<HTMLInputElement>(
        '.add-form input[type="number"]',
      ) as HTMLInputElement,
      '8',
    );

    const addButton = element.querySelector<HTMLButtonElement>(
      '.add-form .btn',
    ) as HTMLButtonElement;
    expect(addButton.disabled).toBe(true);

    const leaderSelect = element.querySelector<HTMLSelectElement>(
      '.placement-block select',
    ) as HTMLSelectElement;
    leaderSelect.value = characterService.characters()[0].id;
    leaderSelect.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(addButton.disabled).toBe(false);

    addButton.click();
    fixture.detectChanges();

    expect(
      characterService.characters().map((character) => character.name),
    ).toEqual(['Aria', 'Orc']);
    expect(
      element.querySelector<HTMLInputElement>('.add-form input[type="text"]')
        ?.value,
    ).toBe('');
    expect(
      element.querySelector<HTMLInputElement>('.add-form input[type="number"]')
        ?.value,
    ).toBe('');
    expect(leaderSelect.value).toBe('');
    expect(addButton.disabled).toBe(true);
  });

  it('fills combat placement from the library and requires dexterity values for a tie', async () => {
    localStorage.setItem('pnp-combat-active', 'true');
    localStorage.setItem(
      'pnp-combat-session',
      JSON.stringify([
        { name: 'Aria', maxHitPoint: null, isPlayer: true, initiative: 12 },
      ]),
    );
    localStorage.setItem(
      'pnp-combat-monsters',
      JSON.stringify([{ name: 'Goblin', maxHitPoint: 7 }]),
    );
    await createComponent(true);
    const element = fixture.nativeElement as HTMLElement;

    (element.querySelector('.library-trigger') as HTMLButtonElement).click();
    fixture.detectChanges();
    (
      Array.from(element.querySelectorAll('.library-item')).find((button) =>
        button.textContent?.includes('Goblin'),
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    enterValue(
      element.querySelector<HTMLInputElement>(
        '.placement-block input[type="number"]',
      ) as HTMLInputElement,
      '12',
    );

    const addButton = element.querySelector<HTMLButtonElement>(
      '.add-form .btn',
    ) as HTMLButtonElement;
    expect(element.querySelectorAll('.tie-breakers input').length).toBe(2);
    expect(addButton.disabled).toBe(true);
    const tieInputs = element.querySelectorAll<HTMLInputElement>(
      '.tie-breakers input',
    );
    enterValue(tieInputs[0], '2');
    enterValue(tieInputs[1], '1');
    expect(addButton.disabled).toBe(false);

    addButton.click();
    fixture.detectChanges();
    expect(
      characterService.characters().map((character) => character.name),
    ).toEqual(['Goblin', 'Aria']);
  });
});
