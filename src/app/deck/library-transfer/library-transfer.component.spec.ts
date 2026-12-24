import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Character } from '../../model/character.model';
import { CharacterService } from '../../shared/character.service';
import { CharacterStorageService } from '../../shared/character-storage.service';
import { NotificationService } from '../../shared/notification.service';
import { LibraryTransferComponent } from './library-transfer.component';

describe('LibraryTransferComponent', () => {
  let fixture: ComponentFixture<LibraryTransferComponent>;
  let characterService: CharacterService;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [LibraryTransferComponent],
    }).compileComponents();
    characterService = TestBed.inject(CharacterService);
    fixture = TestBed.createComponent(LibraryTransferComponent);
    fixture.componentRef.setInput('onFight', false);
    fixture.detectChanges();
  });

  afterEach(() => localStorage.clear());

  it('keeps library editing out of the expanded transfer section', () => {
    const element = fixture.nativeElement as HTMLElement;
    element
      .querySelector('.library-panel-toggle')
      ?.dispatchEvent(new Event('click'));
    fixture.detectChanges();

    expect(
      Array.from(element.querySelectorAll('.library-content button')).some(
        (button) => button.textContent?.trim() === 'Bibliothek bearbeiten',
      ),
    ).toBe(false);
  });

  it('locks transfer actions during combat', () => {
    fixture.componentRef.setInput('onFight', true);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    element
      .querySelector('.library-panel-toggle')
      ?.dispatchEvent(new Event('click'));
    fixture.detectChanges();

    expect(
      Array.from(
        element.querySelectorAll<HTMLButtonElement>('.library-content button'),
      ).find((button) => button.textContent?.includes('Demo-Daten erstellen'))
        ?.disabled,
    ).toBe(true);
  });

  it('closes the export dialog from its header icon', () => {
    const element = fixture.nativeElement as HTMLElement;
    element.querySelector<HTMLButtonElement>('.library-panel-toggle')?.click();
    fixture.detectChanges();
    Array.from(element.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.includes('Exportieren'))
      ?.click();
    fixture.detectChanges();

    const dialog = element.querySelector(
      '[aria-labelledby="library-export-title"]',
    );
    const closeButton = dialog?.querySelector<HTMLButtonElement>(
      '[aria-label="Exportfenster schliessen"]',
    );
    expect(closeButton?.closest('header')).not.toBeNull();
    expect(closeButton?.classList).toContain('btn-icon');
    expect(closeButton?.getAttribute('title')).toBe('Exportfenster schliessen');
    expect(
      closeButton?.querySelector('svg[aria-hidden="true"]'),
    ).not.toBeNull();
    expect(closeButton?.textContent?.trim()).toBe('');

    closeButton?.click();
    fixture.detectChanges();
    expect(
      element.querySelector('[aria-labelledby="library-export-title"]'),
    ).toBeNull();
  });

  it('offers the three demo-data variants and reports successful creation', () => {
    const element = fixture.nativeElement as HTMLElement;
    (
      element.querySelector('.library-panel-toggle') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    Array.from(element.querySelectorAll('button'))
      .find((button) => button.textContent?.includes('Demo-Daten erstellen'))
      ?.click();
    fixture.detectChanges();

    const dialog = element.querySelector('[aria-labelledby="demo-title"]');
    expect(dialog?.textContent).toContain('Nur Bibliothek');
    expect(dialog?.textContent).toContain('Bibliothek und Vorbereitung');
    expect(dialog?.textContent).toContain('Laufenden Demo-Kampf');
    Array.from(dialog?.querySelectorAll('button') ?? [])
      .find((button) => button.textContent?.includes('Nur Bibliothek'))
      ?.click();
    fixture.detectChanges();

    expect(element.querySelector('[aria-labelledby="demo-title"]')).toBeNull();
    expect(TestBed.inject(NotificationService).message()).toContain(
      '3 Spielerfiguren und 3 Monster',
    );
    expect(characterService.savedMonsters()).toHaveLength(3);
    expect(characterService.savedPlayers()).toHaveLength(3);
  });

  it('shows why a demo preparation is refused when participants already exist', () => {
    characterService.addCharacter(
      new Character('Already prepared', null, true),
    );
    const element = fixture.nativeElement as HTMLElement;
    (
      element.querySelector('.library-panel-toggle') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    Array.from(element.querySelectorAll('button'))
      .find((button) => button.textContent?.includes('Demo-Daten erstellen'))
      ?.click();
    fixture.detectChanges();
    const dialog = element.querySelector('[aria-labelledby="demo-title"]');
    Array.from(dialog?.querySelectorAll('button') ?? [])
      .find((button) =>
        button.textContent?.includes('Bibliothek und Vorbereitung'),
      )
      ?.click();
    fixture.detectChanges();

    expect(dialog?.querySelector('[role="alert"]')?.textContent).toContain(
      'Aufstellung leer',
    );
    expect(characterService.savedMonsters()).toEqual([]);
  });

  it('opens a YAML export with the saved library contents', () => {
    characterService.addCharacter(new Character('Goblin', 7, false));
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    (
      element.querySelector('.library-panel-toggle') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    (
      Array.from(element.querySelectorAll('button')).find((button) =>
        button.textContent?.includes('Exportieren'),
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    const exportDialog = element.querySelector<HTMLElement>(
      '[aria-labelledby="library-export-title"]',
    );
    const exportField =
      exportDialog?.querySelector<HTMLLabelElement>('.json-field');
    const exportText =
      exportDialog?.querySelector<HTMLTextAreaElement>('.json-text');
    expect(exportField?.textContent?.trim()).toBe('Exportinhalt');
    expect(exportField?.control).toBe(exportText);
    expect(exportText?.value).toContain('version: 1');
    expect(exportText?.value).toContain('Goblin');
  });

  it('shows invalid-import errors and a result report after a valid import', () => {
    const element = fixture.nativeElement as HTMLElement;
    (
      element.querySelector('.library-panel-toggle') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    (
      Array.from(element.querySelectorAll('button')).find((button) =>
        button.textContent?.includes('Importieren'),
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    const importDialog = element.querySelector<HTMLElement>(
      '[aria-labelledby="library-import-title"]',
    );

    const textarea =
      importDialog?.querySelector<HTMLTextAreaElement>('.json-text');
    expect(importDialog?.querySelector('.json-field')?.textContent).toContain(
      'Importdaten (JSON oder YAML)',
    );
    expect(textarea).not.toBeNull();
    if (!textarea) throw new Error('Missing import data field');
    textarea.value = '{broken';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (
      element.querySelector('.import-options button') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(textarea.getAttribute('aria-invalid')).toBe('true');
    expect(textarea.getAttribute('aria-describedby')).toBe(
      'library-import-error',
    );
    expect(element.querySelector('.import-error')?.textContent).toContain(
      'Syntaxfehler in Zeile 1',
    );

    textarea.value = JSON.stringify({
      version: 1,
      monsters: [{ name: 'Ork', maxHitPoint: 8 }],
      players: [],
    });
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    element
      .querySelectorAll<HTMLButtonElement>('.import-options button')[2]
      .click();
    fixture.detectChanges();

    expect(element.querySelector('[role="dialog"]')?.textContent).toContain(
      'Import abgeschlossen',
    );
    expect(element.querySelector('[role="dialog"]')?.textContent).toContain(
      'Ork',
    );
    expect(TestBed.inject(NotificationService).message()).toBe(
      'Import abgeschlossen.',
    );
    expect(characterService.savedMonsters()).toEqual([
      { name: 'Ork', maxHitPoint: 8 },
    ]);
    const reportClose = element.querySelector<HTMLButtonElement>(
      '[aria-labelledby="import-report-title"] [aria-label="Importbericht schliessen"]',
    );
    expect(reportClose?.closest('header')).not.toBeNull();
    expect(reportClose?.classList).toContain('btn-icon');
    expect(
      reportClose?.querySelector('svg[aria-hidden="true"]'),
    ).not.toBeNull();
    expect(reportClose?.textContent?.trim()).toBe('');
    reportClose?.click();
    fixture.detectChanges();
    expect(element.querySelector('[role="dialog"]')).toBeNull();
  });

  it('reports old and new values for imported library and participant updates', () => {
    characterService.addCharacter(new Character('Ogre', 10, false));
    const storage = TestBed.inject(CharacterStorageService);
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
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    element
      .querySelector('.library-panel-toggle')
      ?.dispatchEvent(new Event('click'));
    fixture.detectChanges();
    Array.from(element.querySelectorAll('button'))
      .find((button) => button.textContent?.includes('Importieren'))
      ?.click();
    fixture.detectChanges();
    const textarea = element.querySelector<HTMLTextAreaElement>(
      '.json-text',
    ) as HTMLTextAreaElement;
    textarea.value = JSON.stringify({
      monsters: [{ name: 'Ogre', maxHitPoint: 20 }],
      players: [],
    });
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    element
      .querySelectorAll<HTMLButtonElement>('.import-options button')[1]
      .click();
    fixture.detectChanges();

    const report = element.querySelector(
      '[aria-labelledby="import-report-title"]',
    );
    expect(report?.textContent).toContain('Aktualisierte Bibliothekseinträge');
    expect(report?.textContent).toContain(
      'Aktualisierte vorbereitete Teilnehmer',
    );
    expect(report?.textContent).toContain('Aktualisierte Vorlagen');
    expect(report?.textContent).toContain('Lair');
    expect(report?.textContent).toContain('10 → 20');
    expect(characterService.savedMonsters()).toEqual([
      { name: 'Ogre', maxHitPoint: 20 },
    ]);
    expect(characterService.characters()[0]).toMatchObject({
      maxHitPoint: 20,
      currentHitPoint: 20,
    });
  });

  it('reports added and removed templates for an explicit replace list', () => {
    const storage = TestBed.inject(CharacterStorageService);
    expect(storage.saveLibrary([{ name: 'Ogre', maxHitPoint: 10 }], [])).toBe(
      true,
    );
    const state = storage.loadLibraryPreparationState()!;
    expect(
      storage.saveLibraryPreparationState({
        ...state,
        encounterTemplates: [
          {
            name: 'Old Hall',
            monsters: [{ name: 'Ogre', maxHitPoint: 10, status: 'Guard' }],
          },
        ],
      }),
    ).toBe(true);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    element
      .querySelector('.library-panel-toggle')
      ?.dispatchEvent(new Event('click'));
    fixture.detectChanges();
    Array.from(element.querySelectorAll('button'))
      .find((button) => button.textContent?.includes('Importieren'))
      ?.click();
    fixture.detectChanges();
    const textarea = element.querySelector<HTMLTextAreaElement>(
      '.json-text',
    ) as HTMLTextAreaElement;
    textarea.value = JSON.stringify({
      monsters: [{ name: 'Ogre', maxHitPoint: 10 }],
      players: [],
      encounterTemplates: [
        {
          name: 'New Hall',
          monsters: [{ name: 'Ogre', maxHitPoint: 10, status: 'New guard' }],
        },
      ],
    });
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    element
      .querySelectorAll<HTMLButtonElement>('.import-options button')[2]
      .click();
    fixture.detectChanges();

    const report = element.querySelector(
      '[aria-labelledby="import-report-title"]',
    );
    expect(report?.textContent).toContain('Hinzugefügte Vorlagen');
    expect(report?.textContent).toContain('New Hall');
    expect(report?.textContent).toContain('Entfernte Vorlagen');
    expect(report?.textContent).toContain('Old Hall');
  });

  it('disables import and export while a combat is in progress', () => {
    localStorage.setItem('pnp-combat-active', 'true');
    fixture.componentRef.setInput('onFight', true);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    (
      element.querySelector('.library-panel-toggle') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    const actions = Array.from(
      element.querySelectorAll<HTMLButtonElement>('.library-action'),
    );
    expect(
      actions.find((button) => button.textContent?.includes('Exportieren'))
        ?.disabled,
    ).toBe(true);
    expect(
      actions.find((button) => button.textContent?.includes('Importieren'))
        ?.disabled,
    ).toBe(true);
    expect(characterService.exportLibrary('json')).toBe('');
  });
});
