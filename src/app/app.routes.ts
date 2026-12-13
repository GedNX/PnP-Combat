import { Routes } from '@angular/router';
import { DeckComponent } from './deck/deck.component';
import { DisplayViewComponent } from './deck/display-view/display-view.component';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    component: DeckComponent,
    title: 'PnP Combat',
  },
  {
    path: 'display',
    component: DisplayViewComponent,
    title: 'PnP Combat – Display',
  },
  {
    path: '**',
    redirectTo: '',
  },
];
