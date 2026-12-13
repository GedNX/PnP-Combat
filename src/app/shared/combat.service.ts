import { Injectable, signal } from '@angular/core';
import { Character } from '../model/character.model';
import { BrowserStorageService, STORAGE_KEYS } from './browser-storage.service';
import { firstEligibleId } from './combat-rules';

export interface TurnState {
  round: number;
  activeId: string | null;
}

@Injectable({ providedIn: 'root' })
export class CombatService {
  private readonly activeState = signal(false);
  readonly isOnCombat = this.activeState.asReadonly();
  private readonly turn = signal<TurnState>({ round: 1, activeId: null });
  readonly turnState = this.turn.asReadonly();

  constructor(private readonly storage: BrowserStorageService) {
    this.reload();
  }

  reload(): void {
    this.activeState.set(this.storage.readText(STORAGE_KEYS.active) === 'true');
    const stored = this.storage.read<unknown>(STORAGE_KEYS.turn, null);
    this.turn.set({ round: 1, activeId: null });
    const storedTurn = stored as Partial<TurnState> & { activeKey?: unknown } | null;
    if (
      storedTurn && typeof storedTurn === 'object' &&
      Number.isInteger(storedTurn.round) &&
      (storedTurn.round as number) >= 1 &&
      (storedTurn.activeId === null || typeof storedTurn.activeId === 'string' ||
        storedTurn.activeKey === null || typeof storedTurn.activeKey === 'string')
    ) {
      this.turn.set({
        round: storedTurn.round as number,
        activeId: typeof storedTurn.activeId === 'string'
          ? storedTurn.activeId
          : typeof storedTurn.activeKey === 'string' ? storedTurn.activeKey : null,
      });
    }
  }

  startCombat(characters: Character[]): void {
    this.activeState.set(true);
    this.persistState();
    this.saveTurn({ round: 1, activeId: firstEligibleId(characters) });
  }

  nextTurn(characters: Character[]): void {
    if (characters.length === 0) return;

    const state = this.turnState();
    const currentIndex = characters.findIndex((character) => character.id === state.activeId);
    if (currentIndex < 0) {
      const first = firstEligibleId(characters);
      if (first) this.saveTurn({ round: state.round, activeId: first });
      return;
    }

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

  finishCombat(): void {
    this.activeState.set(false);
    this.persistState();
    this.turn.set({ round: 1, activeId: null });
    this.storage.remove(STORAGE_KEYS.turn);
  }

  replaceActiveId(from: string, to: string): void {
    const turn = this.turnState();
    if (turn.activeId === from) this.saveTurn({ ...turn, activeId: to });
  }

  private saveTurn(turn: TurnState): void {
    this.turn.set(turn);
    this.storage.write(STORAGE_KEYS.turn, turn);
  }

  private persistState() {
    this.storage.writeText(STORAGE_KEYS.active, String(this.isOnCombat()));
  }
}
