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
    element.querySelector('.library-panel-toggle')?.dispatchEvent(
      new Event('click'),
    );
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
    element.querySelector('.library-panel-toggle')?.dispatchEvent(
      new Event('click'),
    );
    fixture.detectChanges();

    expect(
      Array.from(element.querySelectorAll('.library-content button')).some(
        (button) => button.textContent?.trim() === 'Bibliothek bearbeiten',
      ),
    ).toBe(false);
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

    expect(
      element.querySelector<HTMLTextAreaElement>('.json-text')?.value,
    ).toContain('version: 1');
    expect(
      element.querySelector<HTMLTextAreaElement>('.json-text')?.value,
    ).toContain('Goblin');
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

    const textarea = element.querySelector<HTMLTextAreaElement>(
      '.json-text',
    ) as HTMLTextAreaElement;
    textarea.value = '{broken';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (
      element.querySelector('.import-options button') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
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
    element.querySelector('.library-panel-toggle')?.dispatchEvent(
      new Event('click'),
    );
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
    element.querySelectorAll<HTMLButtonElement>('.import-options button')[1].click();
    fixture.detectChanges();

    const report = element.querySelector('[aria-labelledby="import-report-title"]');
    expect(report?.textContent).toContain('Aktualisierte Bibliothekseinträge');
    expect(report?.textContent).toContain('Aktualisierte vorbereitete Teilnehmer');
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
