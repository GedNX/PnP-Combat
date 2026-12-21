import { Injectable, signal } from '@angular/core';
import { Character } from '../model/character.model';
import { BrowserStorageService, STORAGE_KEYS } from './browser-storage.service';
import { firstEligibleId, resolveActiveId } from './combat-rules';
import { LibraryEditingService } from './library-editing.service';

export interface TurnState {
  round: number;
  activeId: string | null;
}

@Injectable({ providedIn: 'root' })
export class CombatService {
  private readonly activeState = signal(false);
  readonly isOnCombat = this.activeState.asReadonly();
  private readonly storageWriteFailed = signal(false);
  readonly hasWriteError = this.storageWriteFailed.asReadonly();
  private readonly turn = signal<TurnState>({ round: 1, activeId: null });
  readonly turnState = this.turn.asReadonly();

  constructor(
    private readonly storage: BrowserStorageService,
    private readonly libraryEditing: LibraryEditingService = new LibraryEditingService(),
  ) {
    this.reload();
  }

  reload(): void {
    this.storageWriteFailed.set(false);
    this.activeState.set(this.storage.readText(STORAGE_KEYS.active) === 'true');
    const stored = this.storage.read<unknown>(STORAGE_KEYS.turn, null);
    this.turn.set({ round: 1, activeId: null });
    const storedTurn = stored as
      (Partial<TurnState> & { activeKey?: unknown }) | null;
    if (
      storedTurn &&
      typeof storedTurn === 'object' &&
      Number.isInteger(storedTurn.round) &&
      (storedTurn.round as number) >= 1 &&
      (storedTurn.activeId === null ||
        typeof storedTurn.activeId === 'string' ||
        storedTurn.activeKey === null ||
        typeof storedTurn.activeKey === 'string')
    ) {
      this.turn.set({
        round: storedTurn.round as number,
        activeId:
          typeof storedTurn.activeId === 'string'
            ? storedTurn.activeId
            : typeof storedTurn.activeKey === 'string'
              ? storedTurn.activeKey
              : null,
      });
    }
  }

  isCombatActive(): boolean {
    return (
      this.isOnCombat() || this.storage.readText(STORAGE_KEYS.active) === 'true'
    );
  }

  startCombat(characters: Character[]): boolean {
    if (this.libraryEditing.isEditing()) return false;
    this.storageWriteFailed.set(false);
    const previousTurn = this.turnState();
    const previousTurnRaw = this.storage.readText(STORAGE_KEYS.turn);
    const turn = { round: 1, activeId: firstEligibleId(characters) };
    if (!this.storage.write(STORAGE_KEYS.turn, turn)) {
      this.storageWriteFailed.set(true);
      return false;
    }
    if (!this.storage.writeText(STORAGE_KEYS.active, 'true')) {
      if (previousTurnRaw === null) this.storage.remove(STORAGE_KEYS.turn);
      else this.storage.writeText(STORAGE_KEYS.turn, previousTurnRaw);
      this.activeState.set(
        this.storage.readText(STORAGE_KEYS.active) === 'true',
      );
      this.turn.set(previousTurn);
      this.storageWriteFailed.set(true);
      return false;
    }
    this.activeState.set(true);
    this.turn.set(turn);
    return true;
  }

  nextTurn(characters: Character[]): void {
    if (characters.length === 0) return;

    const state = this.turnState();
    const activeId = resolveActiveId(characters, state.activeId);
    if (!activeId) return;
    const currentIndex = characters.findIndex(
      (character) => character.id === activeId,
    );

    for (let offset = 1; offset <= characters.length; offset++) {
      const index = (currentIndex + offset) % characters.length;
      const character = characters[index];
      if (character.canTakeTurn) {
        this.saveTurn({
          round: state.round + (index <= currentIndex ? 1 : 0),
          activeId: character.id,
        });
        return;
      }
    }
  }

  finishCombat(): boolean {
    const wasActive = this.isOnCombat();
    if (!this.storage.writeText(STORAGE_KEYS.active, 'false')) {
      this.storageWriteFailed.set(true);
      return false;
    }
    if (!this.storage.remove(STORAGE_KEYS.turn)) {
      this.storage.writeText(STORAGE_KEYS.active, String(wasActive));
      this.storageWriteFailed.set(true);
      return false;
    }
    this.activeState.set(false);
    this.turn.set({ round: 1, activeId: null });
    this.storageWriteFailed.set(false);
    return true;
  }

  replaceActiveId(from: string, to: string): void {
    const turn = this.turnState();
    if (turn.activeId === from) this.saveTurn({ ...turn, activeId: to });
  }

  setActiveId(activeId: string | null): void {
    this.saveTurn({ ...this.turnState(), activeId });
  }

  private saveTurn(turn: TurnState): void {
    if (!this.storage.write(STORAGE_KEYS.turn, turn)) {
      this.storageWriteFailed.set(true);
      return;
    }
    this.turn.set(turn);
    this.storageWriteFailed.set(false);
  }
}
