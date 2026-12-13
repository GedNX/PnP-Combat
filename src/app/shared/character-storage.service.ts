import { Injectable } from '@angular/core';
import {
  Character,
  createCharacterId,
  legacyCharacterKey,
  MonsterTemplate,
  PlayerTemplate,
} from '../model/character.model';
import { BrowserStorageService, STORAGE_KEYS } from './browser-storage.service';

@Injectable({ providedIn: 'root' })
export class CharacterStorageService {
  constructor(private readonly storage: BrowserStorageService) {}

  loadMonsters(): MonsterTemplate[] {
    const stored = this.storage.read<unknown>(STORAGE_KEYS.monsters, []);
    return Array.isArray(stored) ? stored.filter(this.isMonsterTemplate) : [];
  }

  saveMonsters(monsters: MonsterTemplate[]): void {
    this.storage.write(STORAGE_KEYS.monsters, monsters);
  }

  loadPlayers(): PlayerTemplate[] {
    const stored = this.storage.read<unknown>(STORAGE_KEYS.players, []);
    return Array.isArray(stored) ? stored.filter(this.isPlayerTemplate) : [];
  }

  savePlayers(players: PlayerTemplate[]): void {
    this.storage.write(STORAGE_KEYS.players, players);
  }

  loadCurrentCharacters(combatActive: boolean): Character[] {
    const combatCharacters = combatActive
      ? this.loadCharacters(STORAGE_KEYS.session)
      : null;
    return combatCharacters ?? this.loadCharacters(STORAGE_KEYS.preparation) ?? [];
  }

  savePreparation(characters: Character[]): void {
    this.storage.write(STORAGE_KEYS.preparation, characters);
  }

  saveCombatSession(characters: Character[]): void {
    this.storage.write(STORAGE_KEYS.session, characters);
  }

  clearCombatSession(): void {
    this.storage.remove(STORAGE_KEYS.session);
  }

  private loadCharacters(storageKey: string): Character[] | null {
    const stored = this.storage.read<unknown>(storageKey, null);
    if (!Array.isArray(stored) || stored.length === 0) return null;

    const valid = stored.every((item) =>
      typeof item?.name === 'string' && item.name.trim().length > 0 &&
      typeof item.isPlayer === 'boolean' &&
      (item.maxHitPoint === null || (Number.isFinite(item.maxHitPoint) && item.maxHitPoint >= 0)),
    );
    if (!valid) return null;

    const usedMonsterNumbers = new Set<number>();
    const usedIds = new Set<string>();
    let nextMonsterNumber = 1;
    const characters = stored.map((item) => {
      let monsterNumber = typeof item.monsterNumber === 'number' &&
        Number.isInteger(item.monsterNumber) && item.monsterNumber > 0
        ? item.monsterNumber
        : null;
      if (!item.isPlayer) {
        while (monsterNumber === null || usedMonsterNumbers.has(monsterNumber)) {
          monsterNumber = nextMonsterNumber++;
        }
        usedMonsterNumbers.add(monsterNumber);
        nextMonsterNumber = Math.max(nextMonsterNumber, monsterNumber + 1);
      } else {
        monsterNumber = null;
      }
      let id = typeof item.id === 'string' && item.id.trim().length > 0 && !usedIds.has(item.id)
        ? item.id
        : createCharacterId();
      while (usedIds.has(id)) id = createCharacterId();
      usedIds.add(id);
      const character = new Character(
        item.name,
        item.maxHitPoint,
        item.isPlayer,
        item.dexterityModifier ?? null,
        monsterNumber,
        id,
      );
      character.initiative = typeof item.initiative === 'number' ? item.initiative : -1;
      character.status = typeof item.status === 'string' ? item.status : '';
      character.setCurrentHitPoint(item.currentHitPoint ?? item.maxHitPoint);
      return character;
    });
    const idsByLegacyKey = new Map<string, string>();
    characters.forEach((character) => {
      const legacyKey = legacyCharacterKey(character);
      if (!idsByLegacyKey.has(legacyKey)) idsByLegacyKey.set(legacyKey, character.id);
    });
    return characters.map((character, index) => {
      const item = stored[index];
      character.followsId = typeof item.followsId === 'string' && item.followsId.trim().length > 0
        ? item.followsId
        : typeof item.followsKey === 'string'
          ? idsByLegacyKey.get(item.followsKey) ?? null
          : null;
      return character;
    });
  }

  private isMonsterTemplate(value: unknown): value is MonsterTemplate {
    const monster = value as MonsterTemplate;
    return typeof monster?.name === 'string' && monster.name.trim().length > 0 &&
      Number.isFinite(monster.maxHitPoint) && monster.maxHitPoint >= 0;
  }

  private isPlayerTemplate(value: unknown): value is PlayerTemplate {
    const player = value as PlayerTemplate;
    return typeof player?.name === 'string' && player.name.trim().length > 0 &&
      (player.maxHitPoint === null || (Number.isFinite(player.maxHitPoint) && player.maxHitPoint >= 0));
  }

}
