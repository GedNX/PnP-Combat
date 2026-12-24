import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Character } from '../../model/character.model';
import { CharacterService } from '../../shared/character.service';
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

  it('offers the editor in the expanded library section', () => {
    const editRequested = vi.fn();
    fixture.componentInstance.editRequested.subscribe(editRequested);
    const element = fixture.nativeElement as HTMLElement;
    element
      .querySelector('.library-panel-toggle')
      ?.dispatchEvent(new Event('click'));
    fixture.detectChanges();

    const editButton = Array.from(
      element.querySelectorAll<HTMLButtonElement>('.library-content button'),
    ).find((button) => button.textContent?.trim() === 'Bibliothek bearbeiten');
    expect(editButton).toBeTruthy();
    editButton!.click();
    expect(editRequested).toHaveBeenCalledOnce();
  });

  it('hides the editor action during combat', () => {
    fixture.componentRef.setInput('onFight', true);
    fixture.detectChanges();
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
    expect(
      Array.from(
        element.querySelectorAll<HTMLButtonElement>('.library-content button'),
      ).find((button) => button.textContent?.includes('Demo-Daten erstellen'))
        ?.disabled,
    ).toBe(true);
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
    expect(element.querySelector('[role="status"]')?.textContent).toContain(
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
      'ungültig',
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
    expect(characterService.savedMonsters()).toEqual([
      { name: 'Ork', maxHitPoint: 8 },
    ]);
    Array.from(element.querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === 'Schliessen')
      ?.click();
    fixture.detectChanges();
    expect(element.querySelector('[role="dialog"]')).toBeNull();
  });

  it('reports old and new values for imported library and participant updates', () => {
    characterService.addCharacter(new Character('Ogre', 10, false));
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
    expect(report?.textContent).toContain('10 → 20');
    expect(characterService.savedMonsters()).toEqual([
      { name: 'Ogre', maxHitPoint: 20 },
    ]);
    expect(characterService.characters()[0]).toMatchObject({
      maxHitPoint: 20,
      currentHitPoint: 20,
    });
  });
});
