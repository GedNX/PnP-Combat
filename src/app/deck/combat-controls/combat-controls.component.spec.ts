import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CombatControlsComponent } from './combat-controls.component';
import { CombatService } from '../../shared/combat.service';

describe('CombatControlsComponent', () => {
  let fixture: ComponentFixture<CombatControlsComponent>;
  let combatService: CombatService;

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  const createComponent = async (onFight: boolean) => {
    await TestBed.configureTestingModule({
      imports: [CombatControlsComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(CombatControlsComponent);
    fixture.componentRef.setInput('onFight', onFight);
    fixture.componentRef.setInput('canStart', true);
    combatService = TestBed.inject(CombatService);
    fixture.detectChanges();
  };

  it('begins combat when the start button is selected', async () => {
    await createComponent(false);
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.btn-start')
      ?.click();
    fixture.detectChanges();

    expect(combatService.isOnCombat()).toBe(true);
    expect(localStorage.getItem('pnp-combat-active')).toBe('true');
  });

  it('ends an active combat', async () => {
    localStorage.setItem('pnp-combat-active', 'true');
    localStorage.setItem(
      'pnp-combat-session',
      JSON.stringify([
        {
          name: 'Aria',
          maxHitPoint: null,
          isPlayer: true,
          initiative: 12,
          id: 'aria-id',
        },
      ]),
    );
    await createComponent(true);
    (
      Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
      ).find((button) =>
        button.textContent?.includes('Kampf beenden'),
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    expect(combatService.isOnCombat()).toBe(false);
    expect(localStorage.getItem('pnp-combat-active')).toBe('false');
  });

  it('ignores the space key while a dialog or listbox is open', async () => {
    localStorage.setItem('pnp-combat-active', 'true');
    localStorage.setItem(
      'pnp-combat-session',
      JSON.stringify([
        {
          name: 'Aria',
          maxHitPoint: null,
          isPlayer: true,
          initiative: 12,
          id: 'aria-id',
        },
      ]),
    );
    localStorage.setItem(
      'pnp-combat-turn',
      JSON.stringify({ round: 1, activeId: 'aria-id' }),
    );
    await createComponent(true);
    const overlay = document.createElement('div');
    overlay.setAttribute('role', 'dialog');
    document.body.append(overlay);

    const event = new KeyboardEvent('keydown', {
      key: ' ',
      code: 'Space',
      bubbles: true,
      cancelable: true,
    });
    document.body.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(combatService.turnState()).toEqual({
      round: 1,
      activeId: 'aria-id',
    });
    overlay.remove();
  });
});
