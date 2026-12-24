import { Injectable, OnDestroy, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class NotificationService implements OnDestroy {
  readonly message = signal<string | null>(null);
  readonly dialogOpen = signal(false);
  private timeout: ReturnType<typeof setTimeout> | null = null;

  showSuccess(message: string): void {
    this.clearTimer();
    this.message.set(message);
    this.timeout = setTimeout(() => {
      this.message.set(null);
      this.timeout = null;
    }, 5000);
  }

  dismiss(): void {
    this.clearTimer();
    this.message.set(null);
  }

  setDialogOpen(isOpen: boolean): void {
    this.dialogOpen.set(isOpen);
  }

  ngOnDestroy(): void {
    this.clearTimer();
  }

  private clearTimer(): void {
    if (this.timeout === null) return;
    globalThis.clearTimeout(this.timeout);
    this.timeout = null;
  }
}
