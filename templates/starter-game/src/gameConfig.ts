/** Shared constants imported by both the renderer and the Electron desktop host. */
export const GAME_APP_ID = 'com.example.startergame';
export const GAME_TITLE = 'Starter Game';
export const SETTINGS_STORAGE_KEY = 'starter.settings.v1';
export const SAVE_STORAGE_KEY = 'starter.save.v1';

export const DESKTOP_STORAGE_SLOTS: Readonly<Record<string, string>> = {
  [SETTINGS_STORAGE_KEY]: 'settings.json',
  [SAVE_STORAGE_KEY]: 'save.json',
};
