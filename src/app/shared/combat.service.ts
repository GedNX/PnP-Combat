import { Injectable, signal } from '@angular/core';
import { Character } from '../model/character.model';
import { BrowserStorageService, STORAGE_KEYS } from './browser-storage.service';

export interface TurnState {
  round: number;
  activeKey: string | null;
}

@Injectable({ providedIn: 'root' })
export class CombatService {
  private readonly activeState = signal(false);
  readonly isOnCombat = this.activeState.asReadonly();
  private readonly turn = signal<TurnState>({ round: 1, activeKey: null });
  readonly turnState = this.turn.asReadonly();

  constructor(private readonly storage: BrowserStorageService) {
    this.reload();
  }

  reload(): void {
    this.activeState.set(this.storage.readText(STORAGE_KEYS.active) === 'true');
    const stored = this.storage.read<unknown>(STORAGE_KEYS.turn, null);
    this.turn.set({ round: 1, activeKey: null });
    if (
      stored && typeof stored === 'object' &&
      Number.isInteger((stored as Partial<TurnState>).round) &&
      ((stored as Partial<TurnState>).round as number) >= 1 &&
      ((stored as Partial<TurnState>).activeKey === null ||
        typeof (stored as Partial<TurnState>).activeKey === 'string')
    ) {
      this.turn.set({
        round: (stored as TurnState).round,
        activeKey: (stored as TurnState).activeKey,
      });
    }
  }

  startCombat(characters: Character[]): void {
    this.activeState.set(true);
    this.persistState();
    const first = characters.find((character) => this.canTakeTurn(character));
    this.saveTurn({ round: 1, activeKey: first?.key ?? null });
  }

  nextTurn(characters: Character[]): void {
    if (characters.length === 0) return;

    const state = this.turnState();
    const currentIndex = characters.findIndex((character) => character.key === state.activeKey);
    if (currentIndex < 0) {
      const first = characters.find((character) => this.canTakeTurn(character));
      if (first) this.saveTurn({ round: state.round, activeKey: first.key });
      return;
    }

    for (let offset = 1; offset <= characters.length; offset++) {
      const index = (currentIndex + offset) % characters.length;
      const character = characters[index];
      if (this.canTakeTurn(character)) {
        this.saveTurn({
          round: state.round + (index <= currentIndex ? 1 : 0),
          activeKey: character.key,
        });
        return;
      }
    }
  }

  finishCombat(): void {
    this.activeState.set(false);
    this.persistState();
    this.turn.set({ round: 1, activeKey: null });
    this.storage.remove(STORAGE_KEYS.turn);
  }

  private canTakeTurn(character: Character): boolean {
    return character.isPlayer || character.hitPoint !== 0;
  }

  private saveTurn(turn: TurnState): void {
    this.turn.set(turn);
    this.storage.write(STORAGE_KEYS.turn, turn);
  }

  private persistState() {
    this.storage.writeText(STORAGE_KEYS.active, String(this.isOnCombat()));
  }
}
