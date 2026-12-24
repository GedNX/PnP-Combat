import { Character } from '../model/character.model';
import { BrowserStorageService } from './browser-storage.service';
import { CharacterStorageService } from './character-storage.service';
import { CombatService } from './combat.service';
import { EncounterTemplateService } from './encounter-template.service';
import { LibraryEditingService } from './library-editing.service';

describe('EncounterTemplateService', () => {
  let browserStorage: BrowserStorageService;
  let storage: CharacterStorageService;
  let combat: CombatService;
  let libraryEditing: LibraryEditingService;
  let service: EncounterTemplateService;

  const encounter = (
    name = 'Goblin Camp',
    monsters = [{ name: 'Goblin', maxHitPoint: 7, status: '' }],
  ) => ({ name, monsters });

  const saveEncounter = (name = 'Goblin Camp') => {
    const planned = service.planSave(encounter(name));
    if (!planned.ok)
      throw new Error(`Could not plan encounter: ${planned.error}`);
    const committed = service.commitPlan(planned.value);
    if (!committed.ok)
      throw new Error(`Could not save encounter: ${committed.error}`);
    return committed.value;
  };

  beforeEach(() => {
    localStorage.clear();
    browserStorage = new BrowserStorageService();
    storage = new CharacterStorageService(browserStorage);
    libraryEditing = new LibraryEditingService();
    combat = new CombatService(browserStorage, libraryEditing);
    service = new EncounterTemplateService(storage, combat, libraryEditing);
    expect(
      storage.saveLibrary(
        [
          { name: 'Goblin', maxHitPoint: 7 },
          { name: 'Ogre', maxHitPoint: 30 },
        ],
        [],
      ),
    ).toBe(true);
    expect(
      storage.savePreparation([
        new Character('Ada', null, true, null, null, 'ada-id'),
        new Character('Ogre', 24, false, null, 5, 'ogre-id'),
      ]),
    ).toBe(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('creates and updates templates with normalized unique names', () => {
    const created = saveEncounter('  Goblin Camp  ');
    expect(created.encounterTemplates).toEqual([
      {
        name: 'Goblin Camp',
        monsters: [{ name: 'Goblin', maxHitPoint: 7, status: '' }],
      },
    ]);
    expect(service.planSave(encounter(' GOBLIN CAMP ')).ok).toBe(false);

    const updated = service.planSave(
      encounter('Goblin Cave', [
        { name: 'Goblin', maxHitPoint: 4, status: 'Wounded' },
        { name: 'Goblin', maxHitPoint: 7, status: 'Guarding' },
      ]),
      'goblin camp',
    );
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    const committed = service.commitPlan(updated.value);

    expect(committed.ok).toBe(true);
    expect(storage.loadLibraryPreparationState()?.encounterTemplates).toEqual([
      {
        name: 'Goblin Cave',
        monsters: [
          { name: 'Goblin', maxHitPoint: 4, status: 'Wounded' },
          { name: 'Goblin', maxHitPoint: 7, status: 'Guarding' },
        ],
      },
    ]);
  });

  it('previews replacement and loads new monsters only after confirmation', () => {
    const preparation = storage.loadLibraryPreparationState()!.preparation;
    const player = preparation.find(({ isPlayer }) => isPlayer)!;
    player.initiative = 17;
    player.status = 'Inspired';
    player.playerState = 'stable';
    expect(storage.savePreparation(preparation)).toBe(true);
    saveEncounter('Goblin Camp');
    const original = storage.loadLibraryPreparationState()!.preparation;
    const originalPlayer = original.find(({ isPlayer }) => isPlayer)!;
    const planned = service.planLoad('Goblin Camp');
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;

    expect(
      planned.value.preview?.removedParticipants.map(({ name }) => name),
    ).toEqual(['Ogre']);
    expect(
      planned.value.preview?.addedParticipants.map(({ name }) => name),
    ).toEqual(['Goblin']);
    expect(planned.value.preview?.addedParticipants[0]).toMatchObject({
      initiative: -1,
      currentHitPoint: 7,
      maxHitPoint: 7,
      status: '',
    });
    expect(original.map(({ id }) => id)).not.toContain(
      planned.value.preview?.addedParticipants[0].id,
    );
    expect(
      storage
        .loadLibraryPreparationState()
        ?.preparation.map(({ name }) => name),
    ).toEqual(['Ada', 'Ogre']);

    const committed = service.commitPlan(planned.value);

    expect(committed.ok).toBe(true);
    expect(committed.ok && committed.value.preparation).toHaveLength(2);
    expect(
      committed.ok &&
        committed.value.preparation.find(({ isPlayer }) => isPlayer),
    ).toEqual(originalPlayer);
    expect(
      storage
        .loadLibraryPreparationState()
        ?.preparation.find(({ isPlayer }) => isPlayer),
    ).toEqual(originalPlayer);
    expect(
      committed.ok &&
        committed.value.preparation.find(({ name }) => name === 'Goblin'),
    ).toMatchObject({
      name: 'Goblin',
      initiative: -1,
      currentHitPoint: 7,
      status: '',
    });
  });

  it('deletes only when the snapshot-bound plan is committed', () => {
    saveEncounter();
    const planned = service.planDelete('Goblin Camp');
    expect(planned.ok).toBe(true);
    expect(
      storage.loadLibraryPreparationState()?.encounterTemplates,
    ).toHaveLength(1);
    if (!planned.ok) return;

    expect(service.commitPlan(planned.value).ok).toBe(true);
    expect(storage.loadLibraryPreparationState()?.encounterTemplates).toEqual(
      [],
    );
  });

  it('rejects empty templates, missing monsters, duplicate names, and stale edits', () => {
    expect(service.planSave(encounter('Empty', []))).toMatchObject({
      ok: false,
      error: 'invalid-template',
    });
    expect(
      service.planSave(
        encounter('Unknown', [{ name: 'Troll', maxHitPoint: 10, status: '' }]),
      ),
    ).toMatchObject({ ok: false, error: 'invalid-template' });
    saveEncounter('Keep');
    expect(service.planSave(encounter(' keep '))).toMatchObject({
      ok: false,
      error: 'invalid-template',
    });
    expect(service.planSave(encounter(), 'Missing')).toMatchObject({
      ok: false,
      error: 'missing-template',
    });
  });

  it('rejects actions while combat or library editing is active', () => {
    libraryEditing.setEditing(true);
    expect(service.planSave(encounter())).toMatchObject({
      ok: false,
      error: 'editing-active',
    });
    libraryEditing.setEditing(false);

    expect(combat.startCombat([])).toBe(true);
    expect(service.planSave(encounter())).toMatchObject({
      ok: false,
      error: 'combat-active',
    });
  });

  it('rechecks locks and snapshots before committing a confirmed plan', () => {
    const planned = service.planSave(encounter());
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    libraryEditing.setEditing(true);
    expect(service.commitPlan(planned.value)).toMatchObject({
      ok: false,
      error: 'editing-active',
    });
    libraryEditing.setEditing(false);

    expect(combat.startCombat([])).toBe(true);
    expect(service.commitPlan(planned.value)).toMatchObject({
      ok: false,
      error: 'combat-active',
    });
    expect(storage.loadLibraryPreparationState()?.encounterTemplates).toEqual(
      [],
    );
  });

  it('rejects stale snapshot plans without overwriting newer preparation', () => {
    const planned = service.planSave(encounter());
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    const otherStorage = new CharacterStorageService(
      new BrowserStorageService(),
    );
    const latest = otherStorage.loadLibraryPreparationSnapshot()!;
    const updated = latest.state;
    updated.preparation = [
      new Character('Newer', null, true, null, null, 'new-id'),
    ];
    expect(
      otherStorage.saveLibraryPreparationState(updated, latest.snapshot),
    ).toBe(true);

    expect(service.commitPlan(planned.value)).toMatchObject({
      ok: false,
      error: 'stale-plan',
    });
    expect(
      otherStorage
        .loadLibraryPreparationState()
        ?.preparation.map(({ name }) => name),
    ).toEqual(['Newer']);
  });

  it('reports a storage failure without publishing the planned templates', () => {
    const planned = service.planSave(encounter());
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    vi.spyOn(storage, 'saveLibraryPreparationState').mockReturnValue(false);

    expect(service.commitPlan(planned.value)).toMatchObject({
      ok: false,
      error: 'save-failed',
    });
    expect(storage.loadLibraryPreparationState()?.encounterTemplates).toEqual(
      [],
    );
  });
});
