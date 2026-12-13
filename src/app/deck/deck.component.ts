import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnDestroy,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ThemeService } from '../shared/theme.service';
import { Character } from '../model/character.model';
import { CharacterService } from '../shared/character.service';
import { CombatService } from '../shared/combat.service';
import { LibraryFormat, LibraryImportMode } from '../shared/character.service';
import { CardComponent } from './card/card.component';
import {
  LucideArrowRight,
  LucideChevronDown,
  LucideDownload,
  LucideExternalLink,
  LucideHeartPulse,
  LucidePlay,
  LucideRotateCwSquare,
  LucideSkull,
  LucideSpace,
  LucideSword,
  LucideUpload,
  LucideUserRound,
} from '@lucide/angular';

@Component({
  selector: 'app-deck',
  imports: [
    CardComponent,
    NgTemplateOutlet,
    LucideArrowRight,
    LucideChevronDown,
    LucideDownload,
    LucideExternalLink,
    LucideHeartPulse,
    LucidePlay,
    LucideRotateCwSquare,
    LucideSkull,
    LucideSpace,
    LucideSword,
    LucideUpload,
    LucideUserRound,
  ],
  templateUrl: './deck.component.html',
  styleUrls: ['./deck.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'handleKeydown($event)' },
})
export class DeckComponent implements OnDestroy {
  private readonly displayRotationStorageKey = 'pnp-combat-display-rotation';
  protected theme = inject(ThemeService);
  protected characterService = inject(CharacterService);
  protected combatService = inject(CombatService);
  protected characters = signal<Character[]>([]);
  protected revision = signal(0);
  protected onFight = signal(this.combatService.isOnCombat());
  protected round = signal(this.combatService.turnState().round);
  protected activeKey = signal(this.combatService.turnState().activeKey);
  protected displayMode = signal(
    typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).has('display'),
  );
  protected displayRotation = signal<0 | 90 | 180 | 270>(this.loadDisplayRotation());
  protected savedMonsters = signal(this.characterService.savedMonsters);
  protected savedPlayers = signal(this.characterService.savedPlayers);
  protected readonly keyboardPlatform = this.detectKeyboardPlatform();

  private readonly storageListener = () => {
    setTimeout(() => {
      this.characterService.reloadCurrentState();
      this.onFight.set(this.combatService.isOnCombat());
      this.refresh(false);
    });
  };

  constructor() {
    this.refresh(!this.displayMode());
    if (this.displayMode())
      window.addEventListener('storage', this.storageListener);
  }
  ngOnDestroy() {
    if (this.displayMode())
      window.removeEventListener('storage', this.storageListener);
  }
  protected refresh(persist = true) {
    this.characters.set([...this.characterService.characters]);
    if (persist) this.characterService.persistCurrentState();
    this.revision.update((value) => value + 1);
    const turn = this.combatService.turnState();
    this.round.set(turn.round);
    this.activeKey.set(turn.activeKey);
    this.savedMonsters.set([...this.characterService.savedMonsters]);
    this.savedPlayers.set([...this.characterService.savedPlayers]);
  }
  protected canStartFight() {
    return (
      this.characters().length > 0 &&
      this.characters().every(
        (character) =>
          character.initiative >= 0 &&
          (character.isPlayer || character.maxHitPoint !== null) &&
          (!this.hasInitiativeTie(character) ||
            character.dexterityModifier !== null),
      )
    );
  }
  protected hasInitiativeTie(character: Character) {
    if (character.initiative < 0) return false;
    if (character.followsKey && this.characterService.find(character.followsKey))
      return false;
    return this.characterService.initiativeTies(character.initiative, character).length > 0;
  }

  protected createCharacter(name: string, hitPointValue: string, isPlayer: boolean) {
    if (!name.trim()) return;
    const playerConflict = isPlayer
      ? this.characterService.playerNameConflict(name)
      : null;
    if (
      playerConflict === 'participant' ||
      (playerConflict === 'library' && !this.pendingLibrary())
    ) {
      this.playerName.set(name);
      this.playerNameConflict.set(playerConflict);
      return;
    }
    const hitPoint = Number(hitPointValue);
    const maximumHitPoints =
      hitPointValue.trim() === ''
        ? null
        : Number.isFinite(hitPoint) && hitPoint >= 0
          ? hitPoint
          : null;
    if (hitPointValue.trim() !== '' && maximumHitPoints === null) return;
    if (!isPlayer && maximumHitPoints === null) return;
    if (this.onFight() && !this.canAddCharacter()) return;
    const character = new Character(name.trim(), maximumHitPoints, isPlayer);
    if (this.onFight()) {
      if (this.placementKind() === 'initiative') {
        const initiative = Number(this.initiativeInput());
        const dexterityModifier = this.dexInput().trim() === ''
          ? null
          : Number(this.dexInput());
        const tiedDexterity = Object.fromEntries(
          this.tiedDexterityParticipants().map((tied) => [
            tied.key,
            Number(this.tiedDexInputs()[tied.key]),
          ]),
        );
        this.characterService.addCharacterInCombat(character, {
          kind: 'initiative',
          initiative,
          dexterityModifier,
          tiedDexterity,
        });
      } else {
        this.characterService.addCharacterInCombat(character, {
          kind: 'after',
          leaderKey: this.leaderKey(),
        });
      }
      this.resetCombatAddForm();
    } else {
      this.characterService.addCharacter(character);
    }
    this.refresh();
  }

  protected addSavedMonster(name: string) {
    const monster = this.characterService.addSavedMonster(name);
    if (monster) {
      this.characterService.addCharacter(monster);
      this.refresh();
    }
  }
  protected addSavedPlayer(name: string) {
    const player = this.characterService.addSavedPlayer(name);
    if (player) {
      this.characterService.addCharacter(player);
      this.refresh();
    }
  }
  protected libraryOpen = signal(false);
  protected addPanelOpen = signal(false);
  protected librarySearch = signal('');
  protected librarySort = signal<'name' | 'hitPoints'>('name');
  protected librarySortDirections = signal<
    Record<'name' | 'hitPoints', 'asc' | 'desc'>
  >({
    name: 'asc',
    hitPoints: 'asc',
  });
  protected participantType = signal<'monster' | 'player'>('monster');
  protected playerNameConflict = signal<'participant' | 'library' | null>(null);
  protected playerName = signal('');
  protected maxHitPointInput = signal('');
  protected placementKind = signal<'initiative' | 'after'>('initiative');
  protected initiativeInput = signal('');
  protected dexInput = signal('');
  protected tiedDexInputs = signal<Partial<Record<string, string>>>({});
  protected leaderKey = signal('');
  protected pendingLibrary = signal(false);
  protected typeOpen = signal(false);
  protected importOpen = signal(false);
  protected exportOpen = signal(false);
  protected importJson = signal('');
  protected exportFormat = signal<LibraryFormat>('yaml');
  protected importError = signal(false);
  protected libraryExpanded = signal(false);
  protected toggleType() {
    this.typeOpen.update((open) => !open);
  }
  protected chooseType(type: 'monster' | 'player') {
    this.participantType.set(type);
    this.typeOpen.set(false);
    this.pendingLibrary.set(false);
    this.updatePlayerNameState();
  }
  protected updatePlayerNameState(name?: string) {
    if (name !== undefined) {
      this.playerName.set(name);
      this.pendingLibrary.set(false);
    }
    this.playerNameConflict.set(
      this.participantType() === 'player'
        ? this.characterService.playerNameConflict(this.playerName())
        : null,
    );
  }
  protected updateMaxHitPointState(value: string) {
    this.maxHitPointInput.set(value);
  }
  protected setPlacementKind(kind: 'initiative' | 'after') {
    this.placementKind.set(kind);
    this.initiativeInput.set('');
    this.dexInput.set('');
    this.tiedDexInputs.set({});
    this.leaderKey.set('');
  }
  protected updateInitiativeInput(value: string) {
    this.initiativeInput.set(value);
    this.dexInput.set('');
    this.tiedDexInputs.set({});
  }
  protected combatInitiativeTies() {
    const initiative = Number(this.initiativeInput());
    if (!Number.isFinite(initiative) || initiative < 0) return [];
    return this.characterService.initiativeTies(initiative);
  }
  protected canAddCharacter() {
    const nameValid = this.playerName().trim().length > 0;
    if (!nameValid) return false;
    const isPlayer = this.participantType() === 'player';
    if (
      isPlayer &&
      (this.playerNameConflict() === 'participant' ||
        (this.playerNameConflict() === 'library' && !this.pendingLibrary()))
    )
      return false;

    const hitPointInput = this.maxHitPointInput();
    const hitPoint = Number(hitPointInput);
    if (
      (isPlayer && hitPointInput.trim() !== '' &&
        (!Number.isFinite(hitPoint) || hitPoint < 0)) ||
      (!isPlayer &&
        (hitPointInput.trim() === '' || !Number.isFinite(hitPoint) || hitPoint < 0))
    )
      return false;

    if (!this.onFight()) return true;
    if (this.placementKind() === 'after')
      return this.characterService.find(this.leaderKey()) !== undefined;

    const initiativeInput = this.initiativeInput();
    const initiative = Number(initiativeInput);
    if (
      initiativeInput.trim() === '' ||
      !Number.isFinite(initiative) ||
      initiative < 0
    )
      return false;

    const ties = this.characterService.initiativeTies(initiative);
    if (ties.length > 0) {
      const dexInput = this.dexInput();
      if (dexInput.trim() === '' || !Number.isFinite(Number(dexInput)))
        return false;
      if (
        ties.some((character) =>
          character.dexterityModifier === null &&
          (this.tiedDexInputs()[character.key]?.trim() === '' ||
            !Number.isFinite(Number(this.tiedDexInputs()[character.key]))),
        )
      )
        return false;
    }
    return true;
  }
  protected tiedDexterityParticipants() {
    const initiative = Number(this.initiativeInput());
    if (!Number.isFinite(initiative) || initiative < 0) return [];
    return this.characterService
      .initiativeTies(initiative)
      .filter((character) => character.dexterityModifier === null);
  }
  protected setTiedDexterity(key: string, value: string) {
    this.tiedDexInputs.update((inputs) => ({ ...inputs, [key]: value }));
  }
  private resetCombatAddForm() {
    this.playerName.set('');
    this.maxHitPointInput.set('');
    this.playerNameConflict.set(null);
    this.pendingLibrary.set(false);
    this.initiativeInput.set('');
    this.dexInput.set('');
    this.tiedDexInputs.set({});
    this.leaderKey.set('');
  }
  protected exportLibrary() {
    this.importJson.set(
      this.characterService.exportLibrary(this.exportFormat()),
    );
    this.exportOpen.set(true);
  }
  protected setExportFormat(format: LibraryFormat) {
    this.exportFormat.set(format);
    if (this.exportOpen())
      this.importJson.set(this.characterService.exportLibrary(format));
  }
  protected openImport() {
    this.importJson.set('');
    this.importError.set(false);
    this.importOpen.set(true);
  }
  protected confirmImport(mode: LibraryImportMode) {
    if (!this.characterService.importLibrary(this.importJson(), mode)) {
      this.importError.set(true);
      return;
    }
    this.importOpen.set(false);
    this.refresh();
  }
  protected toggleLibrary() {
    this.libraryOpen.update((open) => !open);
    this.librarySearch.set('');
  }
  protected toggleLibraryPanel() {
    this.libraryExpanded.update((expanded) => !expanded);
  }
  protected closeLibrary() {
    this.libraryOpen.set(false);
    this.librarySearch.set('');
  }
  protected chooseSavedParticipant(type: string, name: string) {
    if (this.onFight()) {
      if (type === 'monster') {
        const monster = this.savedMonsters().find((saved) => saved.name === name);
        if (!monster) return;
        this.participantType.set('monster');
        this.playerName.set(monster.name);
        this.maxHitPointInput.set(String(monster.maxHitPoint));
        this.playerNameConflict.set(null);
      } else {
        const player = this.savedPlayers().find((saved) => saved.name === name);
        if (!player) return;
        this.participantType.set('player');
        this.playerName.set(player.name);
        this.maxHitPointInput.set(player.maxHitPoint === null ? '' : String(player.maxHitPoint));
        this.playerNameConflict.set(
          this.characterService.playerNameConflict(player.name),
        );
      }
      this.pendingLibrary.set(true);
      this.addPanelOpen.set(true);
    } else if (type === 'monster') {
      this.addSavedMonster(name);
    } else {
      this.addSavedPlayer(name);
    }
    this.closeLibrary();
  }
  protected availableSavedPlayers() {
    return this.savedPlayers().filter(
      (saved) =>
        !this.characters().some(
          (character) =>
            character.isPlayer &&
            character.name.toLowerCase() === saved.name.toLowerCase(),
        ),
    );
  }
  protected filteredSavedMonsters() {
    const search = this.librarySearch().trim().toLowerCase();
    return this.savedMonsters()
      .filter((monster) => monster.name.toLowerCase().includes(search))
      .sort((a, b) =>
        this.compareLibraryEntries(
          a.name,
          a.maxHitPoint,
          b.name,
          b.maxHitPoint,
        ),
      );
  }
  protected filteredSavedPlayers() {
    const search = this.librarySearch().trim().toLowerCase();
    return this.availableSavedPlayers()
      .filter((player) => player.name.toLowerCase().includes(search))
      .sort((a, b) =>
        this.compareLibraryEntries(
          a.name,
          a.maxHitPoint,
          b.name,
          b.maxHitPoint,
        ),
      );
  }
  protected setLibrarySort(sort: 'name' | 'hitPoints') {
    if (this.librarySort() === sort) {
      this.librarySortDirections.update((directions) => ({
        ...directions,
        [sort]: directions[sort] === 'asc' ? 'desc' : 'asc',
      }));
    } else {
      this.librarySort.set(sort);
    }
  }
  protected librarySortDirection(sort: 'name' | 'hitPoints') {
    return this.librarySortDirections()[sort];
  }
  private compareLibraryEntries(
    nameA: string,
    hitPointsA: number | null,
    nameB: string,
    hitPointsB: number | null,
  ) {
    let result: number;
    if (this.librarySort() === 'hitPoints') {
      if (hitPointsA === null)
        result = hitPointsB === null ? this.compareNames(nameA, nameB) : 1;
      else if (hitPointsB === null) result = -1;
      else
        result =
          hitPointsA !== hitPointsB
            ? hitPointsA - hitPointsB
            : this.compareNames(nameA, nameB);
    } else {
      result = this.compareNames(nameA, nameB);
    }
    return this.librarySortDirections()[this.librarySort()] === 'asc'
      ? result
      : -result;
  }
  private compareNames(nameA: string, nameB: string) {
    return nameA.localeCompare(nameB, 'de', { sensitivity: 'base' });
  }
  protected displayCharacters() {
    const characters = this.characters();
    if (this.onFight()) return characters;
    return characters
      .filter((character) => character.isPlayer === true)
      .sort((a, b) => this.compareNames(a.name, b.name));
  }
  protected isActive(character: Character) {
    if (!this.onFight()) return false;
    const activeKey = this.activeKey();
    if (activeKey && this.characters().some((participant) => participant.key === activeKey))
      return activeKey === character.key;
    return this.characters().find(
      (participant) => participant.isPlayer || participant.hitPoint !== 0,
    )?.key === character.key;
  }
  protected preparationPlayers() {
    return this.characters()
      .filter((character) => character.isPlayer)
      .sort((a, b) => this.compareNames(a.name, b.name));
  }
  protected preparationMonsters() {
    return this.characters().filter((character) => !character.isPlayer);
  }
  protected monsterNumber(character: Character) {
    if (character.isPlayer) return null;
    return character.monsterNumber;
  }
  protected openDisplayWindow() {
    if (typeof window === 'undefined') return;
    window.open(
      `${window.location.href.split('?')[0]}?display=1`,
      'pnp-combat-display',
      'popup,width=420,height=720',
    );
  }

  protected rotateDisplay() {
    this.displayRotation.update((rotation) => {
      const nextRotation = ((rotation + 90) % 360) as 0 | 90 | 180 | 270;
      if (typeof localStorage !== 'undefined')
        localStorage.setItem(this.displayRotationStorageKey, String(nextRotation));
      return nextRotation;
    });
  }

  private loadDisplayRotation(): 0 | 90 | 180 | 270 {
    if (typeof localStorage === 'undefined') return 0;
    const rotation = Number(localStorage.getItem(this.displayRotationStorageKey));
    return rotation === 90 || rotation === 180 || rotation === 270 ? rotation : 0;
  }

  protected readonly Number = Number;
  fight() {
    if (!this.canStartFight()) return;
    this.addPanelOpen.set(false);
    this.characterService.sortByInitiative();
    this.characterService.beginCombat();
    this.combatService.startCombat(this.characterService.characters);
    this.onFight.set(true);
    this.refresh(false);
  }

  nextTurn() {
    this.combatService.nextTurn(this.characters());
    this.refresh(false);
  }

  private detectKeyboardPlatform(): 'apple' | 'pc' {
    if (typeof navigator === 'undefined') return 'pc';
    const platform =
      (navigator as Navigator & { userAgentData?: { platform?: string } })
        .userAgentData?.platform ||
      navigator.platform ||
      navigator.userAgent;
    return /mac|iphone|ipad|ipod/i.test(platform) ? 'apple' : 'pc';
  }

  protected handleKeydown(event: KeyboardEvent) {
    if (event.code !== 'Space' && event.key !== ' ') return;
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (
      this.displayMode() || !this.onFight() || this.importOpen() ||
      this.exportOpen() || this.libraryOpen() || this.typeOpen()
    )
      return;
    const target = event.target as HTMLElement | null;
    if (
      target?.closest('input, textarea, select, button, a, [contenteditable="true"], [role="dialog"]')
    )
      return;
    event.preventDefault();
    this.nextTurn();
  }

  fightEnd() {
    this.combatService.finishCombat();
    this.characterService.finishCombat();
    this.addPanelOpen.set(false);
    this.refresh();
    this.onFight.set(false);
  }
}
