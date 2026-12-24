import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Character } from '../../model/character.model';
import { LibraryPickerComponent } from './library-picker.component';

describe('LibraryPickerComponent', () => {
  let fixture: ComponentFixture<LibraryPickerComponent>;
  let component: LibraryPickerComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibraryPickerComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(LibraryPickerComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('onFight', false);
    fixture.componentRef.setInput('characters', [
      new Character('Aria', null, true),
    ]);
    fixture.componentRef.setInput('savedMonsters', [
      { name: 'Troll', maxHitPoint: 30 },
      { name: 'Goblin', maxHitPoint: 7 },
    ]);
    fixture.componentRef.setInput('savedPlayers', [
      { name: 'Aria', isAlive: true },
      { name: 'Borin', isAlive: true },
      { name: 'Cara', isAlive: false },
    ]);
    fixture.detectChanges();
  });

  it('filters entries by search and sorts by hit points', () => {
    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.library-trigger') as HTMLButtonElement).click();
    fixture.detectChanges();

    const search = element.querySelector('.library-search') as HTMLInputElement;
    const searchLabel = element.querySelector<HTMLLabelElement>(
      '.library-search-field',
    );
    expect(searchLabel?.textContent?.trim()).toBe('Teilnehmer suchen');
    expect(searchLabel?.control).toBe(search);
    search.value = 'gob';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(element.querySelectorAll('.library-item').length).toBe(1);
    expect(element.querySelector('.library-item')?.textContent).toContain(
      'Goblin',
    );

    search.value = '';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const sortButton = Array.from(
      element.querySelectorAll('.library-sort button'),
    ).find((button) => button.textContent?.includes('TP')) as HTMLButtonElement;
    sortButton.click();
    fixture.detectChanges();
    const monsters = Array.from(
      element.querySelectorAll(
        '.library-menu section:first-of-type .library-item span',
      ),
    );
    expect(monsters.map((button) => button.textContent?.trim())).toEqual([
      'Goblin',
      'Troll',
    ]);
  });

  it('shows but disables participating and dead players', () => {
    const element = fixture.nativeElement as HTMLElement;
    let selected:
      | {
          type: 'monster' | 'player';
          name: string;
        }
      | undefined;
    component.picked.subscribe((value) => (selected = value));

    (element.querySelector('.library-trigger') as HTMLButtonElement).click();
    fixture.detectChanges();
    const buttons = Array.from(element.querySelectorAll('.library-item'));
    const participatingPlayer = buttons.find((button) =>
      button.textContent?.includes('Aria'),
    ) as HTMLButtonElement;
    expect(participatingPlayer).toBeDefined();
    expect(participatingPlayer.disabled).toBe(true);
    expect(participatingPlayer.textContent).toContain('Bereits hinzugefügt');
    participatingPlayer.click();
    fixture.detectChanges();
    expect(selected).toBeUndefined();

    const deadPlayer = buttons.find((button) =>
      button.textContent?.includes('Cara'),
    ) as HTMLButtonElement;
    expect(deadPlayer).toBeDefined();
    expect(deadPlayer.disabled).toBe(true);
    expect(deadPlayer.textContent).toContain('Tot');
    (
      buttons.find((button) =>
        button.textContent?.includes('Goblin'),
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    expect(selected).toEqual({ type: 'monster', name: 'Goblin' });
    expect(element.querySelector('.library-menu')).toBeNull();
  });
});
