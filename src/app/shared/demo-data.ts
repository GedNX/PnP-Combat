import {
  Character,
  MonsterTemplate,
  PlayerState,
  PlayerTemplate,
} from '../model/character.model';

export type DemoDataMode = 'library' | 'preparation' | 'combat';

export const DEMO_MONSTERS: readonly MonsterTemplate[] = [
  { name: '🧪 Goblin', maxHitPoint: 7 },
  { name: '🧪 Ork', maxHitPoint: 15 },
  { name: '🧪 Schleim', maxHitPoint: 10 },
];

export const DEMO_PLAYERS: readonly PlayerTemplate[] = [
  { name: '🧪 Mira', isAlive: true },
  { name: '🧪 Taro', isAlive: true },
  { name: '🧪 Nera', isAlive: true },
];

interface DemoParticipantSetup {
  name: string;
  initiative: number;
  dexterityModifier: number;
  status?: string;
  playerState?: PlayerState;
  isFled?: boolean;
  currentHitPoint?: number;
}

const DEMO_PARTICIPANTS: readonly DemoParticipantSetup[] = [
  { name: '🧪 Mira', initiative: 18, dexterityModifier: 3 },
  {
    name: '🧪 Ork',
    initiative: 16,
    dexterityModifier: 1,
    status: 'Auf der Suche nach einem Gegner',
  },
  { name: '🧪 Taro', initiative: 15, dexterityModifier: 0 },
  { name: '🧪 Goblin', initiative: 13, dexterityModifier: 2 },
  { name: '🧪 Nera', initiative: 11, dexterityModifier: 2 },
  { name: '🧪 Schleim', initiative: 8, dexterityModifier: -1 },
];

const DEMO_COMBAT_STATES: Record<string, Partial<DemoParticipantSetup>> = {
  '🧪 Taro': {
    playerState: 'dying',
    status: 'Braucht dringend Hilfe',
  },
  '🧪 Nera': {
    playerState: 'stable',
    isFled: true,
    status: 'Stabilisiert und vorübergehend geflüchtet',
  },
  '🧪 Goblin': {
    currentHitPoint: 4,
    status: 'Leicht verletzt',
  },
  '🧪 Schleim': {
    currentHitPoint: 0,
    status: 'Besiegt',
  },
};

export function createDemoParticipants(
  monsters: MonsterTemplate[],
  players: PlayerTemplate[],
  deceasedPlayerNames: string[],
  showCombatStates: boolean,
): Character[] {
  const deceased = new Set(deceasedPlayerNames.map(normalizeName));
  const participants: Character[] = [];

  DEMO_PARTICIPANTS.forEach((setup) => {
    const combatState = showCombatStates
      ? (DEMO_COMBAT_STATES[setup.name] ?? {})
      : {};
    const isPlayer = DEMO_PLAYERS.some(
      (player) => normalizeName(player.name) === normalizeName(setup.name),
    );
    if (isPlayer) {
      const template = players.find(
        (player) => normalizeName(player.name) === normalizeName(setup.name),
      );
      if (!template?.isAlive || deceased.has(normalizeName(template.name)))
        return;
      const character = new Character(
        template.name,
        null,
        true,
        setup.dexterityModifier,
      );
      character.setInitiative(setup.initiative);
      character.playerState = combatState.playerState ?? 'normal';
      character.status = combatState.status ?? setup.status ?? '';
      character.isFled = combatState.isFled ?? false;
      participants.push(character);
      return;
    }

    const template = monsters.find(
      (monster) => normalizeName(monster.name) === normalizeName(setup.name),
    );
    if (!template) return;
    const character = new Character(
      template.name,
      template.maxHitPoint,
      false,
      setup.dexterityModifier,
      participants.filter((participant) => !participant.isPlayer).length + 1,
    );
    character.setInitiative(setup.initiative);
    character.status = combatState.status ?? setup.status ?? '';
    if (combatState.currentHitPoint !== undefined)
      character.setCurrentHitPoint(combatState.currentHitPoint);
    character.isFled = combatState.isFled ?? false;
    participants.push(character);
  });

  return participants;
}

function normalizeName(name: string): string {
  return name.trim().normalize('NFKC').toLowerCase();
}
