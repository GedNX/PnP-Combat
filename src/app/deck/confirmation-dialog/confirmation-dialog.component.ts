import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  signal,
  ViewChild,
} from '@angular/core';

@Component({
  selector: 'app-confirmation-dialog',
  templateUrl: './confirmation-dialog.component.html',
  styleUrl: './confirmation-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmationDialogComponent {
  @ViewChild('dialog', { static: true })
  private dialog!: ElementRef<HTMLDialogElement>;

  dialogId = input.required<string>();
  protected readonly title = signal('');
  protected readonly messageBeforeName = signal('');
  protected readonly characterName = signal('');
  protected readonly messageAfterName = signal('');
  protected readonly confirmLabel = signal('Bestätigen');
  private resolveRequest: ((confirmed: boolean) => void) | null = null;

  requestConfirmation(
    title: string,
    messageBeforeName: string,
    characterName: string,
    messageAfterName: string,
    confirmLabel = 'Bestätigen',
  ): Promise<boolean> {
    this.title.set(title);
    this.messageBeforeName.set(messageBeforeName);
    this.characterName.set(characterName);
    this.messageAfterName.set(messageAfterName);
    this.confirmLabel.set(confirmLabel);

    return new Promise((resolve) => {
      this.resolveRequest = resolve;
      this.dialog.nativeElement.returnValue = '';
      this.dialog.nativeElement.showModal();
    });
  }

  protected onClose(): void {
    const confirmed = this.dialog.nativeElement.returnValue === 'confirm';
    const resolve = this.resolveRequest;
    this.resolveRequest = null;
    resolve?.(confirmed);
  }
}
