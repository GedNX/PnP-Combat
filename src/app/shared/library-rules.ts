import { MonsterTemplate, PlayerTemplate } from '../model/character.model';

export function normalizeLibraryName(name: string): string {
  return name.trim().normalize('NFKC').toLowerCase();
}

export function isMonsterTemplate(value: unknown): value is MonsterTemplate {
  const monster = value as MonsterTemplate;
  return (
    typeof monster?.name === 'string' &&
    monster.name.trim().length > 0 &&
    Number.isFinite(monster.maxHitPoint) &&
    monster.maxHitPoint >= 0
  );
}

export function isPlayerTemplate(value: unknown): value is PlayerTemplate {
  const player = value as PlayerTemplate & { isAlive?: unknown };
  return (
    typeof player?.name === 'string' &&
    player.name.trim().length > 0 &&
    (player.isAlive === undefined || typeof player.isAlive === 'boolean')
  );
}
