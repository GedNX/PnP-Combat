import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { LucideX } from '@lucide/angular';
import { NotificationService } from '../notification.service';

@Component({
  selector: 'app-notification',
  imports: [LucideX],
  templateUrl: './notification.component.html',
  styleUrl: './notification.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationComponent {
  protected readonly notification = inject(NotificationService);
  readonly insideDialog = input(false);
  protected readonly message = computed(() => {
    if (!this.insideDialog() && this.notification.dialogOpen()) return null;
    return this.notification.message();
  });
}
