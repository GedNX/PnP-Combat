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
      { name: 'Aria', maxHitPoint: null },
      { name: 'Borin', maxHitPoint: 12 },
    ]);
    fixture.detectChanges();
  });

  it('filters entries by search and sorts by hit points', () => {
    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.library-trigger') as HTMLButtonElement).click();
    fixture.detectChanges();

    const search = element.querySelector('.library-search') as HTMLInputElement;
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

  it('hides already participating players and emits the selected template', () => {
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
    expect(buttons.some((button) => button.textContent?.includes('Aria'))).toBe(
      false,
    );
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
