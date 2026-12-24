import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NotificationComponent } from './shared/notification/notification.component';

@Component({
  selector: 'app-root',
  imports: [NotificationComponent, RouterOutlet],
  template: `
    <router-outlet />
    <app-notification />
  `,
})
export class AppComponent {}
