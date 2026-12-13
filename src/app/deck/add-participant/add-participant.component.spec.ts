import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AddParticipantComponent } from './add-participant.component';
import { CharacterService } from '../../shared/character.service';

describe('AddParticipantComponent', () => {
  let fixture: ComponentFixture<AddParticipantComponent>;
  let characterService: CharacterService;

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  const createComponent = async (onFight: boolean) => {
    await TestBed.configureTestingModule({
      imports: [AddParticipantComponent],
    }).compileComponents();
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
    expect(addButton.disabled).toBeTrue();
    const tieInputs = element.querySelectorAll<HTMLInputElement>(
      '.tie-breakers input',
    );
    enterValue(tieInputs[0], '2');
    enterValue(tieInputs[1], '1');
    expect(addButton.disabled).toBeFalse();

    addButton.click();
    fixture.detectChanges();
    expect(
      characterService.characters().map((character) => character.name),
    ).toEqual(['Goblin', 'Aria']);
  });
});
