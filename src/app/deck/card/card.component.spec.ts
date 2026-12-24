import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component, computed, inject, input } from '@angular/core';
import { By } from '@angular/platform-browser';

import { CardComponent } from './card.component';
import { CharacterService } from '../../shared/character.service';

@Component({
  standalone: true,
  imports: [CardComponent],
  template:
    '@if (character(); as participant) { <app-card [character]="participant" /> }',
})
class CardTestHostComponent {
  readonly name = input.required<string>();
  private readonly characterService = inject(CharacterService);
  readonly character = computed(() =>
    this.characterService
      .characters()
      .find((character) => character.name === this.name()),
  );
}

describe('CardComponent', () => {
  let component: CardComponent;
  let fixture: ComponentFixture<CardTestHostComponent>;
  let characterService: CharacterService;

  const createCard = async (name: string) => {
    await TestBed.configureTestingModule({
      imports: [CardTestHostComponent],
    }).compileComponents();
    characterService = TestBed.inject(CharacterService);
    fixture = TestBed.createComponent(CardTestHostComponent);
    fixture.componentRef.setInput('name', name);
    fixture.detectChanges();
    component = fixture.debugElement.query(
      By.directive(CardComponent),
    ).componentInstance;
  };

  const element = () => fixture.nativeElement as HTMLElement;
  const confirmationDialog = () =>
    element().querySelector(
      'app-confirmation-dialog dialog',
    ) as HTMLDialogElement;
  const confirmationMessage = () =>
    element()
      .querySelector('.confirmation-message')
      ?.textContent?.replace(/\s+/g, ' ')
      .trim();
  const confirmationCharacter = () =>
    element().querySelector('.confirmation-character');
  const confirmationDescription = () =>
    (confirmationDialog().getAttribute('aria-describedby') ?? '')
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent?.trim())
      .join(' ');
  const editor = () => element().querySelector('.initiative-editor');
  const editorInputs = () =>
    Array.from(editor()?.querySelectorAll('input') ?? []) as HTMLInputElement[];
  const typeInto = (input: HTMLInputElement, value: string) => {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const changeInto = (
    input: HTMLInputElement | HTMLTextAreaElement,
    value: string,
  ) => {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const pressEnter = (input: HTMLInputElement) => {
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    );
    fixture.detectChanges();
  };
  const openEditor = () => {
    (element().querySelector('.initiative-chip') as HTMLButtonElement).click();
    fixture.detectChanges();
  };
  const clickDone = () => {
    (editor()?.querySelector('.edit-done') as HTMLButtonElement).click();
    fixture.detectChanges();
  };
  const createCombatCard = async (name: string, characters: object[]) => {
    localStorage.setItem('pnp-combat-active', 'true');
    localStorage.setItem('pnp-combat-session', JSON.stringify(characters));
    await createCard(name);
  };

  const answerDialog = async (returnValue: string) => {
    confirmationDialog().close(returnValue);
    await Promise.resolve();
    fixture.detectChanges();
  };

  const escapeDialog = async () => {
    confirmationDialog().dispatchEvent(
      new Event('cancel', { cancelable: true }),
    );
    await answerDialog('');
  };

  const originalShowModal = Object.getOwnPropertyDescriptor(
    HTMLDialogElement.prototype,
    'showModal',
  );
  const originalClose = Object.getOwnPropertyDescriptor(
    HTMLDialogElement.prototype,
    'close',
  );

  beforeEach(() => {
    localStorage.clear();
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
  });

  afterEach(() => {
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

  it('should create', async () => {
    localStorage.setItem(
      'pnp-combat-preparation',
      JSON.stringify([
        { name: 'Aria', maxHitPoint: null, isPlayer: true, initiative: -1 },
      ]),
    );
    await createCard('Aria');
    expect(component).toBeTruthy();
  });

  it('updates the displayed hit points after a service change outside the card', async () => {
    await createCombatCard('Goblin', [
      {
        name: 'Goblin',
        maxHitPoint: 7,
        currentHitPoint: 7,
        isPlayer: false,
        initiative: 10,
        monsterNumber: 1,
      },
    ]);
    const goblin = characterService.characters()[0];

    characterService.applyDamage(goblin, 3);
    fixture.detectChanges();

    expect(element().querySelector('.hp strong')?.textContent?.trim()).toBe(
      '4',
    );
  });

  describe('preparation fields', () => {
    beforeEach(async () => {
      localStorage.setItem(
        'pnp-combat-preparation',
        JSON.stringify([
          {
            name: 'Goblin',
            maxHitPoint: 7,
            currentHitPoint: 5,
            isPlayer: false,
            initiative: -1,
            monsterNumber: 1,
          },
        ]),
      );
      await createCard('Goblin');
    });

    it('saves max hit points, initiative, and status on change', () => {
      const maxHitPoints = element().querySelector(
        '.fields input',
      ) as HTMLInputElement;
      changeInto(maxHitPoints, '12');

      const initiative = element().querySelectorAll(
        '.fields input',
      )[1] as HTMLInputElement;
      changeInto(initiative, '9');

      const status = element().querySelector(
        '.status-field textarea',
      ) as HTMLTextAreaElement;
      changeInto(status, 'Vergiftet');

      const goblin = characterService.characters()[0];
      expect(goblin.maxHitPoint).toBe(12);
      expect(goblin.currentHitPoint).toBe(12);
      expect(goblin.initiative).toBe(9);
      expect(goblin.status).toBe('Vergiftet');
    });

    it('saves initiative immediately on input without waiting for change', () => {
      const initiative = element().querySelectorAll(
        '.fields input',
      )[1] as HTMLInputElement;
      initiative.value = '9';
      initiative.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      expect(characterService.characters()[0].initiative).toBe(9);
      expect(initiative.value).toBe('9');
    });

    it('does not save an unchanged initiative while typing', () => {
      characterService.setInitiative(characterService.characters()[0], 12);
      fixture.detectChanges();
      const saveInitiative = vi.spyOn(characterService, 'setInitiative');
      const initiative = element().querySelectorAll(
        '.fields input',
      )[1] as HTMLInputElement;
      initiative.value = '12';
      initiative.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      expect(saveInitiative).not.toHaveBeenCalled();
      expect(initiative.value).toBe('12');
    });

    it('clears a previously valid initiative when an invalid value is received', () => {
      characterService.setInitiative(characterService.characters()[0], 12);
      fixture.detectChanges();

      component.setInitiative({
        target: { value: 'not-a-number' },
      } as unknown as Event);
      fixture.detectChanges();

      expect(characterService.characters()[0].initiative).toBe(-1);
    });

    it('does not save an invalid empty monster hit point value', () => {
      const maxHitPoints = element().querySelector(
        '.fields input',
      ) as HTMLInputElement;
      changeInto(maxHitPoints, '');

      expect(characterService.characters()[0].maxHitPoint).toBe(7);
      expect(characterService.characters()[0].currentHitPoint).toBe(5);
      expect(maxHitPoints.value).toBe('7');
    });

    it('restores max hit points when the zero-TP death confirmation is canceled', async () => {
      const maxHitPoints = element().querySelector(
        '.fields input',
      ) as HTMLInputElement;
      changeInto(maxHitPoints, '0');

      expect(confirmationDialog().open).toBe(true);
      expect(confirmationMessage()).toBe(
        'Soll Goblin mit 0 maximalen Trefferpunkten als tot markiert werden?',
      );
      expect(confirmationCharacter()?.tagName).toBe('STRONG');
      expect(confirmationCharacter()?.textContent?.trim()).toBe('Goblin');
      expect(confirmationDescription()).toBe(confirmationMessage());
      expect(characterService.characters()[0].maxHitPoint).toBe(7);
      expect(characterService.characters()[0].currentHitPoint).toBe(5);
      expect(maxHitPoints.value).toBe('7');

      await answerDialog('cancel');

      expect(characterService.characters()[0].maxHitPoint).toBe(7);
      expect(characterService.characters()[0].currentHitPoint).toBe(5);
      expect(maxHitPoints.value).toBe('7');
    });

    it('sets max and current hit points to zero after confirmation', async () => {
      const maxHitPoints = element().querySelector(
        '.fields input',
      ) as HTMLInputElement;
      changeInto(maxHitPoints, '0');
      await answerDialog('confirm');

      expect(characterService.characters()[0].maxHitPoint).toBe(0);
      expect(characterService.characters()[0].currentHitPoint).toBe(0);
      expect(maxHitPoints.value).toBe('0');
    });

    it('keeps a cleared initiative at the unset sentinel', () => {
      characterService.setInitiative(characterService.characters()[0], 12);
      fixture.detectChanges();
      const initiative = element().querySelectorAll(
        '.fields input',
      )[1] as HTMLInputElement;
      initiative.value = '';
      initiative.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      expect(characterService.characters()[0].initiative).toBe(-1);
      expect(initiative.value).toBe('');
    });

    it('refreshes field values when the participant changes externally', () => {
      characterService.configureHitPoints(characterService.characters()[0], 14);
      fixture.detectChanges();

      expect(
        (element().querySelector('.fields input') as HTMLInputElement).value,
      ).toBe('14');
    });
  });

  describe('initiative editor in combat', () => {
    beforeEach(async () => {
      localStorage.setItem('pnp-combat-active', 'true');
      localStorage.setItem(
        'pnp-combat-session',
        JSON.stringify([
          {
            name: 'Aria',
            maxHitPoint: null,
            isPlayer: true,
            initiative: 15,
            dexterityModifier: null,
          },
          {
            name: 'Goblin',
            maxHitPoint: 7,
            currentHitPoint: 7,
            isPlayer: false,
            initiative: 10,
            monsterNumber: 1,
          },
        ]),
      );
      await createCard('Goblin');
      openEditor();
    });

    it('applies a conflict-free initiative with Enter and re-sorts', () => {
      const [initiative] = editorInputs();
      typeInto(initiative, '20');
      pressEnter(initiative);

      expect(editor()).toBeNull();
      expect(
        characterService.characters().map((character) => character.name),
      ).toEqual(['Goblin', 'Aria']);
    });

    it('keeps the editor open on Enter and Fertig while a tie lacks dexterity values', () => {
      const [initiative] = editorInputs();
      typeInto(initiative, '15');

      pressEnter(initiative);
      expect(editor()).not.toBeNull();
      expect(
        element().querySelector('.editor-conflict')?.textContent,
      ).toContain('Aria');

      clickDone();
      expect(editor()).not.toBeNull();

      const [, ownDexterity] = editorInputs();
      typeInto(ownDexterity, '3');
      clickDone();
      expect(editor()).not.toBeNull();
      expect(
        characterService
          .characters()
          .find((character) => character.name === 'Goblin')?.initiative,
      ).toBe(10);
    });

    it('applies the tie once all dexterity modifiers are filled in', () => {
      const [initiative] = editorInputs();
      typeInto(initiative, '15');
      const [, ownDexterity, ariaDexterity] = editorInputs();
      typeInto(ownDexterity, '3');
      typeInto(ariaDexterity, '1');
      clickDone();

      expect(editor()).toBeNull();
      expect(
        characterService
          .characters()
          .map((character) => [character.name, character.dexterityModifier]),
      ).toEqual([
        ['Goblin', 3],
        ['Aria', 1],
      ]);
    });

    it('rejects an empty initiative', () => {
      const [initiative] = editorInputs();
      typeInto(initiative, '');
      pressEnter(initiative);

      expect(editor()).not.toBeNull();
      expect(element().querySelector('.editor-conflict')).not.toBeNull();
    });

    it('updates the initiative model and reports a negative value on submit', () => {
      const [initiative] = editorInputs();
      typeInto(initiative, '-1');
      clickDone();

      expect(editor()).not.toBeNull();
      expect(
        element().querySelector('.editor-conflict')?.textContent,
      ).toContain('Initiative muss eine Zahl ab 0 sein.');
    });

    it('discards the draft with Escape', () => {
      const [initiative] = editorInputs();
      typeInto(initiative, '15');
      initiative.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
      fixture.detectChanges();

      expect(editor()).toBeNull();
      expect(
        characterService
          .characters()
          .find((character) => character.name === 'Goblin')?.initiative,
      ).toBe(10);
    });
  });

  describe('combat card header', () => {
    it('places the monster title before its initiative metadata', async () => {
      await createCombatCard('Goblin', [
        {
          name: 'Goblin',
          maxHitPoint: 7,
          currentHitPoint: 7,
          isPlayer: false,
          initiative: 10,
          monsterNumber: 1,
        },
      ]);

      const cardTitle = element().querySelector('.card-title')!;
      const cardMeta = cardTitle.querySelector('.card-meta')!;
      expect(cardTitle.firstElementChild?.tagName).toBe('H3');
      expect(cardTitle.lastElementChild).toBe(cardMeta);
      expect(cardMeta.querySelector('.initiative-chip')).not.toBeNull();
      expect(cardMeta.querySelector('.player-state-control')).toBeNull();
    });

    it('toggles a living participant between fleeing and returning', async () => {
      await createCombatCard('Aria', [
        {
          name: 'Aria',
          isPlayer: true,
          initiative: 15,
          playerState: 'normal',
        },
      ]);
      const participant = characterService.characters()[0];
      const setFled = vi.spyOn(characterService, 'setFled');

      const fleeButton = () =>
        element().querySelector<HTMLButtonElement>('.flee-toggle')!;
      expect(fleeButton().textContent?.trim()).toBe('Fliehen');
      expect(fleeButton().classList).toContain('btn');
      expect(fleeButton().classList).toContain('btn-secondary');
      expect(
        fleeButton().querySelector('svg')?.getAttribute('aria-hidden'),
      ).toBe('true');
      expect(fleeButton().parentElement).toBe(
        element().querySelector('article'),
      );

      fleeButton().click();
      fixture.detectChanges();

      expect(setFled).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ id: participant.id }),
        true,
      );
      expect(element().querySelector('.fled-badge')?.textContent?.trim()).toBe(
        'Geflüchtet',
      );
      expect(
        element().querySelector('.status-field .fled-badge'),
      ).not.toBeNull();
      expect(element().querySelector('.card-meta .fled-badge')).toBeNull();
      expect(fleeButton().textContent?.trim()).toBe('Zurückkehren');

      fleeButton().click();
      fixture.detectChanges();

      expect(setFled).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ id: participant.id }),
        false,
      );
      expect(element().querySelector('.fled-badge')).toBeNull();
      expect(fleeButton().textContent?.trim()).toBe('Fliehen');
    });

    it('places a monster flee button in the same card area and allows it to return', async () => {
      await createCombatCard('Goblin', [
        {
          name: 'Goblin',
          maxHitPoint: 7,
          currentHitPoint: 7,
          isPlayer: false,
          initiative: 10,
          monsterNumber: 1,
        },
      ]);

      const fleeButton = () =>
        element().querySelector<HTMLButtonElement>('.flee-toggle')!;
      expect(fleeButton().textContent?.trim()).toBe('Fliehen');
      expect(fleeButton().parentElement).toBe(
        element().querySelector('article'),
      );

      fleeButton().click();
      fixture.detectChanges();
      expect(fleeButton().textContent?.trim()).toBe('Zurückkehren');

      fleeButton().click();
      fixture.detectChanges();
      expect(fleeButton().textContent?.trim()).toBe('Fliehen');
    });

    it('does not offer fleeing to a dead participant', async () => {
      await createCombatCard('Aria', [
        {
          name: 'Aria',
          isPlayer: true,
          initiative: 15,
          playerState: 'dead',
        },
      ]);

      expect(element().querySelector('.flee-toggle')).toBeNull();
    });
  });

  describe('monster hit point controls in combat', () => {
    it('associates a visible label with the damage amount field', async () => {
      await createCombatCard('Goblin', [
        {
          name: 'Goblin',
          maxHitPoint: 7,
          currentHitPoint: 7,
          isPlayer: false,
          initiative: 10,
          monsterNumber: 1,
        },
      ]);
      const damageField =
        element().querySelector<HTMLLabelElement>('.damage-field');
      const damageInput = damageField?.querySelector('input');

      expect(damageField?.textContent?.trim()).toBe('TP-Betrag');
      expect(damageField?.control).toBe(damageInput);
      expect(
        element().querySelector('.damage-row .btn-danger svg'),
      ).not.toBeNull();
      expect(
        element().querySelector('.damage-row .btn-success svg'),
      ).not.toBeNull();
    });
  });

  describe('player state in combat', () => {
    it('shows player state controls without hit point fields', async () => {
      await createCombatCard('Aria', [
        {
          name: 'Aria',
          maxHitPoint: 10,
          currentHitPoint: 0,
          isPlayer: true,
          initiative: 15,
          playerState: 'dying',
        },
      ]);

      expect(
        element()
          .querySelector('.state-badge.dying')
          ?.getAttribute('aria-label'),
      ).toBe('Sterbend');
      expect(
        element().querySelector('.state-badge.dying')?.getAttribute('title'),
      ).toBe('Sterbend');
      expect(element().querySelector('.player-state-label')).toBeNull();
      expect(
        element().querySelector('.player-state-control select'),
      ).not.toBeNull();
      const card = element().querySelector('.participant-card')!;
      const stateControl = card.querySelector('.player-state-control')!;
      const fleeButton = card.querySelector('.flee-toggle');
      expect(stateControl.parentElement).toBe(card);
      expect(stateControl.previousElementSibling).toBe(
        card.querySelector('.card-head'),
      );
      expect(stateControl.nextElementSibling).toBe(fleeButton);
      expect(
        stateControl.querySelector('select')?.getAttribute('aria-label'),
      ).toBe('Zustand von Aria');
      expect(element().querySelector('.hp')).toBeNull();
      expect(element().querySelector('.damage-row')).toBeNull();
      expect(
        (element().querySelector('.initiative-chip') as HTMLButtonElement)
          .disabled,
      ).toBe(false);
      expect(
        (
          element().querySelector(
            '.status-field textarea',
          ) as HTMLTextAreaElement
        ).disabled,
      ).toBe(false);
      expect(element().querySelector('.participant-card.dying')).not.toBeNull();
      expect(characterService.characters()[0].maxHitPoint).toBeNull();
    });

    it('restores player state when modal death confirmation is canceled', async () => {
      await createCombatCard('Aria', [
        {
          name: 'Aria',
          isPlayer: true,
          initiative: 15,
          playerState: 'dying',
        },
        {
          name: 'Goblin',
          maxHitPoint: 7,
          currentHitPoint: 7,
          isPlayer: false,
          initiative: 10,
          monsterNumber: 1,
        },
      ]);
      const select = element().querySelector(
        '.player-state-control select',
      ) as HTMLSelectElement;

      select.value = 'stable';
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      expect(
        characterService
          .characters()
          .find((character) => character.name === 'Aria')?.playerState,
      ).toBe('stable');
      expect(element().querySelector('.player-state-label')).toBeNull();
      expect(select.value).toBe('stable');

      select.value = 'dead';
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      expect(confirmationDialog().open).toBe(true);
      expect(confirmationMessage()).toBe(
        'Soll Aria endgültig als tot markiert werden? Dieser Schritt kann in der Anwendung nicht rückgängig gemacht werden.',
      );
      expect(confirmationCharacter()?.tagName).toBe('STRONG');
      expect(confirmationCharacter()?.textContent?.trim()).toBe('Aria');
      expect(confirmationDescription()).toBe(confirmationMessage());
      expect(select.value).toBe('stable');
      expect(
        characterService
          .characters()
          .find((character) => character.name === 'Aria')?.playerState,
      ).toBe('stable');

      await escapeDialog();
      expect(select.value).toBe('stable');
      expect(
        characterService
          .characters()
          .find((character) => character.name === 'Aria')?.playerState,
      ).toBe('stable');
    });

    it('marks a player dead after modal confirmation and prevents reactivation', async () => {
      await createCombatCard('Aria', [
        {
          name: 'Aria',
          isPlayer: true,
          initiative: 15,
          playerState: 'stable',
        },
        {
          name: 'Goblin',
          maxHitPoint: 7,
          currentHitPoint: 7,
          isPlayer: false,
          initiative: 10,
          monsterNumber: 1,
        },
      ]);
      const select = element().querySelector(
        '.player-state-control select',
      ) as HTMLSelectElement;

      select.value = 'dead';
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      expect(confirmationDialog().open).toBe(true);

      await answerDialog('confirm');

      expect(
        characterService
          .characters()
          .find((character) => character.name === 'Aria')?.playerState,
      ).toBe('dead');
      expect(select.disabled).toBe(true);
      select.value = 'stable';
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      expect(
        characterService
          .characters()
          .find((character) => character.name === 'Aria')?.playerState,
      ).toBe('dead');
    });

    it('does not apply player death if the participant state changed while confirming', async () => {
      await createCombatCard('Aria', [
        {
          name: 'Aria',
          isPlayer: true,
          initiative: 15,
          playerState: 'stable',
        },
      ]);
      const select = element().querySelector(
        '.player-state-control select',
      ) as HTMLSelectElement;

      select.value = 'dead';
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      characterService.setPlayerState(
        characterService.characters()[0],
        'normal',
      );
      await answerDialog('confirm');

      expect(characterService.characters()[0].playerState).toBe('normal');
    });

    it('locks a dead monster except for status notes and rejects direct healing', async () => {
      await createCombatCard('Goblin', [
        {
          name: 'Goblin',
          maxHitPoint: 7,
          currentHitPoint: 0,
          isPlayer: false,
          initiative: 10,
          monsterNumber: 1,
        },
      ]);

      expect(
        element()
          .querySelector('.state-badge.dead')
          ?.getAttribute('aria-label'),
      ).toBe('Tot');
      expect(
        element().querySelector('.state-badge.dead')?.getAttribute('title'),
      ).toBe('Tot');
      expect(
        (element().querySelector('.damage-row input') as HTMLInputElement)
          .disabled,
      ).toBe(true);
      expect(
        (element().querySelector('.btn-danger') as HTMLButtonElement).disabled,
      ).toBe(true);
      expect(
        (element().querySelector('.btn-success') as HTMLButtonElement).disabled,
      ).toBe(true);
      expect(
        (element().querySelector('.initiative-chip') as HTMLButtonElement)
          .disabled,
      ).toBe(true);
      expect(
        (
          element().querySelector(
            '.status-field textarea',
          ) as HTMLTextAreaElement
        ).disabled,
      ).toBe(false);

      const input = element().querySelector(
        '.damage-row input',
      ) as HTMLInputElement;
      typeInto(input, '3');
      component.heal();
      expect(characterService.characters()[0].currentHitPoint).toBe(0);
    });

    it('keeps monster hit points unchanged when lethal damage is canceled', async () => {
      await createCombatCard('Goblin', [
        {
          name: 'Goblin',
          maxHitPoint: 7,
          currentHitPoint: 5,
          isPlayer: false,
          initiative: 10,
          monsterNumber: 1,
        },
      ]);
      const input = element().querySelector(
        '.damage-row input',
      ) as HTMLInputElement;
      typeInto(input, '5');
      (element().querySelector('.btn-danger') as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(confirmationDialog().open).toBe(true);
      expect(confirmationMessage()).toBe(
        'Soll Goblin durch diesen Schaden als tot markiert werden?',
      );
      expect(confirmationCharacter()?.tagName).toBe('STRONG');
      expect(confirmationCharacter()?.textContent?.trim()).toBe('Goblin');
      expect(confirmationDescription()).toBe(confirmationMessage());
      expect(characterService.characters()[0].currentHitPoint).toBe(5);

      await answerDialog('cancel');

      expect(characterService.characters()[0].currentHitPoint).toBe(5);
      expect(input.value).toBe('');
    });

    it('closes the initiative editor when confirmed damage reduces HP to zero', async () => {
      await createCombatCard('Goblin', [
        {
          name: 'Goblin',
          maxHitPoint: 7,
          currentHitPoint: 5,
          isPlayer: false,
          initiative: 10,
          monsterNumber: 1,
        },
        {
          name: 'Aria',
          maxHitPoint: null,
          isPlayer: true,
          initiative: 15,
        },
      ]);
      openEditor();
      const input = element().querySelector(
        '.damage-row input',
      ) as HTMLInputElement;
      typeInto(input, '5');
      (element().querySelector('.btn-danger') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(confirmationDialog().open).toBe(true);
      expect(characterService.characters()[0].currentHitPoint).toBe(5);

      await answerDialog('confirm');

      expect(characterService.characters()[0].currentHitPoint).toBe(0);
      expect(editor()).toBeNull();
      expect(input.value).toBe('');
    });

    it('applies nonlethal monster damage without opening a dialog', async () => {
      await createCombatCard('Goblin', [
        {
          name: 'Goblin',
          maxHitPoint: 7,
          currentHitPoint: 5,
          isPlayer: false,
          initiative: 10,
          monsterNumber: 1,
        },
      ]);
      const input = element().querySelector(
        '.damage-row input',
      ) as HTMLInputElement;
      typeInto(input, '2');
      (element().querySelector('.btn-danger') as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(confirmationDialog().open).toBe(false);
      expect(characterService.characters()[0].currentHitPoint).toBe(3);
    });

    it('disables damage and healing until a fled monster returns', async () => {
      await createCombatCard('Goblin', [
        {
          name: 'Goblin',
          maxHitPoint: 7,
          currentHitPoint: 5,
          isPlayer: false,
          initiative: 10,
          monsterNumber: 1,
        },
      ]);
      const damage = element().querySelector<HTMLButtonElement>('.btn-danger')!;
      const heal = element().querySelector<HTMLButtonElement>('.btn-success')!;
      const input =
        element().querySelector<HTMLInputElement>('.damage-row input')!;

      expect(damage.getAttribute('aria-label')).toBe('Schaden');
      expect(heal.getAttribute('aria-label')).toBe('Heilen');
      expect(damage.textContent?.trim()).toBe('');
      expect(heal.textContent?.trim()).toBe('');
      expect(damage.querySelector('svg')?.getAttribute('aria-hidden')).toBe(
        'true',
      );
      expect(heal.querySelector('svg')?.getAttribute('aria-hidden')).toBe(
        'true',
      );
      expect(
        element().querySelector('.hp-action-legend')?.textContent,
      ).toContain('Schaden');
      expect(
        element().querySelector('.hp-action-legend')?.textContent,
      ).toContain('Heilen');
      expect(element().querySelector('.damage-row')?.nextElementSibling).toBe(
        element().querySelector('.hp-action-legend'),
      );

      element().querySelector<HTMLButtonElement>('.flee-toggle')!.click();
      fixture.detectChanges();
      expect(element().querySelector('.flee-toggle')?.textContent?.trim()).toBe(
        'Zurückkehren',
      );
      expect(element().querySelector('.fled-badge')?.textContent?.trim()).toBe(
        'Geflüchtet',
      );

      expect(damage.disabled).toBe(true);
      typeInto(input, '2');
      damage.click();
      await component.damage();
      fixture.detectChanges();
      expect(characterService.characters()[0].currentHitPoint).toBe(5);
      expect(heal.disabled).toBe(true);
      typeInto(input, '1');
      heal.click();
      component.heal();
      fixture.detectChanges();
      expect(characterService.characters()[0].currentHitPoint).toBe(5);
      element().querySelector<HTMLButtonElement>('.flee-toggle')!.click();
      fixture.detectChanges();
      expect(damage.disabled).toBe(false);
      expect(heal.disabled).toBe(false);
      typeInto(input, '1');
      heal.click();
      fixture.detectChanges();
      expect(characterService.characters()[0].currentHitPoint).toBe(6);
      typeInto(input, '2');
      damage.click();
      fixture.detectChanges();
      expect(characterService.characters()[0].currentHitPoint).toBe(4);
    });

    it('does not apply confirmed damage if the monster fled while the dialog was open', async () => {
      await createCombatCard('Goblin', [
        {
          name: 'Goblin',
          maxHitPoint: 7,
          currentHitPoint: 5,
          isPlayer: false,
          initiative: 10,
          monsterNumber: 1,
        },
      ]);
      const input =
        element().querySelector<HTMLInputElement>('.damage-row input')!;
      typeInto(input, '5');
      element().querySelector<HTMLButtonElement>('.btn-danger')!.click();
      characterService.setFled(characterService.characters()[0], true);
      await answerDialog('confirm');
      expect(characterService.characters()[0].currentHitPoint).toBe(5);
    });

    it('does not apply confirmed damage after monster hit points change', async () => {
      await createCombatCard('Goblin', [
        {
          name: 'Goblin',
          maxHitPoint: 7,
          currentHitPoint: 5,
          isPlayer: false,
          initiative: 10,
          monsterNumber: 1,
        },
      ]);
      const input = element().querySelector(
        '.damage-row input',
      ) as HTMLInputElement;
      typeInto(input, '5');
      (element().querySelector('.btn-danger') as HTMLButtonElement).click();
      const monster = characterService.characters()[0];
      characterService.applyDamage(monster, 1);

      await answerDialog('confirm');

      expect(characterService.characters()[0].currentHitPoint).toBe(4);
    });

    it('does not render hit point controls for a player with old hit points', async () => {
      await createCombatCard('Aria', [
        {
          name: 'Aria',
          maxHitPoint: 10,
          currentHitPoint: 0,
          isPlayer: true,
          initiative: 15,
          playerState: 'dying',
        },
      ]);

      expect(element().querySelector('.hp')).toBeNull();
      expect(element().querySelector('.damage-row')).toBeNull();
      expect(characterService.characters()[0].maxHitPoint).toBeNull();
      expect(characterService.characters()[0].currentHitPoint).toBeNull();
    });
  });
});
