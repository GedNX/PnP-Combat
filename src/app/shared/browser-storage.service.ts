import { Injectable } from '@angular/core';

export const STORAGE_KEYS = {
  monsters: 'pnp-combat-monsters',
  preparation: 'pnp-combat-preparation',
  session: 'pnp-combat-session',
  active: 'pnp-combat-active',
  turn: 'pnp-combat-turn',
  players: 'pnp-combat-players',
  theme: 'pnp-combat-theme',
  displayRotation: 'pnp-combat-display-rotation',
} as const;

@Injectable({ providedIn: 'root' })
export class BrowserStorageService {
  read<T>(key: string, fallback: T): T {
    const stored = this.readText(key);
    if (stored === null) return fallback;
    try {
      return JSON.parse(stored) as T;
    } catch {
      return fallback;
    }
  }

  write(key: string, value: unknown): void {
    try {
      this.storage()?.setItem(key, JSON.stringify(value));
    } catch {
      // Storage can be unavailable or full.
    }
  }

  readText(key: string): string | null {
    try {
      return this.storage()?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }

  writeText(key: string, value: string): void {
    try {
      this.storage()?.setItem(key, value);
    } catch {
      // Storage can be unavailable or full.
    }
  }

  remove(key: string): void {
    try {
      this.storage()?.removeItem(key);
    } catch {
      // Storage can be unavailable.
    }
  }

  private storage(): Storage | null {
    try {
      return typeof localStorage === 'undefined' ? null : localStorage;
    } catch {
      return null;
    }
  }
}