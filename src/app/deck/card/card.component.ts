import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Character } from '../../model/character.model';
import { CharacterService } from '../../shared/character.service';
import { CombatService } from '../../shared/combat.service';
import { LucideHeartPulse, LucidePencil, LucidePlay, LucideSkull, LucideX } from '@lucide/angular';

@Component({
  selector: 'app-card',
  imports: [LucideHeartPulse, LucidePencil, LucidePlay, LucideSkull, LucideX],
  templateUrl: './card.component.html',
  styleUrls: ['./card.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardComponent {
  character = input.required<Character>();
  monsterNumber = input<number | null>(null);
  revision = input.required<number>();
  active = input(false);
  changed = output<void>();
  protected confirmDelete = signal(false);
  protected editing = signal(false);
  protected draftInitiative = signal('');
  protected draftDexterity = signal('');
  protected draftTiedDexterity = signal<Partial<Record<string, string>>>({});
  protected showEditorConflict = signal(false);
  protected characterService = inject(CharacterService);
  protected combatService = inject(CombatService);

  setInitiative(value: string) {
    const initiative = Number(value);
    if (!Number.isFinite(initiative) || (this.isOnCombat() && initiative < 0)) return;
    if (this.isOnCombat() && this.character().initiative !== initiative)
      this.character().followsKey = null;
    this.character().setInitiative(initiative);
    if (this.isOnCombat()) this.characterService.sortByInitiative();
    this.changed.emit();
  }

  configureHitPoints(max: string) {
    const hp = Number(max);
    if (max.trim() === '' && this.character().isPlayer) {
      this.character().maxHitPoint = null;
      this.character().hitPoint = null;
      this.changed.emit();
    } else if (Number.isFinite(hp) && hp >= 0) {
      this.character().maxHitPoint = hp;
      this.character().hitPoint = hp;
      this.changed.emit();
    }
  }

  setDexterityModifier(value: string) {
    const modifier = Number(value);
    this.character().dexterityModifier = value.trim() === '' || !Number.isFinite(modifier) ? null : modifier;
    if (this.isOnCombat()) this.characterService.sortByInitiative();
    this.changed.emit();
  }

  needsDexterityModifier() {
    const character = this.character();
    if (character.followsKey && this.characterService.find(character.followsKey))
      return false;
    const initiative = character.initiative;
    return initiative >= 0 && this.characterService.initiativeTies(initiative, this.character()).length > 0;
  }

  toggleEditing() {
    if (this.character().hitPoint === 0) {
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
    const character = this.character();
    const input = this.draftInitiative();
    const initiative = Number(input);
    if (input.trim() === '' || !Number.isFinite(initiative) || initiative < 0) return [];
    if (
      initiative === character.initiative &&
      character.followsKey &&
      this.characterService.find(character.followsKey)
    )
      return [];
    return this.characterService.initiativeTies(initiative, character);
  }

  draftTiedWithoutDexterity(): Character[] {
    return this.draftTies().filter((character) => character.dexterityModifier === null);
  }

  editorConflict(): string | null {
    const input = this.draftInitiative();
    const initiative = Number(input);
    if (input.trim() === '' || !Number.isFinite(initiative) || initiative < 0)
      return 'Initiative muss eine Zahl ab 0 sein.';
    const ties = this.draftTies();
    if (ties.length === 0) return null;
    const isMissing = (value: string | undefined) =>
      value === undefined || value.trim() === '' || !Number.isFinite(Number(value));
    if (
      isMissing(this.draftDexterity()) ||
      this.draftTiedWithoutDexterity().some((character) => isMissing(this.draftTiedDexterity()[character.key]))
    )
      return `Gleichstand mit ${ties.map((character) => character.name).join(', ')}: GE-Mod. erforderlich.`;
    return null;
  }

  finishEditing() {
    if (this.editorConflict()) {
      this.showEditorConflict.set(true);
      return;
    }
    const character = this.character();
    const initiative = Number(this.draftInitiative());
    const ties = this.draftTies();
    if (character.initiative !== initiative) {
      character.followsKey = null;
      character.setInitiative(initiative);
    }
    if (ties.length > 0) {
      character.dexterityModifier = Number(this.draftDexterity());
      ties
        .filter((tied) => tied.dexterityModifier === null)
        .forEach((tied) => tied.dexterityModifier = Number(this.draftTiedDexterity()[tied.key]));
    }
    this.editing.set(false);
    this.showEditorConflict.set(false);
    this.characterService.sortByInitiative();
    this.changed.emit();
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
    if (character.hitPoint === 0) return;
    const amount = Number(value);
    if (Number.isFinite(amount) && amount > 0) {
      character.takeDamage(amount);
      if (character.hitPoint === 0) this.cancelEditing();
      this.changed.emit();
    }
  }

  heal(value: string) {
    const character = this.character();
    if (character.isDead) return;
    const amount = Number(value);
    if (Number.isFinite(amount) && amount > 0) {
      character.heal(amount);
      this.changed.emit();
    }
  }

  requestRemove() {
    if (this.character().isPlayer) this.confirmDelete.set(true);
    else this.removeCharacter();
  }

  cancelRemove() { this.confirmDelete.set(false); }

  removeCharacter() {
    let indexOf = this.characterService.characters.indexOf(this.character());
    if (indexOf >= 0) { this.characterService.characters.splice(indexOf, 1); this.confirmDelete.set(false); this.changed.emit(); }
  }
}
