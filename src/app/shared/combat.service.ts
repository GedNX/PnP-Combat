import { Injectable } from '@angular/core';
import { Character } from '../model/character.model';

export interface TurnState {
  round: number;
  activeKey: string | null;
}

@Injectable({ providedIn: 'root' })
export class CombatService {
  private readonly combatStorageKey = 'pnp-combat-active';
  private readonly turnStorageKey = 'pnp-combat-turn';
  private onCombat = typeof localStorage !== 'undefined' && localStorage.getItem(this.combatStorageKey) === 'true';
  private turn: TurnState = { round: 1, activeKey: null };

  isOnCombat(): boolean {
    if (typeof localStorage !== 'undefined')
      return localStorage.getItem(this.combatStorageKey) === 'true';
    return this.onCombat;
  }

  turnState(): TurnState {
    if (typeof localStorage !== 'undefined') {
      try {
        const stored = JSON.parse(localStorage.getItem(this.turnStorageKey) ?? 'null') as Partial<TurnState> | null;
        if (
          stored && Number.isInteger(stored.round) && (stored.round as number) >= 1 &&
          (stored.activeKey === null || typeof stored.activeKey === 'string')
        ) {
          this.turn = { round: stored.round as number, activeKey: stored.activeKey ?? null };
        }
      } catch {
        return { ...this.turn };
      }
    }
    return { ...this.turn };
  }

  startCombat(characters: Character[]): void {
    this.onCombat = true;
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
    this.onCombat = false;
    this.persistState();
    this.turn = { round: 1, activeKey: null };
    if (typeof localStorage !== 'undefined') localStorage.removeItem(this.turnStorageKey);
  }

  private canTakeTurn(character: Character): boolean {
    return character.isPlayer || character.hitPoint !== 0;
  }

  private saveTurn(turn: TurnState): void {
    this.turn = turn;
    if (typeof localStorage !== 'undefined')
      localStorage.setItem(this.turnStorageKey, JSON.stringify(turn));
  }

  private persistState() {
    if (typeof localStorage !== 'undefined') localStorage.setItem(this.combatStorageKey, String(this.onCombat));
  }
}
