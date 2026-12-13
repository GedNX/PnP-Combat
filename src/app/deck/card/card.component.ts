import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { Character } from '../../model/character.model';
import { CharacterService } from '../../shared/character.service';
import { CombatService } from '../../shared/combat.service';
import { parseHitPoints, parseOptionalNumber } from '../../shared/combat-rules';
import { LucideHeartPulse, LucidePencil, LucidePlay, LucideSkull, LucideX } from '@lucide/angular';

@Component({
  selector: 'app-card',
  imports: [LucideHeartPulse, LucidePencil, LucidePlay, LucideSkull, LucideX],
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
  protected draftInitiative = signal('');
  protected draftDexterity = signal('');
  protected draftTiedDexterity = signal<Partial<Record<string, string>>>({});
  protected showEditorConflict = signal(false);
  protected placement = computed(() => this.characterService.validatePlacement({
    initiative: this.draftInitiative(),
    dexterity: this.draftDexterity(),
    tiedDexterity: this.draftTiedDexterity(),
    character: this.character(),
  }));

  setInitiative(value: string) {
    const initiative = Number(value);
    if (!Number.isFinite(initiative) || (this.isOnCombat() && initiative < 0)) return;
    this.characterService.setInitiative(this.character(), initiative);
  }

  configureHitPoints(max: string) {
    const hitPoints = parseHitPoints(max, this.character().isPlayer);
    if (hitPoints.valid)
      this.characterService.configureHitPoints(this.character(), hitPoints.value);
  }

  setDexterityModifier(value: string) {
    this.characterService.setDexterityModifier(this.character(), parseOptionalNumber(value));
  }

  updateStatus(value: string) {
    this.characterService.updateStatus(this.character(), value);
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
    this.draftInitiative.set(String(character.initiative));
    this.draftDexterity.set(character.dexterityModifier === null ? '' : String(character.dexterityModifier));
    this.draftTiedDexterity.set({});
    this.showEditorConflict.set(false);
    this.editing.set(true);
  }

  updateDraftInitiative(value: string) {
    this.draftInitiative.set(value);
    this.showEditorConflict.set(false);
  }

  updateDraftDexterity(value: string) {
    this.draftDexterity.set(value);
    this.showEditorConflict.set(false);
  }

  updateDraftTiedDexterity(key: string, value: string) {
    this.draftTiedDexterity.update((inputs) => ({ ...inputs, [key]: value }));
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
    const followsKey = this.character().followsKey;
    if (!followsKey) return null;
    return this.characterService.find(followsKey)?.name ?? followsKey;
  }

  isOnCombat(): boolean {
    return this.combatService.isOnCombat();
  }

  damage(value: string) {
    const character = this.character();
    if (character.isDefeated) return;
    const amount = Number(value);
    if (Number.isFinite(amount) && amount > 0) {
      const updated = this.characterService.applyDamage(character, amount);
      if (updated?.isDefeated) this.cancelEditing();
    }
  }

  heal(value: string) {
    const character = this.character();
    if (character.isDead) return;
    const amount = Number(value);
    if (Number.isFinite(amount) && amount > 0) {
      this.characterService.applyHeal(character, amount);
    }
  }

  requestRemove() {
    if (this.character().isPlayer) this.confirmDelete.set(true);
    else this.removeCharacter();
  }

  cancelRemove() { this.confirmDelete.set(false); }

  removeCharacter() {
    this.characterService.remove(this.character());
    this.confirmDelete.set(false);
  }
}
