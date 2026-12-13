export interface MonsterTemplate {
  name: string;
  maxHitPoint: number;
}

export interface PlayerTemplate {
  name: string;
  maxHitPoint: number | null;
}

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
    this.currentHitPoint = maxHitPoint;
  }

  get isDying(): boolean {
    return this.isPlayer && this.currentHitPoint === 0;
  }
  get isDead(): boolean {
    return !this.isPlayer && this.currentHitPoint === 0;
  }
  get isDefeated(): boolean {
    return this.currentHitPoint === 0;
  }
  get canTakeTurn(): boolean {
    return this.isPlayer || !this.isDead;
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
    character.status = this.status;
    character.followsId = this.followsId;
    return character;
  }

  setCurrentHitPoint(value: number | null) {
    this.currentHitPoint = value === null ? null : Math.max(0, value);
  }

  setInitiative(initiative: number) {
    this.initiative = initiative;
  }

  takeDamage(amount: number) {
    if (this.currentHitPoint !== null)
      this.setCurrentHitPoint(this.currentHitPoint - Math.max(0, amount));
  }

  heal(amount: number) {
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
