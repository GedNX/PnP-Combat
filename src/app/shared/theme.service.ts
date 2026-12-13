import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { BrowserStorageService, STORAGE_KEYS } from './browser-storage.service';

type Theme = 'dark' | 'light';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly window = this.document.defaultView;
  private readonly storage = inject(BrowserStorageService);
  private readonly currentMode = signal<Theme>('dark');
  readonly mode = this.currentMode.asReadonly();

  constructor() {
    this.apply(this.storage.readText(STORAGE_KEYS.theme));
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEYS.theme || event.key === null) {
        this.apply(event.newValue);
      }
    };
    this.window?.addEventListener('storage', onStorage);
    inject(DestroyRef).onDestroy(() =>
      this.window?.removeEventListener('storage', onStorage),
    );
  }

  toggle(): void {
    const next = this.mode() === 'dark' ? 'light' : 'dark';
    this.apply(next);
    this.storage.writeText(STORAGE_KEYS.theme, next);
  }

  private apply(value: string | null): void {
    const mode: Theme = value === 'light' ? 'light' : 'dark';
    this.currentMode.set(mode);
    this.document.documentElement.dataset['theme'] = mode;
  }
}
