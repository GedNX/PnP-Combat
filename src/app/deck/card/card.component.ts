import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { FormField, disabled, form, required } from '@angular/forms/signals';
import { Character } from '../../model/character.model';
import { CharacterService } from '../../shared/character.service';
import { CombatService } from '../../shared/combat.service';
import { parseHitPoints, parseOptionalNumber } from '../../shared/combat-rules';
import {
  LucideHeartPulse,
  LucidePencil,
  LucidePlay,
  LucideSkull,
  LucideX,
} from '@lucide/angular';

@Component({
  selector: 'app-card',
  imports: [
    FormField,
    LucideHeartPulse,
    LucidePencil,
    LucidePlay,
    LucideSkull,
    LucideX,
  ],
  templateUrl: './card.component.html',
  styleUrls: ['./card.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardComponent {
  participant = input.required<Character>({ alias: 'character' });
  monsterNumber = input<number | null>(null);
  active = input(false);
  protected characterService = inject(CharacterService);
  protected combatService = inject(CombatService);
  protected character = this.participant;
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

  setInitiative(event: Event) {
    const value = this.fieldsModel().initiative;
    const initiative = value.trim() === '' ? -1 : Number(value);
    if (!Number.isFinite(initiative) || (this.isOnCombat() && initiative < 0)) {
      this.restoreField('initiative', event);
      return;
    }
    this.characterService.setInitiative(this.character(), initiative);
  }

  configureHitPoints(event: Event) {
    const hitPoints = parseHitPoints(
      this.fieldsModel().maxHitPoints,
      this.character().isPlayer,
    );
    if (hitPoints.valid)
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

  private restoreField(field: 'maxHitPoints' | 'initiative', event: Event) {
    const character = this.character();
    const value = field === 'maxHitPoints'
      ? character.maxHitPoint === null ? '' : String(character.maxHitPoint)
      : character.initiative === -1 ? '' : String(character.initiative);
    this.fieldsModel.update((fields) => ({
      ...fields,
      [field]: value,
    }));
    (event.target as HTMLInputElement).value = value;
  }

  damage() {
    const character = this.character();
    const amount = Number(this.damageModel().amount);
    if (Number.isFinite(amount) && amount > 0) {
      if (!character.isDefeated) {
        const updated = this.characterService.applyDamage(character, amount);
        if (updated?.isDefeated) this.cancelEditing();
      }
    }
    this.damageModel.set({ amount: '' });
  }

  heal() {
    const character = this.character();
    const amount = Number(this.damageModel().amount);
    if (!character.isDead && Number.isFinite(amount) && amount > 0) {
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
