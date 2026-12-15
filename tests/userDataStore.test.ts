import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createUserDataStore } from '@game-kit/desktop-host';

const SLOTS = {
  'game.save.v1': 'save.json',
  'game.profile.v1': 'profile.json',
  'game.settings.v1': 'settings.json',
} as const;

describe('@game-kit/desktop-host userDataStore', () => {
  let dir = '';

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'gamekit-userdata-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('writes and reads dedicated files and extra keys, and supports loadAll and removeItem', async () => {
    const store = createUserDataStore({ baseDir: dir, dedicatedFiles: SLOTS });
    expect(store.getItem('game.save.v1')).toBeNull();
    expect(store.loadAll()).toEqual({});

    const saveJson = JSON.stringify({ level: 3 });
    const settingsJson = JSON.stringify({ volume: 75 });

    store.setItem('game.save.v1', saveJson);
    store.setItem('game.settings.v1', settingsJson);
    store.setItem('game.extraFlag', '1');

    expect(await readFile(join(dir, 'save.json'), 'utf8')).toBe(saveJson);
    expect(await readFile(join(dir, 'settings.json'), 'utf8')).toBe(settingsJson);
    expect(await readFile(join(dir, 'kv-extra.json'), 'utf8')).toContain('game.extraFlag');

    expect(store.loadAll()).toEqual({
      'game.save.v1': saveJson,
      'game.settings.v1': settingsJson,
      'game.extraFlag': '1',
    });

    store.removeItem('game.save.v1');
    store.removeItem('game.extraFlag');
    store.removeItem('game.save.v1');
    expect(store.getItem('game.save.v1')).toBeNull();
    expect(store.getItem('game.extraFlag')).toBeNull();
  });

  it('overwrites atomically without leaving temp files behind', async () => {
    const store = createUserDataStore({ baseDir: dir, dedicatedFiles: SLOTS });
    for (let i = 0; i < 5; i++) {
      store.setItem('game.settings.v1', JSON.stringify({ volume: i * 10 }));
    }
    expect(JSON.parse(store.getItem('game.settings.v1')!)).toEqual({ volume: 40 });
    const files = await readdir(dir);
    expect(files.some((name) => name.includes('.tmp.'))).toBe(false);
  });

  it('enforces prototype-safe dedicated key allowlists and preserves raw malformed slots', async () => {
    const store = createUserDataStore({ baseDir: dir, dedicatedFiles: SLOTS });
    expect(store.isDedicatedKey('game.save.v1')).toBe(true);
    expect(store.isAllowedKey('game.save.v1')).toBe(true);
    expect(store.isDedicatedKey('toString')).toBe(false);
    expect(store.isAllowedKey('toString')).toBe(false);
    expect(store.isAllowedKey('game.unknown')).toBe(false);

    const savePath = store.filePathFor('game.save.v1');
    await writeFile(savePath, '{broken json', 'utf8');
    expect(store.getItem('game.save.v1')).toBe('{broken json');
    expect(await readFile(savePath, 'utf8')).toBe('{broken json');
  });

  it('quarantines a corrupt extra-key map and isolates write errors', async () => {
    const store = createUserDataStore({ baseDir: dir, dedicatedFiles: SLOTS });
    const extraPath = join(dir, 'kv-extra.json');
    await writeFile(extraPath, 'not-an-object', 'utf8');

    expect(store.getItem('game.flag')).toBeNull();
    const filesAfter = await readdir(dir);
    expect(filesAfter.some((name) => name.startsWith('kv-extra.json.corrupt.'))).toBe(true);

    store.setItem('game.save.v1', '{"ok":true}');
    const blocked = createUserDataStore({ baseDir: store.filePathFor('game.save.v1'), dedicatedFiles: SLOTS });
    expect(() => blocked.setItem('game.profile.v1', '{}')).toThrow();
    expect(store.getItem('game.save.v1')).toBe('{"ok":true}');
  });
});
