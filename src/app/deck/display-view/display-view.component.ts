import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  LucideHeartCrack,
  LucidePlay,
  LucideRotateCwSquare,
  LucideSkull,
} from '@lucide/angular';
import { Character, PlayerState } from '../../model/character.model';
import {
  BrowserStorageService,
  STORAGE_KEYS,
} from '../../shared/browser-storage.service';
import {
  compareNames,
  monsterNumberOf,
  resolveActiveId,
} from '../../shared/combat-rules';
import { CharacterService } from '../../shared/character.service';
import { CombatService } from '../../shared/combat.service';
import { ThemeToggleComponent } from '../../shared/theme-toggle/theme-toggle.component';

@Component({
  selector: 'app-display-view',
  imports: [
    LucideHeartCrack,
    LucidePlay,
    LucideRotateCwSquare,
    LucideSkull,
    ThemeToggleComponent,
  ],
  templateUrl: './display-view.component.html',
  styleUrl: './display-view.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DisplayViewComponent {
  private readonly characterService = inject(CharacterService);
  private readonly combatService = inject(CombatService);
  private readonly storage = inject(BrowserStorageService);
  private readonly window = inject(DOCUMENT).defaultView;
  protected readonly characters = this.characterService.characters;
  protected readonly onFight = this.combatService.isOnCombat;
  protected readonly round = computed(
    () => this.combatService.turnState().round,
  );
  protected readonly activeId = computed(() =>
    resolveActiveId(this.characters(), this.combatService.turnState().activeId),
  );
  protected readonly hasTurnEligibleParticipants = computed(() =>
    this.characters().some((character) => character.canTakeTurn),
  );
  protected readonly displayRotation = signal<0 | 90 | 180 | 270>(
    this.loadDisplayRotation(),
  );
  private readonly storageListener = () => {
    setTimeout(() => {
      this.combatService.reload();
      this.characterService.reloadCurrentState();
    });
  };

  constructor() {
    this.window?.addEventListener('storage', this.storageListener);
    inject(DestroyRef).onDestroy(() =>
      this.window?.removeEventListener('storage', this.storageListener),
    );
  }

  protected displayCharacters() {
    const characters = this.characters();
    if (this.onFight()) return characters;
    return characters
      .filter((character) => character.isPlayer)
      .sort((a, b) => compareNames(a.name, b.name));
  }

  protected monsterNumber(character: Character) {
    return monsterNumberOf(character);
  }

  protected isActive(character: Character) {
    return this.onFight() && this.activeId() === character.id;
  }

  protected isFled(character: Character): boolean {
    return character.isFled;
  }

  protected playerStateLabel(playerState: PlayerState): string {
    switch (playerState) {
      case 'normal':
        return 'Normal';
      case 'dying':
        return 'Sterbend';
      case 'stable':
        return 'Stabilisiert';
      case 'dead':
        return 'Tot';
    }
  }

  protected rotateDisplay() {
    this.displayRotation.update((rotation) => {
      const nextRotation = ((rotation + 90) % 360) as 0 | 90 | 180 | 270;
      this.storage.writeText(
        STORAGE_KEYS.displayRotation,
        String(nextRotation),
      );
      return nextRotation;
    });
  }

  private loadDisplayRotation(): 0 | 90 | 180 | 270 {
    const rotation = Number(
      this.storage.readText(STORAGE_KEYS.displayRotation),
    );
    return rotation === 90 || rotation === 180 || rotation === 270
      ? rotation
      : 0;
  }
}
