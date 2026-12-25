import { describe, expect, it } from 'vitest';
import levelText from '../../../android/native-level.txt?raw';
import pluginsText from '../../../android/native-plugins.json?raw';
import packageText from '../../../package.json?raw';
import databaseSource from './databaseSchema.ts?raw';

// The native level of the Android app says which APK a version of the web app needs. It has to go up in two cases:
// - DB_VERSION goes up. Otherwise the app can fall back after a failed start on an old bundle that does not know the
//   newer database.
// - A plugin or Capacitor itself changes in package.json, because that needs a new APK. When this fails: raise
//   `android/native-level.txt` and update `android/native-plugins.json`.

const level = Number(levelText.trim());
const fixed = JSON.parse(pluginsText) as { nativeLevel: number; dbVersion: number; packages: Record<string, string> };
const pkg = JSON.parse(packageText) as { dependencies: Record<string, string>; devDependencies: Record<string, string> };
const dbVersion = Number(/const DB_VERSION = (\d+);/.exec(databaseSource)?.[1]);

describe('the native level of the Android app', () => {
  it('the fixed list belongs to the current level', () => {
    expect(Number.isInteger(level) && level > 0).toBe(true);
    expect(fixed.nativeLevel, 'werk android/native-plugins.json bij als je het native niveau ophoogt').toBe(level);
  });

  it('a new database version asks for a higher native level', () => {
    expect(dbVersion, 'DB_VERSION veranderd: hoog android/native-level.txt op en zet dbVersion in android/native-plugins.json').toBe(fixed.dbVersion);
  });

  it('the plugins in package.json are those of the fixed list', () => {
    const all = { ...pkg.dependencies, ...pkg.devDependencies };
    const native = Object.fromEntries(Object.entries(all).filter(([name]) => /^@capacitor(-community)?\/|^@capawesome\/|^@capgo\//.test(name)).sort(([a], [b]) => a.localeCompare(b)));
    expect(native, 'een plugin veranderd: hoog android/native-level.txt op en werk android/native-plugins.json bij').toEqual(fixed.packages);
  });
});
