import { describe, expect, it } from 'vitest';
import { reasonsToBuild } from './android-needed.mjs';

const state = (packages, others = {}) => ({
  plugins: { packages: Object.fromEntries(Object.keys(packages).map((name) => [name, '^1.0.0'])) },
  lock: {
    packages: Object.fromEntries(Object.entries({ ...packages, ...others }).map(([name, version]) => [`node_modules/${name}`, { version }])),
  },
});
const same = state({ '@capacitor/app': '1.0.0' });

describe('when the Android app is built again', () => {
  it('leaves the app alone when only the web part, docs or the web build changed', () => {
    const changedFiles = ['src/App.tsx', 'docs/android-app.md', 'package.json', 'package-lock.json', 'vite.config.ts', 'src/android/x.ts'];
    expect(reasonsToBuild({ changedFiles, before: same, after: same })).toEqual([]);
  });

  it('builds for the native project, its configuration and its workflow', () => {
    const changedFiles = ['android/native-level.txt', 'capacitor.config.ts', '.github/workflows/android.yml', '.github/workflows/ci.yml'];
    expect(reasonsToBuild({ changedFiles, before: same, after: same })).toEqual(changedFiles.slice(0, 3));
  });

  it('builds when only the installed version of a native package moved', () => {
    const after = state({ '@capacitor/app': '1.0.1' });
    expect(reasonsToBuild({ changedFiles: ['package-lock.json'], before: same, after })).toEqual(['@capacitor/app 1.0.0 to 1.0.1']);
  });

  it('does not build for a new version of a web package', () => {
    const before = state({ '@capacitor/app': '1.0.0' }, { react: '19.0.0' });
    const after = state({ '@capacitor/app': '1.0.0' }, { react: '19.1.0' });
    expect(reasonsToBuild({ changedFiles: ['package-lock.json'], before, after })).toEqual([]);
  });

  it('builds when a native package is added or removed', () => {
    const more = state({ '@capacitor/app': '1.0.0', '@capacitor/camera': '2.0.0' });
    expect(reasonsToBuild({ changedFiles: [], before: same, after: more })).toEqual(['@capacitor/camera absent to 2.0.0']);
    expect(reasonsToBuild({ changedFiles: [], before: more, after: same })).toEqual(['@capacitor/camera 2.0.0 to absent']);
  });
});
