import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Character } from '../../model/character.model';
import { CharacterStorageService } from '../../shared/character-storage.service';
import { LibraryEditingService } from '../../shared/library-editing.service';
import { LibraryEditorComponent } from './library-editor.component';

describe('LibraryEditorComponent', () => {
  let fixture: ComponentFixture<LibraryEditorComponent>;
  let storage: CharacterStorageService;
  let libraryEditing: LibraryEditingService;
  let originalShowModal: PropertyDescriptor | undefined;
  let originalClose: PropertyDescriptor | undefined;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const button = (label: string): HTMLButtonElement => {
    const result = Array.from(element().querySelectorAll('button')).find(
      (candidate) =>
        candidate.textContent?.trim() === label ||
        candidate.getAttribute('aria-label') === label,
    );
    if (!result) throw new Error(`Missing button: ${label}`);
    return result;
  };

  const createEditor = async (): Promise<void> => {
    fixture = TestBed.createComponent(LibraryEditorComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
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
      imports: [LibraryEditorComponent],
    }).compileComponents();
    storage = TestBed.inject(CharacterStorageService);
    libraryEditing = TestBed.inject(LibraryEditingService);
    libraryEditing.setEditing(true);
    storage.saveLibrary(
      [{ name: 'Ogre', maxHitPoint: 10 }],
      [
        { name: 'Ada', isAlive: false },
        { name: 'Borin', isAlive: true },
      ],
    );
    const ogre = new Character('OGRE', 10, false, 1, 7, 'ogre-id');
    ogre.setCurrentHitPoint(8);
    const ada = new Character('Ada', null, true, null, null, 'ada-id');
    ada.playerState = 'dead';
    storage.savePreparation([ogre, ada]);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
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

  it('shows immutable names and death state without editing controls for players', async () => {
    await createEditor();

    expect(element().querySelector('.dialog-notification-slot')).toBeNull();
    expect(element().querySelector('dialog app-notification')).not.toBeNull();
    expect(element().textContent).toContain('Ogre');
    expect(element().textContent).toContain('Ada');
    expect(element().textContent).toContain('Verstorben');
    expect(element().querySelectorAll('.player-group input')).toHaveLength(0);
    expect(
      element().querySelectorAll('.player-group .btn-outline-secondary'),
    ).toHaveLength(0);
  });

  it('closes from the top-right icon in the editor header', async () => {
    await createEditor();
    const closeButton = button('Bibliothekseditor schliessen');

    expect(closeButton.closest('header')).not.toBeNull();
    expect(closeButton.classList).toContain('btn-icon');
    expect(closeButton.getAttribute('title')).toBe(
      'Bibliothekseditor schliessen',
    );
    expect(closeButton.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(closeButton.textContent?.trim()).toBe('');

    closeButton.click();
    fixture.detectChanges();
    expect(element().querySelector('dialog')?.hasAttribute('open')).toBe(false);
  });

  it('previews participant and template HP changes and cancel leaves state unchanged', async () => {
    const state = storage.loadLibraryPreparationState()!;
    expect(
      storage.saveLibraryPreparationState({
        ...state,
        encounterTemplates: [
          {
            name: 'Lower Hall',
            monsters: [
              { name: 'OGRE', maxHitPoint: 10, status: 'Guard' },
              { name: 'Ogre', maxHitPoint: 15, status: 'Wounded' },
            ],
          },
        ],
      }),
    ).toBe(true);
    await createEditor();
    button('Bearbeiten').click();
    fixture.detectChanges();
    const input = element().querySelector(
      'input[type="number"]',
    ) as HTMLInputElement;
    input.value = '20';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    const form = element().querySelector('.hit-point-form') as HTMLFormElement;
    form.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();

    expect(element().textContent).toContain('Änderungen übernehmen?');
    expect(element().textContent).toContain('Lower Hall — OGRE #1');
    expect(element().textContent).toContain('10');
    expect(element().textContent).toContain('20');

    button('Abbrechen').click();
    fixture.detectChanges();
    expect(element().querySelector('.change-preview')).toBeNull();
    expect(storage.loadLibrary().monsters).toEqual([
      { name: 'Ogre', maxHitPoint: 10 },
    ]);
    expect(storage.loadCurrentCharacters(false)[0].maxHitPoint).toBe(10);
    expect(
      storage.loadLibraryPreparationState()?.encounterTemplates[0].monsters,
    ).toEqual([
      { name: 'OGRE', maxHitPoint: 10, status: 'Guard' },
      { name: 'Ogre', maxHitPoint: 15, status: 'Wounded' },
    ]);
  });

  it('commits the HP edit after confirmation and preserves individual current HP', async () => {
    const state = storage.loadLibraryPreparationState()!;
    expect(
      storage.saveLibraryPreparationState({
        ...state,
        encounterTemplates: [
          {
            name: 'Lower Hall',
            monsters: [
              { name: 'Ogre', maxHitPoint: 10, status: 'Guard' },
              { name: 'Ogre', maxHitPoint: 15, status: 'Wounded' },
            ],
          },
        ],
      }),
    ).toBe(true);
    await createEditor();
    button('Bearbeiten').click();
    fixture.detectChanges();
    const input = element().querySelector(
      'input[type="number"]',
    ) as HTMLInputElement;
    input.value = '20';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    element()
      .querySelector('.hit-point-form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    button('Änderungen speichern').click();
    fixture.detectChanges();

    expect(storage.loadLibrary().monsters).toEqual([
      { name: 'Ogre', maxHitPoint: 20 },
    ]);
    expect(storage.loadCurrentCharacters(false)[0]).toMatchObject({
      maxHitPoint: 20,
      currentHitPoint: 8,
    });
    expect(
      storage.loadLibraryPreparationState()?.encounterTemplates[0].monsters,
    ).toEqual([
      { name: 'Ogre', maxHitPoint: 20, status: 'Guard' },
      { name: 'Ogre', maxHitPoint: 15, status: 'Wounded' },
    ]);
    expect(element().querySelector('[role="status"]')?.textContent).toContain(
      'Ogre wurde aktualisiert.',
    );
  });

  it('requests confirmation when only template default HP values are affected', async () => {
    expect(storage.savePreparation([])).toBe(true);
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
    await createEditor();
    button('Bearbeiten').click();
    fixture.detectChanges();
    const input = element().querySelector(
      'input[type="number"]',
    ) as HTMLInputElement;
    input.value = '12';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    element()
      .querySelector('.hit-point-form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(element().textContent).toContain('Änderungen übernehmen?');
    expect(element().textContent).toContain('Lair — Ogre #1');
    expect(element().textContent).toContain('10');
    expect(element().textContent).toContain('12');
    expect(storage.loadLibrary().monsters[0].maxHitPoint).toBe(10);
  });

  it('names templates that prevent deleting a referenced monster', async () => {
    const state = storage.loadLibraryPreparationState()!;
    expect(
      storage.saveLibraryPreparationState({
        ...state,
        encounterTemplates: [
          {
            name: 'Lair',
            monsters: [{ name: 'Ogre', maxHitPoint: 10, status: '' }],
          },
        ],
      }),
    ).toBe(true);
    await createEditor();

    button('Ogre löschen').click();
    fixture.detectChanges();

    expect(element().textContent).toContain('Lair');
    expect(element().textContent).toContain(
      'wird noch in folgenden Vorlagen verwendet',
    );
    expect(element().querySelector('.change-preview')).toBeNull();
    expect(storage.loadLibrary().monsters).toEqual([
      { name: 'Ogre', maxHitPoint: 10 },
    ]);
  });

  it('previews and deletes prepared participants, retaining a dead-player name lock', async () => {
    await createEditor();
    button('Ada löschen').click();
    fixture.detectChanges();

    expect(element().textContent).toContain('LÖSCHVORSCHAU');
    expect(element().textContent).toContain('Ada');
    expect(element().textContent).toContain(
      'Vorbereitete Teilnehmer, die entfernt werden',
    );
    button('Eintrag löschen').click();
    fixture.detectChanges();

    expect(storage.loadLibrary().players).toEqual([
      { name: 'Borin', isAlive: true },
    ]);
    expect(storage.loadLibraryPreparationState()?.deceasedPlayerNames).toEqual([
      'ada',
    ]);
    expect(storage.loadLibraryPreparationState()?.preparation).toEqual([
      expect.objectContaining({ id: 'ogre-id' }),
    ]);
  });

  it('does not request confirmation when an HP edit has no affected participants', async () => {
    storage.savePreparation([]);
    await createEditor();
    button('Bearbeiten').click();
    fixture.detectChanges();
    const input = element().querySelector(
      'input[type="number"]',
    ) as HTMLInputElement;
    input.value = '12';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    element()
      .querySelector('.hit-point-form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(element().querySelector('.change-preview')).toBeNull();
    expect(storage.loadLibrary().monsters[0].maxHitPoint).toBe(12);
  });
});
