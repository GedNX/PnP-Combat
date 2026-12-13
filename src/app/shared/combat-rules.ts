import { Character } from '../model/character.model';

export function parseInitiative(
  input: string | number | null | undefined,
): number | null {
  if (
    input === null ||
    input === undefined ||
    (typeof input === 'string' && input.trim() === '')
  )
    return null;
  const initiative = Number(input);
  return Number.isFinite(initiative) && initiative >= 0 ? initiative : null;
}

export function parseOptionalNumber(
  input?: string | number | null,
): number | null {
  if (
    input === null ||
    input === undefined ||
    (typeof input === 'string' && input.trim() === '')
  )
    return null;
  const value = Number(input);
  return Number.isFinite(value) ? value : null;
}

export function parseHitPoints(
  input: string,
  isPlayer: boolean,
): { valid: boolean; value: number | null } {
  if (input.trim() === '') return { valid: isPlayer, value: null };
  const value = Number(input);
  return Number.isFinite(value) && value >= 0
    ? { valid: true, value }
    : { valid: false, value: null };
}

export function firstEligibleId(characters: Character[]): string | null {
  return characters.find((character) => character.canTakeTurn)?.id ?? null;
}

export function resolveActiveId(
  characters: Character[],
  activeId: string | null,
): string | null {
  if (activeId && characters.some((character) => character.id === activeId))
    return activeId;
  return firstEligibleId(characters);
}

export function compareNames(nameA: string, nameB: string): number {
  return nameA.localeCompare(nameB, 'de', { sensitivity: 'base' });
}

export function monsterNumberOf(character: Character): number | null {
  return character.isPlayer ? null : character.monsterNumber;
}
