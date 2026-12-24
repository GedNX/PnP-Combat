import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
  signal,
} from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { LucideChevronDown } from '@lucide/angular';
import {
  Character,
  MonsterTemplate,
  PlayerTemplate,
} from '../../model/character.model';
import { compareNames } from '../../shared/combat-rules';

export interface SavedParticipantSelection {
  type: 'monster' | 'player';
  name: string;
}

@Component({
  selector: 'app-library-picker',
  imports: [FormField, LucideChevronDown],
  templateUrl: './library-picker.component.html',
  styleUrl: './library-picker.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LibraryPickerComponent {
  readonly onFight = input.required<boolean>();
  readonly characters = input.required<Character[]>();
  readonly savedMonsters = input.required<MonsterTemplate[]>();
  readonly savedPlayers = input.required<PlayerTemplate[]>();
  readonly mode = input<'participants' | 'monster'>('participants');
  readonly selectedName = input('');
  readonly picked = output<SavedParticipantSelection>();

  protected open = signal(false);
  protected search = signal('');
  protected readonly searchForm = form(this.search);
  protected sort = signal<'name' | 'hitPoints'>('name');
  protected sortDirections = signal<
    Record<'name' | 'hitPoints', 'asc' | 'desc'>
  >({
    name: 'asc',
    hitPoints: 'asc',
  });

  protected toggle() {
    this.open.update((open) => !open);
  }

  protected close() {
    this.open.set(false);
    this.search.set('');
  }

  protected isParticipatingPlayer(saved: PlayerTemplate) {
    return this.characters().some(
      (character) =>
        character.isPlayer &&
        character.name.trim().toLowerCase() === saved.name.trim().toLowerCase(),
    );
  }

  protected filteredSavedMonsters() {
    const search = this.search().trim().toLowerCase();
    return this.savedMonsters()
      .filter((monster) => monster.name.trim().toLowerCase().includes(search))
      .sort((a, b) =>
        this.compareEntries(a.name, a.maxHitPoint, b.name, b.maxHitPoint),
      );
  }

  protected filteredSavedPlayers() {
    const search = this.search().trim().toLowerCase();
    return this.savedPlayers()
      .filter((player) => player.name.trim().toLowerCase().includes(search))
      .sort((a, b) => this.compareEntries(a.name, null, b.name, null));
  }

  protected setSort(sort: 'name' | 'hitPoints') {
    if (this.sort() === sort) {
      this.sortDirections.update((directions) => ({
        ...directions,
        [sort]: directions[sort] === 'asc' ? 'desc' : 'asc',
      }));
    } else {
      this.sort.set(sort);
    }
  }

  protected sortDirection(sort: 'name' | 'hitPoints') {
    return this.sortDirections()[sort];
  }

  protected choose(type: 'monster' | 'player', name: string) {
    if (type === 'player') {
      const player = this.savedPlayers().find(
        (saved) =>
          saved.name.trim().toLowerCase() === name.trim().toLowerCase(),
      );
      if (!player || !player.isAlive || this.isParticipatingPlayer(player))
        return;
    }
    this.picked.emit({ type, name });
    this.close();
  }

  private compareEntries(
    nameA: string,
    hitPointsA: number | null,
    nameB: string,
    hitPointsB: number | null,
  ) {
    let result: number;
    if (this.sort() === 'hitPoints') {
      if (hitPointsA === null)
        result = hitPointsB === null ? compareNames(nameA, nameB) : 1;
      else if (hitPointsB === null) result = -1;
      else
        result =
          hitPointsA !== hitPointsB
            ? hitPointsA - hitPointsB
            : compareNames(nameA, nameB);
    } else {
      result = compareNames(nameA, nameB);
    }
    return this.sortDirections()[this.sort()] === 'asc' ? result : -result;
  }
}
