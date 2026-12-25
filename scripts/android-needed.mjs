// Says whether the Android app must be built again, and why. The web part reaches the phone by itself (live update), so
// only the native part counts: the folders and files below and the installed version of the native packages.
// Usage: node scripts/android-needed.mjs <commit to compare with>. Prints the reasons and writes build=true or
// build=false to GITHUB_OUTPUT. Without a commit the answer is yes.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const NATIVE_PATHS = ['android/', 'capacitor.config.ts', '.github/workflows/android.yml'];

const versions = (state) =>
  Object.fromEntries(Object.keys(state.plugins.packages).map((name) => [name, state.lock.packages[`node_modules/${name}`]?.version]));

/** The reasons to build: changed native files, and native packages that were added, removed or got another version. */
export function reasonsToBuild({ changedFiles, before, after }) {
  const files = changedFiles.filter((file) => NATIVE_PATHS.some((path) => (path.endsWith('/') ? file.startsWith(path) : file === path)));
  const old = versions(before);
  const now = versions(after);
  const packages = [...new Set([...Object.keys(old), ...Object.keys(now)])]
    .filter((name) => old[name] !== now[name])
    .map((name) => `${name} ${old[name] ?? 'absent'} to ${now[name] ?? 'absent'}`);
  return [...files, ...packages];
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

const stateAt = (commit) => ({
  plugins: JSON.parse(git('show', `${commit}:android/native-plugins.json`)),
  lock: JSON.parse(git('show', `${commit}:package-lock.json`)),
});

function main(base) {
  const reasons = base
    ? reasonsToBuild({
        changedFiles: git('diff', '--name-only', '--no-renames', base, 'HEAD').split('\n').filter(Boolean),
        before: stateAt(base),
        after: stateAt('HEAD'),
      })
    : ['no earlier build to compare with'];
  console.log(reasons.length ? `Build the Android app:\n${reasons.join('\n')}` : `Nothing native changed since ${base}.`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `build=${reasons.length > 0}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main(process.argv[2]);
