import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Character } from '../../model/character.model';
import { CharacterService } from '../../shared/character.service';
import { CharacterStorageService } from '../../shared/character-storage.service';
import { NotificationService } from '../../shared/notification.service';
import { EncounterTemplatePickerComponent } from './encounter-template-picker.component';

describe('EncounterTemplatePickerComponent', () => {
  let fixture: ComponentFixture<EncounterTemplatePickerComponent>;
  let storage: CharacterStorageService;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const button = (label: string): HTMLButtonElement => {
    const result = Array.from(element().querySelectorAll('button')).find(
      (candidate) => candidate.textContent?.trim() === label,
    );
    if (!result) throw new Error(`Missing button: ${label}`);
    return result;
  };

  const createComponent = async (onFight = false): Promise<void> => {
    fixture = TestBed.createComponent(EncounterTemplatePickerComponent);
    fixture.componentRef.setInput('onFight', onFight);
    fixture.detectChanges();
  };

  const chooseTemplate = (name: string): void => {
    const choice = Array.from(
      element().querySelectorAll<HTMLButtonElement>('.template-item'),
    ).find((candidate) => candidate.textContent?.includes(name));
    if (!choice) throw new Error(`Missing template: ${name}`);
    choice.click();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [EncounterTemplatePickerComponent],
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
    expect(
      storage.savePreparation([
        new Character('Ada', null, true, null, null, 'ada-id'),
        new Character('Ogre', 24, false, null, 2, 'ogre-id'),
      ]),
    ).toBe(true);
    const state = storage.loadLibraryPreparationState()!;
    expect(
      storage.saveLibraryPreparationState({
        ...state,
        encounterTemplates: [
          {
            name: 'Goblin Camp',
            monsters: [{ name: 'Goblin', maxHitPoint: 5, status: 'Guard' }],
          },
          {
            name: 'Ogre Cave',
            monsters: [{ name: 'Ogre', maxHitPoint: 32, status: 'Sleeping' }],
          },
        ],
      }),
    ).toBe(true);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
  });

  it('searches templates and cancels the replacement preview without changes', async () => {
    await createComponent();
    button('Kampfvorlage auswählen …').click();
    fixture.detectChanges();

    const search =
      element().querySelector<HTMLInputElement>('.template-search')!;
    search.value = 'goblin';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(element().querySelectorAll('.template-item')).toHaveLength(1);
    expect(element().querySelector('.template-item')?.textContent).toContain(
      'Goblin Camp',
    );

    search.value = 'unknown';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(element().querySelector('.template-item')).toBeNull();
    expect(element().querySelector('.template-empty')?.textContent).toContain(
      'Keine passenden Kampfvorlagen.',
    );

    search.value = 'goblin';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    chooseTemplate('Goblin Camp');
    const preview = element().querySelector('.template-confirmation');
    expect(preview?.textContent).toContain('Ogre');
    expect(preview?.textContent).toContain('Goblin');
    expect(preview?.textContent).toContain(
      'Spielerfiguren bleiben unverändert',
    );
    expect(preview?.textContent).not.toContain('Ada');
    expect(
      storage
        .loadLibraryPreparationState()
        ?.preparation.map(({ name }) => name),
    ).toEqual(['Ada', 'Ogre']);

    button('Abbrechen').click();
    fixture.detectChanges();
    expect(
      element().querySelector<HTMLDialogElement>('.template-confirmation')
        ?.open,
    ).toBe(false);
    expect(element().querySelector('#load-encounter-title')).toBeNull();
    expect(
      storage
        .loadLibraryPreparationState()
        ?.preparation.map(({ name }) => name),
    ).toEqual(['Ada', 'Ogre']);
  });

  it('replaces monsters only after confirmation and retains players', async () => {
    await createComponent();
    button('Kampfvorlage auswählen …').click();
    fixture.detectChanges();
    chooseTemplate('Goblin Camp');
    const oldIds = storage
      .loadLibraryPreparationState()!
      .preparation.map(({ id }) => id);

    button('Monster ersetzen').click();
    fixture.detectChanges();

    const participants = TestBed.inject(CharacterService).characters();
    expect(participants).toHaveLength(2);
    expect(participants.find(({ isPlayer }) => isPlayer)).toMatchObject({
      id: 'ada-id',
      name: 'Ada',
      isPlayer: true,
    });
    expect(participants.find(({ name }) => name === 'Goblin')).toMatchObject({
      name: 'Goblin',
      maxHitPoint: 5,
      currentHitPoint: 5,
      initiative: -1,
      status: 'Guard',
    });
    expect(oldIds).toContain('ada-id');
    expect(oldIds).not.toContain(
      participants.find(({ name }) => name === 'Goblin')?.id,
    );
    expect(storage.loadLibraryPreparationState()?.preparation).toHaveLength(2);
    expect(TestBed.inject(NotificationService).message()).toBe(
      'Kampfvorlage geladen.',
    );
  });

  it('does not commit a stale confirmation over newer preparation', async () => {
    await createComponent();
    button('Kampfvorlage auswählen …').click();
    fixture.detectChanges();
    chooseTemplate('Goblin Camp');
    expect(
      storage.savePreparation([
        new Character('Borin', null, true, null, null, 'borin-id'),
      ]),
    ).toBe(true);

    button('Monster ersetzen').click();
    fixture.detectChanges();

    expect(element().textContent).toContain('zwischenzeitlich geändert');
    expect(
      storage
        .loadLibraryPreparationState()
        ?.preparation.map(({ name }) => name),
    ).toEqual(['Borin']);
  });

  it('disables the picker during combat', async () => {
    await createComponent(true);

    expect(button('Kampfvorlage auswählen …').disabled).toBe(true);
    expect(element().querySelector('.template-menu')).toBeNull();
  });

  it('shows an empty state when no templates are stored', async () => {
    const state = storage.loadLibraryPreparationState()!;
    expect(
      storage.saveLibraryPreparationState({ ...state, encounterTemplates: [] }),
    ).toBe(true);
    await createComponent();
    button('Kampfvorlage auswählen …').click();
    fixture.detectChanges();

    expect(element().querySelector('.template-item')).toBeNull();
    expect(element().querySelector('.template-empty')?.textContent).toContain(
      'Keine Kampfvorlagen gespeichert.',
    );
  });
});
