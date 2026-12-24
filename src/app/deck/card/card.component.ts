import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  ViewChild,
} from '@angular/core';
import { FormField, disabled, form, required } from '@angular/forms/signals';
import { Character, PlayerState } from '../../model/character.model';
import { CharacterService } from '../../shared/character.service';
import { CombatService } from '../../shared/combat.service';
import { parseHitPoints, parseOptionalNumber } from '../../shared/combat-rules';
import { ConfirmationDialogComponent } from '../confirmation-dialog/confirmation-dialog.component';
import {
  LucideFootprints,
  LucideHeartCrack,
  LucideHeartPlus,
  LucidePencil,
  LucidePlay,
  LucideSkull,
  LucideSword,
  LucideUserRoundX,
} from '@lucide/angular';

@Component({
  selector: 'app-card',
  imports: [
    FormField,
    LucideFootprints,
    LucideHeartCrack,
    LucideHeartPlus,
    LucidePencil,
    LucidePlay,
    LucideSkull,
    LucideSword,
    LucideUserRoundX,
    ConfirmationDialogComponent,
  ],
  templateUrl: './card.component.html',
  styleUrls: ['./card.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardComponent {
  @ViewChild(ConfirmationDialogComponent)
  private confirmationDialog!: ConfirmationDialogComponent;

  character = input.required<Character>();
  monsterNumber = input<number | null>(null);
  active = input(false);
  protected characterService = inject(CharacterService);
  protected combatService = inject(CombatService);
  protected confirmDelete = signal(false);
  protected editing = signal(false);
  protected readonly editorModel = signal<InitiativeEditorModel>({
    initiative: '',
    dexterity: '',
    tiedDexterity: {},
  });
  protected readonly fieldsModel = linkedSignal(() => {
    const character = this.character();
    return {
      maxHitPoints:
        character.maxHitPoint === null ? '' : String(character.maxHitPoint),
      initiative:
        character.initiative === -1 ? '' : String(character.initiative),
      dexterity:
        character.dexterityModifier === null
          ? ''
          : String(character.dexterityModifier),
      status: character.status,
    };
  });
  protected readonly fieldsForm = form(this.fieldsModel);
  protected readonly damageModel = signal({ amount: '' });
  protected readonly damageForm = form(this.damageModel, (path) => {
    disabled(path.amount, { when: () => this.character().isDead });
  });
  protected readonly editorForm = form(this.editorModel, (path) => {
    required(path.initiative);
    required(path.dexterity, { when: () => this.placement().ties.length > 0 });
  });
  protected showEditorConflict = signal(false);
  protected placement = computed(() =>
    this.characterService.validatePlacement({
      initiative: this.editorModel().initiative,
      dexterity: this.editorModel().dexterity,
      tiedDexterity: this.editorModel().tiedDexterity,
      character: this.character(),
    }),
  );

  protected isFled(character = this.character()): boolean {
    return character.isFled;
  }

  protected toggleFled(): void {
    const character = this.character();
    this.characterService.setFled(character, !this.isFled(character));
  }

  setInitiative(event: Event) {
    const value = (event.target as HTMLInputElement).value;
    const initiative = value.trim() === '' ? -1 : Number(value);
    const character = this.character();
    if (!Number.isFinite(initiative)) {
      if (this.isOnCombat()) this.restoreField('initiative', event);
      else if (character.initiative !== -1)
        this.characterService.setInitiative(character, -1);
      return;
    }
    if (this.isOnCombat() && initiative < 0) {
      this.restoreField('initiative', event);
      return;
    }
    if (character.initiative !== initiative)
      this.characterService.setInitiative(character, initiative);
  }

  async configureHitPoints(event: Event): Promise<void> {
    if (this.character().isPlayer) {
      this.restoreField('maxHitPoints', event);
      return;
    }
    const hitPoints = parseHitPoints(this.fieldsModel().maxHitPoints, false);
    if (hitPoints.valid && hitPoints.value === 0) {
      const current = this.character();
      if (current.maxHitPoint !== 0) {
        this.restoreField('maxHitPoints', event);
        const confirmed = await this.confirmationDialog.requestConfirmation(
          'Monster als tot markieren?',
          'Soll',
          current.name,
          ' mit 0 maximalen Trefferpunkten als tot markiert werden?',
          'Als tot markieren',
        );
        const latest = this.characterService.find(current.id);
        if (
          confirmed &&
          latest &&
          !latest.isDefeated &&
          latest.maxHitPoint === current.maxHitPoint &&
          latest.currentHitPoint === current.currentHitPoint
        )
          this.characterService.configureHitPoints(latest, 0);
      }
    } else if (hitPoints.valid)
      this.characterService.configureHitPoints(
        this.character(),
        hitPoints.value,
      );
    else this.restoreField('maxHitPoints', event);
  }

  setDexterityModifier() {
    this.characterService.setDexterityModifier(
      this.character(),
      parseOptionalNumber(this.fieldsModel().dexterity),
    );
  }

  updateStatus() {
    this.characterService.updateStatus(
      this.character(),
      this.fieldsModel().status,
    );
  }

  needsDexterityModifier() {
    return this.characterService.needsDexterityModifier(this.character());
  }

  toggleEditing() {
    if (this.character().isDefeated) {
      this.cancelEditing();
      return;
    }
    if (this.editing()) {
      this.finishEditing();
      return;
    }
    const character = this.character();
    this.editorModel.set({
      initiative: String(character.initiative),
      dexterity:
        character.dexterityModifier === null
          ? ''
          : String(character.dexterityModifier),
      tiedDexterity: Object.fromEntries(
        this.characterService
          .characters()
          .filter((participant) => participant.id !== character.id)
          .map((participant) => [participant.id, '']),
      ),
    });
    this.showEditorConflict.set(false);
    this.editing.set(true);
  }

  clearEditorConflict() {
    this.showEditorConflict.set(false);
  }

  draftTies(): Character[] {
    return this.placement().ties;
  }

  draftTiedWithoutDexterity(): Character[] {
    return this.placement().tiedWithoutDexterity;
  }

  editorConflict(): string | null {
    const placement = this.placement();
    if (placement.error === 'initiative')
      return 'Initiative muss eine Zahl ab 0 sein.';
    return placement.error === 'dexterity'
      ? `Gleichstand mit ${placement.ties.map((character) => character.name).join(', ')}: GE-Mod. erforderlich.`
      : null;
  }

  finishEditing() {
    const placement = this.placement();
    if (placement.error || placement.initiative === null) {
      this.showEditorConflict.set(true);
      return;
    }
    this.characterService.applyInitiativeEdit(
      this.character(),
      placement.initiative,
      placement.dexterityModifier,
      placement.tiedDexterity,
    );
    this.editing.set(false);
    this.showEditorConflict.set(false);
  }

  cancelEditing() {
    this.editing.set(false);
    this.showEditorConflict.set(false);
  }

  followingName(): string | null {
    const followsId = this.character().followsId;
    if (!followsId) return null;
    return this.characterService.find(followsId)?.name ?? null;
  }

  isOnCombat(): boolean {
    return this.combatService.isOnCombat();
  }

  async changePlayerState(event: Event): Promise<void> {
    const select = event.target as HTMLSelectElement;
    const current = this.character();
    const next = select.value;
    if (!this.isPlayerState(next)) {
      select.value = current.playerState;
      return;
    }
    select.value = current.playerState;
    if (next === 'dead') {
      const confirmed = await this.confirmationDialog.requestConfirmation(
        'Spielerfigur als tot markieren?',
        'Soll',
        current.name,
        ' endgültig als tot markiert werden? Dieser Schritt kann in der Anwendung nicht rückgängig gemacht werden.',
        'Als tot markieren',
      );
      const latest = this.characterService.find(current.id);
      if (
        !confirmed ||
        !latest?.isPlayer ||
        latest.playerState !== current.playerState ||
        latest.isDead
      )
        return;
      if (!this.characterService.setPlayerState(latest, 'dead'))
        select.value = latest.playerState;
      return;
    }
    if (!this.characterService.setPlayerState(current, next))
      select.value = current.playerState;
  }

  private isPlayerState(value: string): value is PlayerState {
    return (
      value === 'normal' ||
      value === 'dying' ||
      value === 'stable' ||
      value === 'dead'
    );
  }

  private restoreField(field: 'maxHitPoints' | 'initiative', event: Event) {
    const character = this.character();
    const value =
      field === 'maxHitPoints'
        ? character.maxHitPoint === null
          ? ''
          : String(character.maxHitPoint)
        : character.initiative === -1
          ? ''
          : String(character.initiative);
    this.fieldsModel.update((fields) => ({
      ...fields,
      [field]: value,
    }));
    (event.target as HTMLInputElement).value = value;
  }

  async damage(): Promise<void> {
    const character = this.character();
    const amount = Number(this.damageModel().amount);
    if (Number.isFinite(amount) && amount > 0) {
      if (!character.isDefeated && !character.isFled) {
        let target = character;
        if (
          character.currentHitPoint !== null &&
          amount >= character.currentHitPoint
        ) {
          const confirmed = await this.confirmationDialog.requestConfirmation(
            'Monster als tot markieren?',
            'Soll',
            character.name,
            ' durch diesen Schaden als tot markiert werden?',
            'Als tot markieren',
          );
          const latest = this.characterService.find(character.id);
          if (
            !confirmed ||
            !latest ||
            latest.isPlayer ||
            latest.isDefeated ||
            latest.isFled ||
            latest.currentHitPoint !== character.currentHitPoint
          ) {
            this.damageModel.set({ amount: '' });
            return;
          }
          target = latest;
        }
        const updated = this.characterService.applyDamage(target, amount);
        if (updated?.isDefeated) this.cancelEditing();
      }
    }
    this.damageModel.set({ amount: '' });
  }

  heal() {
    const character = this.character();
    const amount = Number(this.damageModel().amount);
    if (
      !character.isDead &&
      !character.isFled &&
      Number.isFinite(amount) &&
      amount > 0
    ) {
      this.characterService.applyHeal(character, amount);
    }
    this.damageModel.set({ amount: '' });
  }

  requestRemove() {
    if (this.character().isPlayer) this.confirmDelete.set(true);
    else this.removeCharacter();
  }

  cancelRemove() {
    this.confirmDelete.set(false);
  }

  removeCharacter() {
    this.characterService.remove(this.character());
    this.confirmDelete.set(false);
  }
}

interface InitiativeEditorModel {
  initiative: string;
  dexterity: string;
  tiedDexterity: Record<string, string>;
}
