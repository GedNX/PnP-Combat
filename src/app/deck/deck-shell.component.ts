import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Character } from '../model/character.model';
import { CharacterService } from '../shared/character.service';
import { CombatService } from '../shared/combat.service';
import {
  compareNames,
  monsterNumberOf,
  resolveActiveKey,
} from '../shared/combat-rules';
import { ThemeService } from '../shared/theme.service';
import { AddParticipantComponent } from './add-participant/add-participant.component';
import { CardComponent } from './card/card.component';
import { CombatControlsComponent } from './combat-controls/combat-controls.component';
import { DisplayViewComponent } from './display-view/display-view.component';
import { LucideExternalLink } from '@lucide/angular';

@Component({
  selector: 'app-deck',
  imports: [
    AddParticipantComponent,
    CardComponent,
    CombatControlsComponent,
    DisplayViewComponent,
    LucideExternalLink,
  ],
  templateUrl: './deck-shell.component.html',
  styleUrl: './deck-shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeckShellComponent {
  protected readonly theme = inject(ThemeService);
  private readonly characterService = inject(CharacterService);
  private readonly combatService = inject(CombatService);
  protected readonly characters = this.characterService.characters;
  protected readonly onFight = this.combatService.isOnCombat;
  protected readonly displayMode = signal(
    typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).has('display'),
  );
  protected readonly addPanelOpen = signal(false);
  private readonly activeParticipantKey = computed(() =>
    resolveActiveKey(
      this.characters(),
      this.combatService.turnState().activeKey,
    ),
  );

  constructor() {
    if (!this.displayMode()) this.characterService.persistCurrentState();
  }

  protected canStartFight() {
    return (
      this.characters().length > 0 &&
      this.characters().every(
        (character) =>
          character.initiative >= 0 &&
          (character.isPlayer || character.maxHitPoint !== null) &&
          (!this.characterService.needsDexterityModifier(character) ||
            character.dexterityModifier !== null),
      )
    );
  }

  protected isActive(character: Character) {
    return this.onFight() && this.activeParticipantKey() === character.key;
  }

  protected preparationPlayers() {
    return this.characters()
      .filter((character) => character.isPlayer)
      .sort((a, b) => compareNames(a.name, b.name));
  }

  protected preparationMonsters() {
    return this.characters().filter((character) => !character.isPlayer);
  }

  protected monsterNumber(character: Character) {
    return monsterNumberOf(character);
  }

  protected openDisplayWindow() {
    if (typeof window === 'undefined') return;
    window.open(
      `${window.location.href.split('?')[0]}?display=1`,
      'pnp-combat-display',
      'popup,width=420,height=720',
    );
  }
}
