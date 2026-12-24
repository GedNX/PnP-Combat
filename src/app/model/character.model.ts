export interface MonsterTemplate {
  name: string;
  maxHitPoint: number;
}

export interface PlayerTemplate {
  name: string;
  isAlive: boolean;
}

export interface EncounterMonster {
  name: string;
  maxHitPoint: number;
  status: string;
}

export interface EncounterTemplate {
  name: string;
  monsters: EncounterMonster[];
}

export interface LibraryPreparationState {
  version: 2;
  monsters: MonsterTemplate[];
  players: PlayerTemplate[];
  preparation: Character[];
  deceasedPlayerNames: string[];
  encounterTemplates: EncounterTemplate[];
}

export type PlayerState = 'normal' | 'dying' | 'stable' | 'dead';

export function createCharacterId(): string {
  const cryptoApi = globalThis.crypto;
  if (typeof cryptoApi?.randomUUID === 'function')
    return cryptoApi.randomUUID();
  if (typeof cryptoApi?.getRandomValues === 'function') {
    try {
      return Array.from(
        cryptoApi.getRandomValues(new Uint8Array(16)),
        (value) => value.toString(16).padStart(2, '0'),
      ).join('');
    } catch {
      // Fall back when cryptographic randomness is unavailable.
    }
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export class Character {
  public initiative: number = -1;
  public currentHitPoint: number | null;
  public playerState: PlayerState = 'normal';
  public isFled = false;
  public status = '';
  public followsId: string | null = null;

  constructor(
    public name: string,
    public maxHitPoint: number | null,
    public isPlayer: boolean,
    public dexterityModifier: number | null = null,
    public monsterNumber: number | null = null,
    public id: string = createCharacterId(),
  ) {
    this.maxHitPoint = isPlayer ? null : maxHitPoint;
    this.currentHitPoint = this.maxHitPoint;
  }

  get isDying(): boolean {
    return this.isPlayer && this.playerState === 'dying';
  }
  get isDead(): boolean {
    return this.isPlayer
      ? this.playerState === 'dead'
      : this.currentHitPoint === 0;
  }
  get isDefeated(): boolean {
    return this.isPlayer ? this.isDead : this.currentHitPoint === 0;
  }
  get canTakeTurn(): boolean {
    return !this.isDead && !this.isFled;
  }

  clone(): Character {
    const character = new Character(
      this.name,
      this.maxHitPoint,
      this.isPlayer,
      this.dexterityModifier,
      this.monsterNumber,
      this.id,
    );
    character.initiative = this.initiative;
    character.currentHitPoint = this.currentHitPoint;
    character.playerState = this.playerState;
    character.isFled = this.isFled;
    character.status = this.status;
    character.followsId = this.followsId;
    return character;
  }

  setCurrentHitPoint(value: number | null) {
    if (this.isPlayer) {
      this.currentHitPoint = null;
      return;
    }
    this.currentHitPoint = value === null ? null : Math.max(0, value);
  }

  setInitiative(initiative: number) {
    this.initiative = initiative;
  }

  takeDamage(amount: number) {
    if (this.isPlayer || this.isFled) return;
    if (this.currentHitPoint !== null)
      this.setCurrentHitPoint(this.currentHitPoint - Math.max(0, amount));
  }

  heal(amount: number) {
    if (this.isPlayer || this.isFled) return;
    if (this.currentHitPoint !== null && this.maxHitPoint !== null)
      this.setCurrentHitPoint(
        Math.min(this.maxHitPoint, this.currentHitPoint + Math.max(0, amount)),
      );
  }
}

export function legacyCharacterKey(character: Character): string {
  return character.isPlayer
    ? `player:${character.name.trim().toLowerCase()}`
    : `monster:${character.monsterNumber}`;
}
