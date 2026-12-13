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
    fixture.detectChanges();
  });

  afterEach(() => localStorage.clear());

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

  it('shows an error for an invalid import and closes after a valid import', () => {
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

    expect(element.querySelector('[role="dialog"]')).toBeNull();
    expect(characterService.savedMonsters()).toEqual([
      { name: 'Ork', maxHitPoint: 8 },
    ]);
  });
});
