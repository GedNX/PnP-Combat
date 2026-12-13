import { Character } from '../model/character.model';
import {
  firstEligibleId,
  parseHitPoints,
  parseInitiative,
  parseOptionalNumber,
  resolveActiveId,
} from './combat-rules';

describe('combat rules', () => {
  describe('parseInitiative', () => {
    it('rejects empty, invalid, and negative values', () => {
      expect(parseInitiative('')).toBeNull();
      expect(parseInitiative('   ')).toBeNull();
      expect(parseInitiative('invalid')).toBeNull();
      expect(parseInitiative('-1')).toBeNull();
    });

    it('accepts finite non-negative values', () => {
      expect(parseInitiative('0')).toBe(0);
      expect(parseInitiative('12.5')).toBe(12.5);
    });
  });

  describe('parseOptionalNumber', () => {
    it('returns null for empty, undefined, and invalid input', () => {
      expect(parseOptionalNumber()).toBeNull();
      expect(parseOptionalNumber('')).toBeNull();
      expect(parseOptionalNumber('invalid')).toBeNull();
      expect(parseOptionalNumber('Infinity')).toBeNull();
    });

    it('accepts finite values including negative modifiers', () => {
      expect(parseOptionalNumber('-2')).toBe(-2);
      expect(parseOptionalNumber('0')).toBe(0);
    });
  });

  describe('parseHitPoints', () => {
    it('allows players to omit hit points but requires them for monsters', () => {
      expect(parseHitPoints('', true)).toEqual({ valid: true, value: null });
      expect(parseHitPoints('', false)).toEqual({ valid: false, value: null });
    });

    it('accepts non-negative hit points and rejects invalid values', () => {
      expect(parseHitPoints('0', false)).toEqual({ valid: true, value: 0 });
      expect(parseHitPoints('8', true)).toEqual({ valid: true, value: 8 });
      expect(parseHitPoints('-1', true)).toEqual({ valid: false, value: null });
      expect(parseHitPoints('invalid', false)).toEqual({
        valid: false,
        value: null,
      });
    });
  });

  describe('active participant selection', () => {
    it('prefers a stored id that still exists', () => {
      const defeated = new Character('Defeated', 0, false, null, 1);
      expect(resolveActiveId([defeated], defeated.id)).toBe(defeated.id);
    });

    it('falls back to the first eligible participant for a missing id', () => {
      const defeated = new Character('Defeated', 0, false, null, 1);
      const player = new Character('Player', null, true);
      expect(resolveActiveId([defeated, player], 'missing:id')).toBe(player.id);
      expect(firstEligibleId([defeated, player])).toBe(player.id);
    });

    it('returns null when the list is empty or nobody is eligible', () => {
      const defeated = new Character('Defeated', 0, false, null, 1);
      expect(resolveActiveId([], 'missing:id')).toBeNull();
      expect(resolveActiveId([defeated], null)).toBeNull();
      expect(firstEligibleId([defeated])).toBeNull();
    });
  });
});
