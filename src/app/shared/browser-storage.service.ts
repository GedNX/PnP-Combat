import { Injectable } from '@angular/core';

export const STORAGE_KEYS = {
  monsters: 'pnp-combat-monsters',
  preparation: 'pnp-combat-preparation',
  session: 'pnp-combat-session',
  active: 'pnp-combat-active',
  turn: 'pnp-combat-turn',
  players: 'pnp-combat-players',
  legacyPlayers: 'pp-combat-players',
  library: 'pnp-combat-library',
  libraryPreparation: 'pnp-combat-library-preparation',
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

  write(key: string, value: unknown): boolean {
    try {
      const storage = this.storage();
      if (!storage) return false;
      storage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  readText(key: string): string | null {
    try {
      return this.storage()?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }

  writeText(key: string, value: string): boolean {
    try {
      const storage = this.storage();
      if (!storage) return false;
      storage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  writeIfUnchanged(
    key: string,
    expected: string | null,
    value: unknown,
  ): boolean {
    try {
      const serialized = JSON.stringify(value);
      if (serialized === undefined) return false;
      const storage = this.storage();
      if (!storage || storage.getItem(key) !== expected) return false;
      storage.setItem(key, serialized);
      return true;
    } catch {
      return false;
    }
  }

  remove(key: string): boolean {
    try {
      const storage = this.storage();
      if (!storage) return false;
      storage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  }

  removeIfUnchanged(key: string, expected: string): boolean {
    try {
      const storage = this.storage();
      if (!storage || storage.getItem(key) !== expected) return false;
      storage.removeItem(key);
      return true;
    } catch {
      return false;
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
