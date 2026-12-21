import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class LibraryEditingService {
  private readonly editingState = signal(false);
  readonly isEditing = this.editingState.asReadonly();

  setEditing(editing: boolean): void {
    this.editingState.set(editing);
  }
}
