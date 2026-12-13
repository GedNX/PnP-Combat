import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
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
import { LucideExternalLink } from '@lucide/angular';

@Component({
  selector: 'app-deck',
  imports: [
    AddParticipantComponent,
    CardComponent,
    CombatControlsComponent,
    LucideExternalLink,
  ],
  templateUrl: './deck.component.html',
  styleUrl: './deck.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeckComponent {
  protected readonly theme = inject(ThemeService);
  private readonly characterService = inject(CharacterService);
  private readonly combatService = inject(CombatService);
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  protected readonly characters = this.characterService.characters;
  protected readonly onFight = this.combatService.isOnCombat;
  protected readonly addPanelOpen = signal(false);
  private readonly activeParticipantKey = computed(() =>
    resolveActiveKey(
      this.characters(),
      this.combatService.turnState().activeKey,
    ),
  );

  constructor() {
    this.characterService.persistCurrentState();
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
    const externalUrl = this.location.prepareExternalUrl(
      this.router.serializeUrl(this.router.createUrlTree(['/display'])),
    );
    window.open(
      new URL(externalUrl, window.location.href).href,
      'pnp-combat-display',
      'popup,width=420,height=720',
    );
  }
}
