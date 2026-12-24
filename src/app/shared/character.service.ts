import { computed, Injectable, signal } from '@angular/core';
import {
  Character,
  LibraryPreparationState,
  legacyCharacterKey,
  MonsterTemplate,
  PlayerState,
  PlayerTemplate,
} from '../model/character.model';
import {
  CharacterLibraryService,
  LibraryFormat,
  LibraryImportMode,
} from './character-library.service';
import { CharacterStorageService } from './character-storage.service';
import { CombatService } from './combat.service';
import { parseInitiative, parseOptionalNumber } from './combat-rules';
import { LibraryEditingService } from './library-editing.service';
import {
  LibraryChangeReport,
  LibraryChangePlan,
  LibraryChangeService,
} from './library-change.service';
import {
  createDemoParticipants,
  DEMO_MONSTERS,
  DEMO_PLAYERS,
  DemoDataMode,
} from './demo-data';

export type {
  LibraryFormat,
  LibraryImportMode,
} from './character-library.service';

export type CombatPlacement =
  | {
      kind: 'initiative';
      initiative: number;
      dexterityModifier: number | null;
      tiedDexterity?: Record<string, number>;
    }
  | { kind: 'after'; leaderId: string };

export interface AutomaticCombatEndNotice {
  name: string | null;
  reason: string;
  removedParticipantCount: number;
  allMonstersDead?: boolean;
}

export interface PlacementValidation {
  initiative: number | null;
  ties: Character[];
  tiedWithoutDexterity: Character[];
  dexterityModifier: number | null;
  tiedDexterity: Record<string, number>;
  error: 'initiative' | 'dexterity' | null;
}

export interface DemoDataResult {
  ok: boolean;
  addedMonsters: number;
  addedPlayers: number;
  reason:
    | 'combat-active'
    | 'library-editing'
    | 'invalid-state'
    | 'preparation-not-empty'
    | 'stale-state'
    | 'storage-error'
    | 'combat-start-failed'
    | null;
}

@Injectable({ providedIn: 'root' })
export class CharacterService {
  private readonly state = signal<Character[]>([]);
  readonly characters = this.state.asReadonly();
  private readonly invalidStoredState = signal(false);
  private readonly rosterWriteError = signal(false);
  private readonly libraryWriteError = signal(false);
  private pendingAutomaticEndCharacterName: string | null = null;
  private pendingAutomaticEndCharacterType: 'player' | 'monster' | null = null;
  readonly automaticCombatEndNotice = signal<AutomaticCombatEndNotice | null>(
    null,
  );
  readonly allMonstersDeadNotice = signal(false);
  readonly persistenceError = computed(() => {
    if (this.invalidStoredState())
      return 'Gespeicherte Teilnehmerdaten sind ungültig und wurden nicht überschrieben. Sichere oder repariere die gespeicherten Daten vor weiteren Änderungen.';
    if (this.rosterWriteError() || this.combat.hasWriteError())
      return 'Änderungen an Teilnehmern oder dem Kampfstatus konnten nicht gespeichert werden. Eine andere Registerkarte kann neuere Daten enthalten; lade die Anwendung nach der Sicherung neu.';
    if (this.libraryWriteError())
      return 'Bibliotheksänderungen konnten nicht gespeichert werden. Eine andere Registerkarte kann neuere Daten enthalten; lade die Anwendung nach der Sicherung neu.';
    return null;
  });
  private readonly savedMonsterState = signal<MonsterTemplate[]>([]);
  readonly savedMonsters = this.savedMonsterState.asReadonly();
  private readonly savedPlayerState = signal<PlayerTemplate[]>([]);
  readonly savedPlayers = this.savedPlayerState.asReadonly();
  private readonly importReportState = signal<LibraryChangeReport | null>(null);
  readonly latestImportReport = this.importReportState.asReadonly();
  private readonly importErrorState = signal<string | null>(null);
  readonly libraryImportError = this.importErrorState.asReadonly();
  private readonly pendingLibraryAdditionState =
    signal<LibraryChangePlan | null>(null);
  readonly pendingLibraryAddition =
    this.pendingLibraryAdditionState.asReadonly();

  constructor(
    private readonly storage: CharacterStorageService,
    private readonly library: CharacterLibraryService,
    private readonly combat: CombatService,
    private readonly libraryEditing: LibraryEditingService = new LibraryEditingService(),
    private readonly libraryChanges: LibraryChangeService = new LibraryChangeService(
      storage,
      combat,
      libraryEditing,
      library,
    ),
  ) {
    this.setCharacters(storage.loadCurrentCharacters(combat.isOnCombat()));
    this.invalidStoredState.set(storage.hasInvalidCurrentState);
    this.pendingAutomaticEndCharacterName = storage.automaticEndCharacterName;
    this.pendingAutomaticEndCharacterType = storage.automaticEndCharacterType;
    this.syncLibrary();
    const loaded = this.characters();
    const reconciled = this.reconcileLibraryDeaths(loaded);
    if (reconciled.some((character, index) => character !== loaded[index])) {
      this.setCharacters(reconciled);
      const saved = combat.isOnCombat()
        ? storage.saveCombatSession(reconciled)
        : storage.savePreparation(reconciled);
      this.rosterWriteError.set(!saved);
    }
    const activeId = combat.turnState().activeId;
    const legacyActiveCharacter =
      activeId && !this.find(activeId)
        ? this.characters().find(
            (character) => legacyCharacterKey(character) === activeId,
          )
        : undefined;
    if (activeId && legacyActiveCharacter) {
      if (storage.saveCombatSession(this.characters()))
        combat.replaceActiveId(activeId, legacyActiveCharacter.id);
      else this.rosterWriteError.set(true);
    }
    this.recoverActiveTurnAfterDeath();
    this.recoverAutomaticCombatEnd();
  }

  setCharacters(characters: Character[]): void {
    this.state.set([...characters]);
  }

  sortByInitiative(): void {
    this.commitCharacters(this.sorted(this.characters()));
  }

  find(id: string): Character | undefined {
    return this.characters().find((character) => character.id === id);
  }

  initiativeTies(initiative: number, exclude?: Character): Character[] {
    return this.characters().filter(
      (character) =>
        character !== exclude &&
        character.initiative === initiative &&
        (!character.followsId || !this.find(character.followsId)),
    );
  }

  isActiveFollower(character: Character): boolean {
    return (
      character.followsId !== null &&
      this.find(character.followsId) !== undefined
    );
  }

  needsDexterityModifier(character: Character): boolean {
    return (
      character.initiative >= 0 &&
      !this.isActiveFollower(character) &&
      this.initiativeTies(character.initiative, character).length > 0
    );
  }

  placementTies(initiative: number, character?: Character): Character[] {
    if (
      character &&
      initiative === character.initiative &&
      this.isActiveFollower(character)
    )
      return [];
    return this.initiativeTies(initiative, character);
  }

  validatePlacement(input: {
    initiative: string | number | null | undefined;
    dexterity?: string | number | null;
    tiedDexterity?: Record<string, string | number | null | undefined>;
    character?: Character;
  }): PlacementValidation {
    const initiative = parseInitiative(input.initiative);
    const dexterityModifier = parseOptionalNumber(input.dexterity);
    if (initiative === null) {
      return {
        initiative: null,
        ties: [],
        tiedWithoutDexterity: [],
        dexterityModifier,
        tiedDexterity: {},
        error: 'initiative',
      };
    }

    const ties = this.placementTies(initiative, input.character);
    const tiedWithoutDexterity = ties.filter(
      (character) => character.dexterityModifier === null,
    );
    const tiedDexterity: Record<string, number> = {};
    tiedWithoutDexterity.forEach((character) => {
      const value = parseOptionalNumber(input.tiedDexterity?.[character.id]);
      if (value !== null) tiedDexterity[character.id] = value;
    });
    const error =
      ties.length > 0 &&
      (dexterityModifier === null ||
        tiedWithoutDexterity.some(
          (character) => tiedDexterity[character.id] === undefined,
        ))
        ? 'dexterity'
        : null;

    return {
      initiative,
      ties,
      tiedWithoutDexterity,
      dexterityModifier,
      tiedDexterity,
      error,
    };
  }

  addCharacterInCombat(character: Character, placement: CombatPlacement): void {
    if (this.libraryEditing.isEditing() || this.isDeadPlayerName(character))
      return;
    const changes: Array<[Character, (participant: Character) => void]> = [];
    if (placement.kind === 'initiative') {
      const validation = this.validatePlacement({
        initiative: placement.initiative,
        dexterity: placement.dexterityModifier,
        tiedDexterity: placement.tiedDexterity,
        character,
      });
      if (validation.error || validation.initiative === null) return;
      character.setInitiative(validation.initiative);
      character.dexterityModifier = validation.dexterityModifier;
      validation.tiedWithoutDexterity.forEach((tiedCharacter) => {
        const dexterityModifier = validation.tiedDexterity[tiedCharacter.id];
        changes.push([
          tiedCharacter,
          (participant) => (participant.dexterityModifier = dexterityModifier),
        ]);
      });
    } else {
      const leader = this.find(placement.leaderId);
      if (leader) {
        character.setInitiative(leader.initiative);
        character.followsId = leader.id;
      }
    }

    if (!character.isPlayer && character.monsterNumber === null)
      character.monsterNumber = this.nextMonsterNumber();
    const characters = this.patch(this.characters(), changes);
    if (!this.combat.isOnCombat()) {
      this.library.save(character);
      this.syncLibrary();
    }
    this.commitCharacters(this.sorted([...characters, character]));
  }

  resetAfterCombat(): void {
    this.state.set(this.preparedCharactersAfterCombat());
  }

  beginCombat(): boolean {
    if (this.invalidStoredState() || this.libraryEditing.isEditing())
      return false;
    this.automaticCombatEndNotice.set(null);
    this.allMonstersDeadNotice.set(false);
    this.pendingAutomaticEndCharacterName = null;
    this.pendingAutomaticEndCharacterType = null;
    const sessionSaved = this.storage.saveCombatSession(
      this.characters(),
      null,
    );
    const preparationSaved = this.storage.savePreparation(
      this.characters().filter((character) => character.isPlayer),
    );
    this.rosterWriteError.set(!sessionSaved || !preparationSaved);
    return sessionSaved && preparationSaved;
  }

  createDemoData(mode: DemoDataMode): DemoDataResult {
    const result = (
      reason: DemoDataResult['reason'],
      addedMonsters = 0,
      addedPlayers = 0,
    ): DemoDataResult => ({
      ok: reason === null,
      addedMonsters,
      addedPlayers,
      reason,
    });
    if (this.combat.isCombatActive()) return result('combat-active');
    if (this.libraryEditing.isEditing()) return result('library-editing');
    if (this.invalidStoredState()) return result('invalid-state');

    const snapshot = this.storage.loadLibraryPreparationSnapshot();
    if (!snapshot) return result('invalid-state');
    const state = snapshot.state;
    if (
      mode !== 'library' &&
      (state.preparation.length > 0 || this.characters().length > 0)
    )
      return result('preparation-not-empty');

    const normalizeName = (name: string) =>
      name.trim().normalize('NFKC').toLowerCase();
    const deceased = new Set(state.deceasedPlayerNames.map(normalizeName));
    const monsters = state.monsters.map((monster) => ({ ...monster }));
    const players = state.players.map((player) => ({ ...player }));
    const addedMonsters = DEMO_MONSTERS.filter(
      (demo) =>
        !monsters.some(
          (monster) => normalizeName(monster.name) === normalizeName(demo.name),
        ),
    );
    const addedPlayers = DEMO_PLAYERS.filter(
      (demo) =>
        !deceased.has(normalizeName(demo.name)) &&
        !players.some(
          (player) => normalizeName(player.name) === normalizeName(demo.name),
        ),
    );
    monsters.push(...addedMonsters.map((monster) => ({ ...monster })));
    players.push(...addedPlayers.map((player) => ({ ...player })));
    const participants =
      mode === 'library'
        ? state.preparation.map((character) => character.clone())
        : this.sorted(
            createDemoParticipants(
              monsters,
              players,
              state.deceasedPlayerNames,
              mode === 'combat',
            ),
          );
    const nextState = {
      ...state,
      monsters,
      players,
      preparation: mode === 'library' ? state.preparation : participants,
    };

    if (this.combat.isCombatActive()) return result('combat-active');
    if (this.libraryEditing.isEditing()) return result('library-editing');
    if (
      addedMonsters.length > 0 ||
      addedPlayers.length > 0 ||
      mode !== 'library'
    ) {
      if (
        !this.storage.saveLibraryPreparationState(nextState, snapshot.snapshot)
      ) {
        const latest = this.storage.loadLibraryPreparationSnapshot();
        return result(
          latest?.snapshot === snapshot.snapshot
            ? 'storage-error'
            : 'stale-state',
        );
      }
    }

    this.library.reload();
    this.syncLibrary();
    if (mode === 'library')
      return result(null, addedMonsters.length, addedPlayers.length);

    this.setCharacters(participants);
    this.invalidStoredState.set(false);
    this.rosterWriteError.set(false);
    if (mode === 'preparation')
      return result(null, addedMonsters.length, addedPlayers.length);

    if (!this.beginCombat())
      return result(
        'combat-start-failed',
        addedMonsters.length,
        addedPlayers.length,
      );
    if (!this.combat.startCombat(this.characters())) {
      this.rosterWriteError.set(true);
      return result(
        'combat-start-failed',
        addedMonsters.length,
        addedPlayers.length,
      );
    }
    this.rosterWriteError.set(false);
    return result(null, addedMonsters.length, addedPlayers.length);
  }

  finishCombat(): boolean {
    if (this.invalidStoredState()) return false;
    const characters = this.preparedCharactersAfterCombat();
    if (!this.storage.savePreparation(characters)) {
      this.rosterWriteError.set(true);
      return false;
    }
    if (!this.combat.finishCombat()) {
      this.rosterWriteError.set(true);
      return false;
    }
    this.setCharacters(characters);
    const sessionCleared = this.storage.clearCombatSession();
    this.rosterWriteError.set(!sessionCleared);
    if (!sessionCleared) return false;
    this.pendingAutomaticEndCharacterName = null;
    this.pendingAutomaticEndCharacterType = null;
    this.automaticCombatEndNotice.set(null);
    this.allMonstersDeadNotice.set(false);
    return true;
  }

  persistCurrentState(): boolean {
    if (this.invalidStoredState()) return false;
    const saved = this.combat.isOnCombat()
      ? this.storage.saveCombatSession(this.characters())
      : this.storage.savePreparation(this.characters());
    this.rosterWriteError.set(!saved);
    return saved;
  }

  applyCommittedLibraryChange(state: LibraryPreparationState): void {
    if (this.combat.isOnCombat()) return;
    this.library.reload();
    this.syncLibrary();
    this.setCharacters(state.preparation.map((character) => character.clone()));
    this.invalidStoredState.set(false);
    this.rosterWriteError.set(false);
  }

  isCombatActive(): boolean {
    return this.combat.isCombatActive();
  }

  hasDeceasedPlayerName(name: string): boolean {
    return this.library.hasDeceasedPlayerName(name);
  }

  setPlayerState(character: Character, playerState: PlayerState): boolean {
    if (this.invalidStoredState() || !this.isPlayerState(playerState))
      return false;
    const current = this.find(character.id);
    if (!current?.isPlayer) return false;
    if (current.playerState === 'dead') {
      if (playerState !== 'dead') return false;
      if (
        this.combat.isOnCombat() &&
        !this.characters().some((participant) => !participant.isDead)
      )
        return this.retryAutomaticCombatEnd();
      return true;
    }
    if (current.playerState === playerState) return true;

    if (playerState === 'dead') {
      if (!this.library.markPlayerDead(current.name)) {
        this.syncLibrary();
        return false;
      }
      this.syncLibrary();
    }

    const updated = this.patch(this.characters(), [
      [current, (participant) => (participant.playerState = playerState)],
    ]);
    if (
      playerState === 'dead' &&
      this.combat.isOnCombat() &&
      !updated.some((participant) => !participant.isDead)
    )
      return this.finishCombatAfterDeath(current, updated);

    const activeId = this.combat.turnState().activeId;
    if (
      playerState === 'dead' &&
      this.combat.isOnCombat() &&
      activeId === current.id
    )
      if (updated.some((participant) => participant.canTakeTurn))
        this.combat.nextTurn(updated);
      else this.combat.setActiveId(null);

    this.setCharacters(updated);
    const saved = this.saveCurrentRoster(updated);
    this.rosterWriteError.set(!saved);
    return saved && !this.combat.hasWriteError();
  }

  setFled(character: Character, isFled: boolean): boolean {
    if (this.invalidStoredState() || !this.combat.isOnCombat()) return false;
    const current = this.find(character.id);
    if (!current || current.isDead) return false;
    if (current.isFled === isFled) return true;
    const updated = this.patch(this.characters(), [
      [current, (participant) => (participant.isFled = isFled)],
    ]);
    const wasPaused = !this.characters().some(
      (participant) => participant.canTakeTurn,
    );
    if (isFled && this.combat.turnState().activeId === current.id) {
      if (updated.some((participant) => participant.canTakeTurn))
        this.combat.nextTurn(updated);
      else this.combat.setActiveId(null);
    } else if (!isFled && wasPaused) {
      this.combat.setActiveId(current.id);
    }
    this.setCharacters(updated);
    const saved = this.saveCurrentRoster(updated);
    this.rosterWriteError.set(!saved);
    return saved && !this.combat.hasWriteError();
  }

  clearAutomaticCombatEndNotice(): void {
    this.automaticCombatEndNotice.set(null);
  }

  clearAllMonstersDeadNotice(): void {
    this.allMonstersDeadNotice.set(false);
  }

  canRetryAutomaticCombatEnd(): boolean {
    if (!this.combat.isOnCombat()) return false;
    const participants = this.characters();
    if (this.pendingAutomaticEndCharacterType === 'monster')
      return this.canFinishAfterLastMonsterDeath(participants);
    return (
      participants.length > 0 &&
      participants.every((participant) => participant.isDead) &&
      participants.some((participant) => participant.isPlayer)
    );
  }

  retryAutomaticCombatEnd(): boolean {
    const participants = this.characters();
    if (!this.canRetryAutomaticCombatEnd()) return false;
    if (this.pendingAutomaticEndCharacterType === 'monster') {
      const pendingName = this.pendingAutomaticEndCharacterName
        ?.trim()
        .toLowerCase();
      const deadMonster = participants.find(
        (participant) =>
          !participant.isPlayer &&
          participant.isDead &&
          participant.name.trim().toLowerCase() === pendingName,
      );
      return deadMonster
        ? this.finishCombatAfterDeath(deadMonster, participants, true)
        : false;
    }
    if (participants.some((participant) => !participant.isDead)) return false;
    const pendingName = this.pendingAutomaticEndCharacterName
      ?.trim()
      .toLowerCase();
    const deadCharacter =
      participants.find(
        (participant) =>
          participant.isPlayer &&
          participant.isDead &&
          participant.name.trim().toLowerCase() === pendingName,
      ) ??
      participants.find(
        (participant) => participant.isPlayer && participant.isDead,
      );
    return deadCharacter
      ? this.finishCombatAfterDeath(deadCharacter, participants)
      : false;
  }

  reloadCurrentState(): void {
    const loaded = this.storage.loadCurrentCharacters(
      this.combat.isOnCombat(),
      true,
    );
    this.pendingAutomaticEndCharacterName =
      this.storage.automaticEndCharacterName;
    this.pendingAutomaticEndCharacterType =
      this.storage.automaticEndCharacterType;
    this.library.reload();
    this.syncLibrary();
    const reconciled = this.reconcileLibraryDeaths(loaded);
    this.setCharacters(reconciled);
    this.invalidStoredState.set(this.storage.hasInvalidCurrentState);
    const changed = reconciled.some(
      (character, index) => character !== loaded[index],
    );
    if (changed) this.rosterWriteError.set(!this.saveCurrentRoster(reconciled));
    else this.rosterWriteError.set(false);
    this.recoverActiveTurnAfterDeath();
    this.recoverAutomaticCombatEnd();
  }

  addCharacter(character: Character): void {
    if (
      this.libraryEditing.isEditing() ||
      this.isDeadPlayerName(character) ||
      this.pendingLibraryAddition()
    )
      return;
    if (!character.isPlayer && character.monsterNumber === null)
      character.monsterNumber = this.nextMonsterNumber();
    if (!this.combat.isOnCombat() && !character.isPlayer) {
      const planned = this.libraryChanges.planParticipantAddition(character);
      if (!planned.ok) {
        this.libraryWriteError.set(true);
        return;
      }
      if (planned.value) {
        if (
          planned.value.participantChanges.length > 0 ||
          planned.value.templateChanges.length > 0
        ) {
          this.pendingLibraryAdditionState.set(planned.value);
          return;
        }
        const committed = this.libraryChanges.commitLibraryChange(
          planned.value,
        );
        if (!committed.ok) {
          this.libraryWriteError.set(true);
          return;
        }
        this.applyCommittedLibraryChange(committed.value.state);
        return;
      }
    }
    this.state.update((characters) => [...characters, character]);
    if (!this.combat.isOnCombat()) {
      this.library.save(character);
      this.syncLibrary();
    }
    this.persistCurrentState();
  }

  confirmPendingLibraryAddition(): boolean {
    const plan = this.pendingLibraryAddition();
    if (!plan) return false;
    const committed = this.libraryChanges.commitLibraryChange(plan);
    this.pendingLibraryAdditionState.set(null);
    if (!committed.ok) {
      this.libraryWriteError.set(true);
      return false;
    }
    this.applyCommittedLibraryChange(committed.value.state);
    return true;
  }

  cancelPendingLibraryAddition(): void {
    this.pendingLibraryAdditionState.set(null);
  }

  remove(character: Character): void {
    const characters = this.characters();
    if (
      this.combat.isOnCombat() &&
      this.combat.turnState().activeId === character.id
    )
      this.combat.nextTurn(characters);
    const updated = characters.filter(
      (participant) => participant !== character,
    );
    if (updated.length !== characters.length) this.commitCharacters(updated);
  }

  updateStatus(character: Character, status: string): void {
    this.commitCharacters(
      this.patch(this.characters(), [
        [character, (participant) => (participant.status = status)],
      ]),
    );
  }

  applyDamage(character: Character, amount: number): Character | undefined {
    if (
      character.isPlayer ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      character.isDefeated ||
      character.isFled
    )
      return undefined;
    const characters = this.characters();
    const index = characters.indexOf(character);
    if (index < 0) return undefined;
    const updated = this.patch(characters, [
      [character, (participant) => participant.takeDamage(amount)],
    ]);
    const damaged = updated[index];
    if (!character.isDead && damaged.isDead && this.combat.isOnCombat())
      this.handleMonsterDeath(damaged, updated);
    else this.commitCharacters(updated);
    return damaged;
  }

  applyHeal(character: Character, amount: number): void {
    if (
      character.isPlayer ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      character.isDead ||
      character.isFled
    )
      return;
    this.commitCharacters(
      this.patch(this.characters(), [
        [character, (participant) => participant.heal(amount)],
      ]),
    );
  }

  configureHitPoints(character: Character, maxHitPoint: number | null): void {
    if (
      character.isPlayer ||
      (maxHitPoint !== null &&
        (!Number.isFinite(maxHitPoint) || maxHitPoint < 0)) ||
      (maxHitPoint === null && !character.isPlayer)
    )
      return;
    const current = this.find(character.id);
    if (!current || current.isDead) return;
    const updated = this.patch(this.characters(), [
      [
        current,
        (participant) => {
          participant.maxHitPoint = maxHitPoint;
          participant.setCurrentHitPoint(maxHitPoint);
        },
      ],
    ]);
    const configured = updated.find(
      (participant) => participant.id === current.id,
    );
    if (configured?.isDead && this.combat.isOnCombat())
      this.handleMonsterDeath(configured, updated);
    else this.commitCharacters(updated);
  }

  setInitiative(character: Character, initiative: number): void {
    const inCombat = this.combat.isOnCombat();
    if (!Number.isFinite(initiative) || (inCombat && initiative < 0)) return;
    const updated = this.patch(this.characters(), [
      [
        character,
        (participant) => {
          if (inCombat && participant.initiative !== initiative)
            participant.followsId = null;
          participant.setInitiative(initiative);
        },
      ],
    ]);
    this.commitCharacters(inCombat ? this.sorted(updated) : updated);
  }

  setDexterityModifier(
    character: Character,
    dexterityModifier: number | null,
  ): void {
    if (dexterityModifier !== null && !Number.isFinite(dexterityModifier))
      return;
    const updated = this.patch(this.characters(), [
      [
        character,
        (participant) => (participant.dexterityModifier = dexterityModifier),
      ],
    ]);
    this.commitCharacters(
      this.combat.isOnCombat() ? this.sorted(updated) : updated,
    );
  }

  applyInitiativeEdit(
    character: Character,
    initiative: number,
    dexterityModifier: number | null,
    tiedDexterity: Record<string, number>,
  ): void {
    const validation = this.validatePlacement({
      initiative,
      dexterity: dexterityModifier,
      tiedDexterity,
      character,
    });
    if (validation.error || validation.initiative === null) return;

    const changes: Array<[Character, (participant: Character) => void]> = [
      [
        character,
        (participant) => {
          if (participant.initiative !== validation.initiative)
            participant.followsId = null;
          participant.setInitiative(validation.initiative as number);
          if (validation.ties.length > 0)
            participant.dexterityModifier = validation.dexterityModifier;
        },
      ],
    ];
    if (validation.ties.length > 0) {
      validation.tiedWithoutDexterity.forEach((tied) => {
        changes.push([
          tied,
          (participant) =>
            (participant.dexterityModifier = validation.tiedDexterity[tied.id]),
        ]);
      });
    }
    this.commitCharacters(this.sorted(this.patch(this.characters(), changes)));
  }

  addSavedMonster(name: string): Character | null {
    return this.library.createMonster(name);
  }

  addSavedPlayer(name: string): Character | null {
    const normalizedName = name.trim().toLowerCase();
    if (
      this.characters().some(
        (character) =>
          character.isPlayer &&
          character.name.trim().toLowerCase() === normalizedName,
      )
    )
      return null;
    return this.library.createPlayer(normalizedName);
  }

  hasPlayer(name: string): boolean {
    return this.playerNameConflict(name) !== null;
  }

  playerNameConflict(name: string): 'participant' | 'library' | null {
    const normalizedName = name.trim().toLowerCase();
    if (
      this.characters().some(
        (character) =>
          character.isPlayer &&
          character.name.trim().toLowerCase() === normalizedName,
      )
    )
      return 'participant';
    if (
      this.savedPlayers().some(
        (player) => player.name.trim().toLowerCase() === normalizedName,
      )
    )
      return 'library';
    return null;
  }

  exportLibrary(format: LibraryFormat = 'yaml'): string {
    return this.isCombatActive() ? '' : this.library.export(format);
  }

  importLibrary(json: string, mode: LibraryImportMode): boolean {
    this.importReportState.set(null);
    this.importErrorState.set(null);
    const planned = this.libraryChanges.planLibraryImport(json, mode);
    if (!planned.ok) {
      this.importErrorState.set(
        planned.diagnostics?.join('\n') ??
          this.libraryImportMessage(planned.error),
      );
      return false;
    }
    const committed = this.libraryChanges.commitLibraryChange(planned.value);
    if (!committed.ok) {
      this.importErrorState.set(this.libraryImportMessage(committed.error));
      return false;
    }
    this.applyCommittedLibraryChange(committed.value.state);
    this.importReportState.set(committed.value);
    return true;
  }

  private libraryImportMessage(
    error:
      | 'invalid-command'
      | 'missing-state'
      | 'missing-entry'
      | 'ambiguous-entry'
      | 'referenced-template'
      | 'invalid-import'
      | 'combat-active'
      | 'editing-closed'
      | 'editing-active'
      | 'stale-plan'
      | 'save-failed',
  ): string {
    switch (error) {
      case 'combat-active':
        return 'Importe sind während eines Kampfes gesperrt.';
      case 'stale-plan':
        return 'Bibliothek oder Vorbereitung wurden zwischenzeitlich geändert. Bitte importiere erneut.';
      case 'save-failed':
        return 'Der Import konnte nicht gespeichert werden. Bibliothek und Vorbereitung sind unverändert.';
      case 'missing-state':
        return 'Der gemeinsame Bibliothekszustand ist ungültig und wurde nicht geändert.';
      case 'invalid-import':
        return 'Die Importdaten sind ungültig, unvollständig oder widersprüchlich.';
      case 'invalid-command':
      case 'missing-entry':
      case 'ambiguous-entry':
      case 'referenced-template':
        return 'Die Importdaten konnten nicht eindeutig angewendet werden.';
      case 'editing-closed':
      case 'editing-active':
        return 'Die Bibliotheksbearbeitung ist nicht mehr geöffnet.';
    }
  }

  private syncLibrary(): void {
    this.savedMonsterState.set([...this.library.savedMonsters]);
    this.savedPlayerState.set([...this.library.savedPlayers]);
    this.libraryWriteError.set(this.library.hasWriteError);
  }

  private saveCurrentRoster(characters: Character[]): boolean {
    return this.combat.isOnCombat()
      ? this.storage.saveCombatSession(characters)
      : this.storage.savePreparation(characters);
  }

  private preparedCharactersAfterCombat(): Character[] {
    const characters = this.patch(
      this.characters(),
      this.characters().map((character) => [
        character,
        (participant: Character) => {
          participant.followsId = null;
          participant.isFled = false;
          if (participant.isPlayer) {
            participant.setInitiative(-1);
            if (!participant.isDead) participant.playerState = 'normal';
          }
        },
      ]),
    );
    return characters
      .filter((character) => character.isPlayer && !character.isDead)
      .sort((a, b) =>
        a.name.localeCompare(b.name, 'de', { sensitivity: 'base' }),
      );
  }

  private finishCombatAfterDeath(
    deadCharacter: Character,
    participants: Character[],
    allMonstersDead = false,
  ): boolean {
    this.pendingAutomaticEndCharacterName = deadCharacter.name;
    this.pendingAutomaticEndCharacterType = deadCharacter.isPlayer
      ? 'player'
      : 'monster';
    this.allMonstersDeadNotice.set(false);
    this.setCharacters(participants);
    if (
      !this.storage.saveCombatSession(
        participants,
        deadCharacter.name,
        this.pendingAutomaticEndCharacterType,
      )
    ) {
      this.rosterWriteError.set(true);
      return false;
    }
    if (!this.storage.savePreparation([])) {
      this.rosterWriteError.set(true);
      return false;
    }
    this.rosterWriteError.set(false);
    if (!this.combat.finishCombat()) {
      const preparationRestored = this.storage.savePreparation(
        participants.filter((participant) => participant.isPlayer),
      );
      this.setCharacters(participants);
      this.rosterWriteError.set(!preparationRestored);
      return false;
    }
    this.setCharacters([]);
    const sessionCleared = this.storage.clearCombatSession();
    this.rosterWriteError.set(!sessionCleared);
    this.automaticCombatEndNotice.set({
      name: allMonstersDead ? null : deadCharacter.name,
      reason: 'Es gibt keine zugfähige Figur mehr.',
      removedParticipantCount: participants.length,
      ...(allMonstersDead ? { allMonstersDead: true } : {}),
    });
    if (sessionCleared) {
      this.pendingAutomaticEndCharacterName = null;
      this.pendingAutomaticEndCharacterType = null;
    }
    return sessionCleared;
  }

  private reconcileLibraryDeaths(characters: Character[]): Character[] {
    const deadNames = new Set(
      this.savedPlayers()
        .filter((player) => !player.isAlive)
        .map((player) => player.name.trim().toLowerCase()),
    );
    return this.patch(
      characters,
      characters
        .filter(
          (character) =>
            character.isPlayer &&
            character.playerState !== 'dead' &&
            deadNames.has(character.name.trim().toLowerCase()),
        )
        .map((character) => [
          character,
          (participant: Character) => (participant.playerState = 'dead'),
        ]),
    );
  }

  private recoverAutomaticCombatEnd(): void {
    if (!this.combat.isOnCombat()) return;
    const participants = this.characters();
    if (this.pendingAutomaticEndCharacterType === 'monster') {
      if (!this.canFinishAfterLastMonsterDeath(participants)) return;
      const pendingName = this.pendingAutomaticEndCharacterName
        ?.trim()
        .toLowerCase();
      const deadMonster = participants.find(
        (participant) =>
          !participant.isPlayer &&
          participant.isDead &&
          participant.name.trim().toLowerCase() === pendingName,
      );
      if (deadMonster)
        this.finishCombatAfterDeath(deadMonster, participants, true);
      return;
    }
    if (participants.some((participant) => !participant.isDead)) return;
    const pendingName = this.pendingAutomaticEndCharacterName
      ?.trim()
      .toLowerCase();
    const deadPlayers = participants.filter(
      (participant) =>
        participant.isPlayer &&
        participant.isDead &&
        this.savedPlayers().some(
          (player) =>
            !player.isAlive &&
            player.name.trim().toLowerCase() ===
              participant.name.trim().toLowerCase(),
        ),
    );
    const deadCharacter =
      deadPlayers.find(
        (participant) => participant.name.trim().toLowerCase() === pendingName,
      ) ?? deadPlayers[0];
    if (deadCharacter) this.finishCombatAfterDeath(deadCharacter, participants);
  }

  private handleMonsterDeath(
    deadMonster: Character,
    participants: Character[],
  ): void {
    const allMonstersDead = this.areAllMonstersDead(participants);
    if (
      allMonstersDead &&
      !participants.some((participant) => participant.canTakeTurn)
    ) {
      this.finishCombatAfterDeath(deadMonster, participants, true);
      return;
    }

    if (this.combat.turnState().activeId === deadMonster.id) {
      if (participants.some((participant) => participant.canTakeTurn))
        this.combat.nextTurn(participants);
      else this.combat.setActiveId(null);
    }
    this.setCharacters(participants);
    const saved = this.saveCurrentRoster(participants);
    this.rosterWriteError.set(!saved);
    this.allMonstersDeadNotice.set(allMonstersDead);
  }

  private canFinishAfterLastMonsterDeath(participants: Character[]): boolean {
    const pendingName = this.pendingAutomaticEndCharacterName
      ?.trim()
      .toLowerCase();
    return (
      this.areAllMonstersDead(participants) &&
      !participants.some((participant) => participant.canTakeTurn) &&
      participants.some(
        (participant) =>
          !participant.isPlayer &&
          participant.isDead &&
          participant.name.trim().toLowerCase() === pendingName,
      )
    );
  }

  private areAllMonstersDead(participants: Character[]): boolean {
    const monsters = participants.filter(
      (participant) => !participant.isPlayer,
    );
    return monsters.length > 0 && monsters.every((monster) => monster.isDead);
  }

  private recoverActiveTurnAfterDeath(): void {
    if (!this.combat.isOnCombat()) return;
    const active = this.find(this.combat.turnState().activeId ?? '');
    if (active && !active.canTakeTurn) {
      if (this.characters().some((participant) => participant.canTakeTurn))
        this.combat.nextTurn(this.characters());
      else if (this.characters().some((participant) => !participant.isDead))
        this.combat.setActiveId(null);
    }
  }

  private isPlayerState(value: unknown): value is PlayerState {
    return (
      value === 'normal' ||
      value === 'dying' ||
      value === 'stable' ||
      value === 'dead'
    );
  }

  private nextMonsterNumber(): number {
    const numbers = this.characters()
      .filter(
        (character) => !character.isPlayer && character.monsterNumber !== null,
      )
      .map((character) => character.monsterNumber as number);
    return numbers.length === 0 ? 1 : Math.max(...numbers) + 1;
  }

  private isDeadPlayerName(character: Character): boolean {
    if (!character.isPlayer) return false;
    if (this.hasDeceasedPlayerName(character.name)) return true;
    const normalizedName = character.name.trim().toLowerCase();
    return this.savedPlayers().some(
      (player) =>
        !player.isAlive && player.name.trim().toLowerCase() === normalizedName,
    );
  }

  private sorted(characters: Character[]): Character[] {
    const originalOrder = [...characters];
    const replacements = new Map<Character, Character>();
    const current = (character: Character) =>
      replacements.get(character) ?? character;
    const compareInitiative = (a: Character, b: Character) => {
      const currentA = current(a);
      const currentB = current(b);
      if (currentA.initiative === currentB.initiative)
        return (
          (currentB.dexterityModifier ?? 0) - (currentA.dexterityModifier ?? 0)
        );
      return currentB.initiative - currentA.initiative;
    };
    const ordered: Character[] = [];
    const placed = new Set<Character>();

    const appendWithFollowers = (leaderOriginal: Character) => {
      if (placed.has(leaderOriginal)) return;
      placed.add(leaderOriginal);
      const leader = current(leaderOriginal);
      ordered.push(leader);
      originalOrder
        .filter((character) => character.followsId === leader.id)
        .forEach((follower) => {
          const currentFollower = current(follower);
          if (currentFollower.initiative !== leader.initiative) {
            const updatedFollower = currentFollower.clone();
            updatedFollower.initiative = leader.initiative;
            replacements.set(follower, updatedFollower);
          }
          appendWithFollowers(follower);
        });
    };

    const roots = originalOrder
      .filter(
        (character) =>
          !character.followsId ||
          !originalOrder.some((other) => other.id === character.followsId) ||
          character.id === character.followsId,
      )
      .sort(compareInitiative);
    roots.forEach(appendWithFollowers);
    originalOrder
      .filter((character) => !placed.has(character))
      .sort(compareInitiative)
      .forEach(appendWithFollowers);
    return ordered;
  }

  private patch(
    characters: Character[],
    changes: Array<[Character, (participant: Character) => void]>,
  ): Character[] {
    const replacements = new Map<Character, Character>();
    changes.forEach(([original, update]) => {
      if (!characters.includes(original)) return;
      let updated = replacements.get(original);
      if (!updated) {
        updated = original.clone();
        replacements.set(original, updated);
      }
      update(updated);
    });
    return characters.map(
      (character) => replacements.get(character) ?? character,
    );
  }

  private commitCharacters(characters: Character[]): void {
    this.state.set([...characters]);
    this.persistCurrentState();
  }
}
