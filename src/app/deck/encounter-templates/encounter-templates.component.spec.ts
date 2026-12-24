import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Character } from '../../model/character.model';
import { CharacterStorageService } from '../../shared/character-storage.service';
import { EncounterTemplateService } from '../../shared/encounter-template.service';
import { EncounterTemplatesComponent } from './encounter-templates.component';

describe('EncounterTemplatesComponent', () => {
  let fixture: ComponentFixture<EncounterTemplatesComponent>;
  let storage: CharacterStorageService;
  let originalShowModal: PropertyDescriptor | undefined;
  let originalClose: PropertyDescriptor | undefined;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const button = (label: string): HTMLButtonElement => {
    const result = Array.from(element().querySelectorAll('button')).find(
      (candidate) =>
        candidate.getAttribute('aria-label') === label ||
        candidate.textContent?.trim() === label,
    );
    if (!result) throw new Error(`Missing button: ${label}`);
    return result;
  };

  const createComponent = async (onFight = false): Promise<void> => {
    fixture = TestBed.createComponent(EncounterTemplatesComponent);
    fixture.componentRef.setInput('onFight', onFight);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  const setValue = (
    control: HTMLInputElement | HTMLTextAreaElement,
    value: string,
  ) => {
    control.value = value;
    control.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  };

  const selectMonster = (card: Element, name: string) => {
    (card.querySelector('.library-trigger') as HTMLButtonElement).click();
    fixture.detectChanges();
    const option = Array.from(
      card.querySelectorAll<HTMLButtonElement>('.library-item'),
    ).find((candidate) => candidate.textContent?.includes(name));
    if (!option) throw new Error(`Missing monster: ${name}`);
    option.click();
    fixture.detectChanges();
  };

  const saveTemplate = (
    name: string,
    monsters: Array<{ name: string; maxHitPoint: number; status: string }>,
  ) => {
    const service = TestBed.inject(EncounterTemplateService);
    const plan = service.planSave({ name, monsters });
    if (!plan.ok) throw new Error(`Could not plan encounter: ${plan.error}`);
    const committed = service.commitPlan(plan.value);
    if (!committed.ok)
      throw new Error(`Could not save encounter: ${committed.error}`);
  };

  beforeEach(async () => {
    localStorage.clear();
    originalShowModal = Object.getOwnPropertyDescriptor(
      HTMLDialogElement.prototype,
      'showModal',
    );
    originalClose = Object.getOwnPropertyDescriptor(
      HTMLDialogElement.prototype,
      'close',
    );
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.setAttribute('open', '');
      },
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', {
      configurable: true,
      value: function (this: HTMLDialogElement, returnValue = '') {
        this.returnValue = returnValue;
        this.removeAttribute('open');
        this.dispatchEvent(new Event('close'));
      },
    });
    await TestBed.configureTestingModule({
      imports: [EncounterTemplatesComponent],
    }).compileComponents();
    storage = TestBed.inject(CharacterStorageService);
    expect(
      storage.saveLibrary(
        [
          { name: 'Goblin', maxHitPoint: 7 },
          { name: 'Ogre', maxHitPoint: 30 },
        ],
        [],
      ),
    ).toBe(true);
    const ogre = new Character('Ogre', 24, false, null, 2, 'ogre-id');
    ogre.status = 'Wounded';
    expect(
      storage.savePreparation([
        new Character('Ada', null, true, null, null, 'ada-id'),
        ogre,
      ]),
    ).toBe(true);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    if (originalShowModal)
      Object.defineProperty(
        HTMLDialogElement.prototype,
        'showModal',
        originalShowModal,
      );
    else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    if (originalClose)
      Object.defineProperty(
        HTMLDialogElement.prototype,
        'close',
        originalClose,
      );
    else Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
    localStorage.clear();
  });

  it('creates a template with repeated monsters and individual values', async () => {
    await createComponent();
    expect(element().querySelector('.dialog-notification-slot')).toBeNull();
    expect(element().querySelector('dialog app-notification')).not.toBeNull();
    expect(element().querySelector('.template-editor')).toBeNull();
    expect(element().querySelector('.template-list')).not.toBeNull();
    button('Neue Vorlage').click();
    fixture.detectChanges();
    expect(element().querySelector('.template-list')).toBeNull();
    expect(element().querySelector('.template-editor')).not.toBeNull();
    button('Monster hinzufügen').click();
    fixture.detectChanges();
    let rows = element().querySelectorAll('.monster-draft-card');
    selectMonster(rows[0], 'Goblin');
    setValue(
      rows[0].querySelector('input[type="number"]') as HTMLInputElement,
      '4',
    );
    setValue(
      rows[0].querySelector('textarea') as HTMLTextAreaElement,
      'Verletzt',
    );

    button('Monster hinzufügen').click();
    fixture.detectChanges();
    rows = element().querySelectorAll('.monster-draft-card');
    selectMonster(rows[1], 'Goblin');
    setValue(rows[1].querySelector('textarea') as HTMLTextAreaElement, 'Wache');
    setValue(
      element().querySelector('.template-name-field input') as HTMLInputElement,
      '  Höhle  ',
    );

    button('Vorlage speichern').click();
    fixture.detectChanges();

    expect(storage.loadLibraryPreparationState()?.encounterTemplates).toEqual([
      {
        name: 'Höhle',
        monsters: [
          { name: 'Goblin', maxHitPoint: 4, status: 'Verletzt' },
          { name: 'Goblin', maxHitPoint: 7, status: 'Wache' },
        ],
      },
    ]);
    expect(element().querySelector('[role="status"]')?.textContent).toContain(
      'Vorlage gespeichert.',
    );
    expect(element().querySelector('.template-editor')).toBeNull();
    expect(element().querySelector('.template-list')?.textContent).toContain(
      'Höhle',
    );
  });

  it('uses labeled icon buttons for template and editor actions', async () => {
    saveTemplate('Goblin Camp', [
      { name: 'Goblin', maxHitPoint: 5, status: 'Guard' },
    ]);
    await createComponent();

    const listActions = [
      'Schliessen',
      'Aus Vorbereitung übernehmen',
      'Neue Vorlage',
      'Vorlage bearbeiten: Goblin Camp',
      'Vorlage löschen: Goblin Camp',
    ];
    for (const label of listActions) {
      const action = button(label);
      expect(action.classList).toContain('btn-icon');
      expect(action.getAttribute('title')).toBe(label);
      expect(action.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
      expect(action.textContent?.trim()).toBe('');
    }

    button('Vorlage bearbeiten: Goblin Camp').click();
    fixture.detectChanges();
    for (const label of [
      'Abbrechen',
      'Monster hinzufügen',
      'Änderungen speichern',
    ]) {
      const action = button(label);
      expect(action.classList).toContain('btn-icon');
      expect(action.getAttribute('title')).toBe(label);
      expect(action.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
      expect(action.textContent?.trim()).toBe('');
    }
  });

  it('keeps the close action in the top row and the description below it', async () => {
    await createComponent();

    const header = element().querySelector('.templates-header');
    const closeButton = button('Schliessen');
    const description = header?.querySelector('.templates-header-description');

    expect(closeButton.parentElement).toBe(header);
    expect(description?.parentElement).toBe(header);
    expect(
      header?.querySelector('.templates-header-title h2')?.textContent,
    ).toContain('Kampfvorlagen');
  });

  it('distinguishes primary actions from destructive template actions', async () => {
    saveTemplate('Goblin Camp', [
      { name: 'Goblin', maxHitPoint: 5, status: 'Guard' },
    ]);
    await createComponent();

    expect(button('Neue Vorlage').classList).toContain('btn-primary');
    expect(button('Vorlage löschen: Goblin Camp').classList).toContain(
      'btn-danger',
    );
  });

  it('creates a name-only draft from preparation and keeps its values editable later', async () => {
    const firstGoblin = new Character(
      'Goblin',
      5,
      false,
      null,
      1,
      'goblin-one',
    );
    firstGoblin.status = 'Benommen';
    const secondGoblin = new Character(
      'Goblin',
      7,
      false,
      null,
      1,
      'goblin-two',
    );
    expect(
      storage.savePreparation([
        new Character('Ada', null, true, null, null, 'ada-id'),
        firstGoblin,
        secondGoblin,
      ]),
    ).toBe(true);
    await createComponent();
    expect(button('Aus Vorbereitung übernehmen').parentElement).toBe(
      button('Neue Vorlage').parentElement,
    );
    button('Aus Vorbereitung übernehmen').click();
    fixture.detectChanges();
    expect(element().querySelector('.template-list')).toBeNull();
    expect(element().querySelector('.template-editor')).not.toBeNull();
    expect(element().querySelector('.monster-draft-list')).toBeNull();
    const preview = element().querySelector('.preparation-copy-preview');
    expect(preview?.getAttribute('tabindex')).toBe('0');
    expect(preview?.textContent).toContain('Übernommene Monster (2)');
    expect(preview?.textContent).toContain('Benommen');
    expect(
      Array.from(
        preview?.querySelectorAll('.copy-preview-hit-points') ?? [],
        (hitPoints) => hitPoints.textContent?.trim(),
      ),
    ).toEqual(['5 TP', '7 TP']);
    expect(preview?.textContent).not.toContain('Ada');
    expect(preview?.querySelectorAll('li')).toHaveLength(2);
    expect(element().querySelector('app-library-picker')).toBeNull();
    expect(
      Array.from(
        element().querySelectorAll('.editor-actions button'),
        (candidate) => candidate.getAttribute('aria-label'),
      ),
    ).toEqual(['Abbrechen', 'Vorlage speichern']);
    setValue(
      element().querySelector('.template-name-field input') as HTMLInputElement,
      'Vorbereitung',
    );

    button('Vorlage speichern').click();
    fixture.detectChanges();
    expect(
      storage.loadLibraryPreparationState()?.encounterTemplates[0],
    ).toEqual({
      name: 'Vorbereitung',
      monsters: [
        { name: 'Goblin', maxHitPoint: 5, status: 'Benommen' },
        { name: 'Goblin', maxHitPoint: 7, status: '' },
      ],
    });
    expect(element().querySelector('.template-editor')).toBeNull();

    button('Vorlage bearbeiten: Vorbereitung').click();
    fixture.detectChanges();
    expect(element().querySelectorAll('.monster-draft-card')).toHaveLength(2);
    expect(
      (
        element().querySelector(
          '.monster-draft-card input[type="number"]',
        ) as HTMLInputElement
      ).value,
    ).toBe('5');
    expect(
      (
        element().querySelector(
          '.monster-draft-card textarea',
        ) as HTMLTextAreaElement
      ).value,
    ).toBe('Benommen');
    expect(
      (
        element().querySelectorAll(
          '.monster-draft-card input[type="number"]',
        )[1] as HTMLInputElement
      ).value,
    ).toBe('7');
  });

  it('cancels the name-only draft without saving copied monsters', async () => {
    await createComponent();
    button('Aus Vorbereitung übernehmen').click();
    fixture.detectChanges();
    setValue(
      element().querySelector('.template-name-field input') as HTMLInputElement,
      'Abgebrochen',
    );

    button('Abbrechen').click();
    fixture.detectChanges();
    expect(element().querySelector('.template-editor')).toBeNull();
    expect(element().querySelector('.template-list')).not.toBeNull();
    expect(storage.loadLibraryPreparationState()?.encounterTemplates).toEqual(
      [],
    );
  });

  it('does not open a name-only draft when preparation has no monsters', async () => {
    expect(
      storage.savePreparation([new Character('Ada', null, true, null, null)]),
    ).toBe(true);
    await createComponent();

    button('Aus Vorbereitung übernehmen').click();
    fixture.detectChanges();
    expect(element().querySelector('.template-editor')).toBeNull();
    expect(element().querySelector('[role="status"]')?.textContent).toContain(
      'In der Vorbereitung sind keine Monster vorhanden.',
    );
  });

  it('rejects prepared monsters without a valid library reference', async () => {
    expect(
      storage.savePreparation([
        new Character('Ada', null, true, null, null),
        new Character('Unbekanntes Monster', 8, false, null, 1),
      ]),
    ).toBe(true);
    await createComponent();

    button('Aus Vorbereitung übernehmen').click();
    fixture.detectChanges();
    expect(element().querySelector('.template-editor')).toBeNull();
    expect(element().querySelector('[role="status"]')?.textContent).toContain(
      'ohne gültige Bibliotheksreferenz',
    );
    expect(storage.loadLibraryPreparationState()?.encounterTemplates).toEqual(
      [],
    );
  });

  it('keeps existing templates unchanged when the copied name is duplicated', async () => {
    saveTemplate('Goblin Camp', [
      { name: 'Goblin', maxHitPoint: 5, status: 'Guard' },
    ]);
    await createComponent();
    button('Aus Vorbereitung übernehmen').click();
    fixture.detectChanges();
    setValue(
      element().querySelector('.template-name-field input') as HTMLInputElement,
      '  gObLiN cAmP  ',
    );

    button('Vorlage speichern').click();
    fixture.detectChanges();
    expect(element().querySelector('.template-editor')).not.toBeNull();
    expect(element().querySelector('[role="status"]')?.textContent).toContain(
      'eindeutig',
    );
    expect(storage.loadLibraryPreparationState()?.encounterTemplates).toEqual([
      {
        name: 'Goblin Camp',
        monsters: [{ name: 'Goblin', maxHitPoint: 5, status: 'Guard' }],
      },
    ]);
  });

  it('shows a compact remove icon beside each monster title and no load action', async () => {
    saveTemplate('Goblin Camp', [
      { name: 'Goblin', maxHitPoint: 5, status: 'Guard' },
    ]);
    await createComponent();
    button('Vorlage bearbeiten: Goblin Camp').click();
    fixture.detectChanges();
    button('Monster hinzufügen').click();
    fixture.detectChanges();

    expect(
      element().querySelector('button[aria-label="Monster 1 entfernen"]'),
    ).not.toBeNull();
    expect(
      element().querySelector('.template-actions button.btn-primary'),
    ).toBeNull();
    expect(
      element().querySelector('.monster-draft-heading')?.textContent,
    ).toContain('Monster 1');
    expect(
      element().querySelector(
        '.template-editor button[aria-label="Aus Vorbereitung übernehmen"]',
      ),
    ).toBeNull();
  });

  it('requires confirmation before deleting a template', async () => {
    saveTemplate('Goblin Camp', [
      { name: 'Goblin', maxHitPoint: 5, status: '' },
    ]);
    await createComponent();
    button('Vorlage löschen: Goblin Camp').click();
    fixture.detectChanges();
    expect(element().querySelector('.template-confirmation')).not.toBeNull();
    expect(button('Abbrechen').textContent?.trim()).toBe('Abbrechen');
    expect(button('Vorlage löschen').textContent?.trim()).toBe(
      'Vorlage löschen',
    );
    expect(
      storage.loadLibraryPreparationState()?.encounterTemplates,
    ).toHaveLength(1);

    button('Vorlage löschen').click();
    fixture.detectChanges();
    expect(storage.loadLibraryPreparationState()?.encounterTemplates).toEqual(
      [],
    );
    expect(element().querySelector('[role="status"]')?.textContent).toContain(
      'Goblin Camp wurde gelöscht.',
    );
  });

  it('returns from the focused editor to the saved-template list without changes', async () => {
    saveTemplate('Goblin Camp', [
      { name: 'Goblin', maxHitPoint: 5, status: 'Guard' },
    ]);
    await createComponent();

    button('Vorlage bearbeiten: Goblin Camp').click();
    fixture.detectChanges();
    expect(element().querySelector('.template-list')).toBeNull();
    expect(element().querySelector('.template-editor')).not.toBeNull();
    expect(
      (
        element().querySelector(
          '.template-name-field input',
        ) as HTMLInputElement
      ).value,
    ).toBe('Goblin Camp');

    button('Abbrechen').click();
    fixture.detectChanges();
    expect(element().querySelector('.template-editor')).toBeNull();
    expect(element().querySelector('.template-list')).not.toBeNull();
    expect(storage.loadLibraryPreparationState()?.encounterTemplates).toEqual([
      {
        name: 'Goblin Camp',
        monsters: [{ name: 'Goblin', maxHitPoint: 5, status: 'Guard' }],
      },
    ]);
  });

  it('disables template actions during combat', async () => {
    saveTemplate('Goblin Camp', [
      { name: 'Goblin', maxHitPoint: 5, status: '' },
    ]);
    localStorage.setItem('pnp-combat-active', 'true');
    await createComponent(true);

    expect(button('Neue Vorlage').disabled).toBe(true);
    expect(button('Aus Vorbereitung übernehmen').disabled).toBe(true);
    expect(button('Vorlage bearbeiten: Goblin Camp').disabled).toBe(true);
    expect(element().querySelector('.template-editor')).toBeNull();
    expect(element().textContent).toContain(
      'Vorlagenverwaltung und Laden sind während eines Kampfes gesperrt.',
    );
  });
});
